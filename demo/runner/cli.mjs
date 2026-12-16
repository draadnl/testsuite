// Draad Testsuite runner.
// In:  JSON op stdin {url, type: "pagina"|"steekproef"|"volledig", themes: [...], maxPages, outDir}
// Uit: één JSON-regel per gebeurtenis op stdout: {ev:"phase"|"page"|"done"|"error", ...}
import { chromium, firefox, webkit } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { connect } from 'node:tls';
import { resolveTxt } from 'node:dns/promises';
import { checkLinks, linkReport } from './links.mjs';

const emit = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const input = JSON.parse(await new Promise((r) => { let s = ''; process.stdin.on('data', (d) => (s += d)); process.stdin.on('end', () => r(s)); }));
const want = (t) => !input.themes?.length || input.themes.includes(t);
const checks = [];
const add = (theme, id, title, sev, pass, where = null, detail = null, fix = null) => checks.push({ theme, id, title, sev, pass: !!pass, where, detail, fix });

// ponytail: kleine vaste lijst; in de echte versie de Disconnect-lijst.
const TRACKERS = ['google-analytics.com', 'googletagmanager.com', 'doubleclick.net', 'facebook.net', 'facebook.com/tr', 'hotjar.com', 'clarity.ms', 'linkedin.com/px', 'snap.licdn.com', 'tiktok.com', 'hubspot.com'];
const AI_BOTS = ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot'];
const UA = 'DraadTestsuite/0.1 (+https://test.draad.nl)';
// Agents die namens één bezoeker een site gebruiken (niet de crawlers van Vindbaar in AI).
const AGENTS = [
  ['ChatGPT-User', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot'],
  ['Claude-User', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)'],
  ['Perplexity-User', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)'],
];
const robotsBlocks = (txt, bot) => new RegExp(`user-agent:\\s*${bot}\\s*\\n(?:[^\\n]*\\n)*?\\s*disallow:\\s*/\\s*$`, 'im').test(txt || '');

// Wacht tot de pagina rustig is: lettertypen geladen en 0,5 s geen netwerkverkeer, hooguit 2,5 s.
// Nette sites zijn zo na een paar tienden klaar; sites die "minder beweging" negeren krijgen de volle tijd.
const settle = (p) => Promise.race([
  Promise.all([p.waitForLoadState('networkidle').catch(() => {}), p.evaluate(() => document.fonts?.ready.then(() => {})).catch(() => {})]),
  p.waitForTimeout(2500),
]);

// Bruikbaar voor AI-agents: draait in de pagina. Agents lezen de toegankelijkheidsboom en vullen formulieren in.
const agentScan = () => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const name = (e) => (e.id ? '#' + e.id : e.getAttribute('name') ? `${e.tagName.toLowerCase()}[name=${e.getAttribute('name')}]` : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : '')).slice(0, 50);
  const label = (e) => (e.labels?.[0]?.innerText || e.getAttribute('aria-label') || document.getElementById(e.getAttribute('aria-labelledby') || '')?.innerText || e.title || '').trim();
  // Een veld zoals een mens het ziet: label, anders placeholder, anders name; een gegenereerde id als laatste.
  const veld = (e) => {
    const kort = (t) => t.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (label(e)) return `Veld "${kort(label(e))}"`;
    if (e.placeholder) return `Veld met placeholder "${kort(e.placeholder)}"`;
    if (e.getAttribute('name')) return `Veld name="${kort(e.getAttribute('name'))}"`;
    return `Veld ${name(e)}`;
  };
  const ACT = 'a,button,input,select,textarea,label,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=checkbox],[role=radio],[role=switch],[tabindex]';
  // Eigen cursor: pointer (niet geërfd) of onclick, zonder dat het een echte knop of link is.
  const fake = [...document.querySelectorAll('body *')].filter((e) => {
    if (e.closest(ACT) || !vis(e)) return false;
    const c = getComputedStyle(e).cursor, pc = e.parentElement ? getComputedStyle(e.parentElement).cursor : '';
    return e.hasAttribute('onclick') || (c === 'pointer' && pc !== 'pointer');
  }).map(name);
  const fields = [...document.querySelectorAll('input,select,textarea')].filter((e) => !['hidden', 'submit', 'button', 'reset', 'image'].includes(e.type) && vis(e));
  const search = (e) => e.type === 'search' || /zoek|search|^q$|^s$/i.test([e.name, e.id, e.placeholder, label(e)].join(' '));
  const noName = fields.filter((e) => !label(e)).map((e) => veld(e) + (e.placeholder ? ' (alleen een placeholder, geen label)' : ''));
  const KIND = [[/e-?mail/i, 'email', 'email'], [/telefoon|phone|\btel\b|mobiel/i, 'tel', 'tel'], [/postcode|zip/i, null, 'postal-code'], [/voornaam|first.?name/i, null, 'given-name'], [/achternaam|last.?name|surname/i, null, 'family-name'], [/\bnaam\b|^name$|full.?name/i, null, 'name']];
  let kinds = 0; const auto = [];
  for (const e of fields) {
    if (e.tagName !== 'INPUT' || search(e)) continue;
    const k = KIND.find(([re]) => re.test([e.name, e.id, label(e), e.placeholder].join(' ')));
    if (!k) continue;
    kinds++;
    const [, type, ac] = k, ea = (e.getAttribute('autocomplete') || '').trim();
    const why = [type && e.type !== type && `type="${e.type}" moet type="${type}" zijn`, (!ea || ea === 'off') && `geen autocomplete="${ac}"`].filter(Boolean);
    if (why.length) auto.push(`${veld(e)}: ${why.join(', ')}`);
  }
  const SUBMIT = 'button:not([type=button]):not([type=reset]),input[type=submit],input[type=image]';
  const loose = fields.filter((e) => !e.form && !search(e)).length;
  const noSubmit = [...document.forms].filter((f) => [...f.elements].some((e) => fields.includes(e) && !search(e)) && !f.querySelector(SUBMIT) && !document.querySelector(`[form="${f.id}"]`)).length;
  const cap = document.querySelector('iframe[src*="recaptcha"],iframe[src*="hcaptcha"],iframe[src*="challenges.cloudflare"],.g-recaptcha,.h-captcha,.cf-turnstile,script[src*="recaptcha"],script[src*="hcaptcha"],script[src*="turnstile"],script[src*="friendlycaptcha"]');
  const captcha = cap ? (/hcaptcha/.test(cap.outerHTML) ? 'hCaptcha' : /turnstile|challenges\.cloudflare/.test(cap.outerHTML) ? 'Cloudflare Turnstile' : /friendly/.test(cap.outerHTML) ? 'Friendly Captcha' : 'reCAPTCHA') : '';
  const VAGUE = /^(klik hier|hier|lees meer|lees verder|meer|meer info|meer informatie|bekijk|bekijk meer|verder|ga verder|details|link|read more|more|click here|learn more)$/i;
  const vague = [...document.querySelectorAll('a[href]')].filter((a) => vis(a) && !a.getAttribute('aria-label') && !a.getAttribute('aria-labelledby') && VAGUE.test(a.innerText.trim().replace(/[\s›»→>]+$/, ''))).map((a) => a.innerText.trim().toLowerCase());
  const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).join(' ');
  return {
    fake, fields: fields.filter((e) => !search(e)).length, noName, kinds, auto, loose, noSubmit, captcha, vague,
    contact: !!document.querySelector('a[href^="tel:"],a[href^="mailto:"]') || /"(telephone|email|contactPoint)"/.test(ld),
    webmcp: !!document.querySelector('form[toolname]') || [...document.scripts].some((s) => /modelContext\.(registerTool|provideContext)/.test(s.textContent)),
  };
};

async function get(url, opts = {}) {
  try {
    const r = await fetch(url, { redirect: opts.redirect ?? 'follow', headers: { 'user-agent': opts.ua ?? UA }, signal: AbortSignal.timeout(15000), method: opts.method ?? 'GET' });
    return { ok: r.ok, status: r.status, headers: r.headers, url: r.url, text: opts.method === 'HEAD' ? '' : await r.text() };
  } catch (e) { return { ok: false, status: 0, error: String(e.message || e) }; }
}

// Mogelijke spelfouten (telt niet mee in de score). ponytail: Nederlands woordenboek (hunspell) plus
// een simpele samenstellingsregel; namen (hoofdletter), afkortingen en woorden zonder suggestie
// slaan we over om ruis te beperken. Echte versie: woordenlijst per site, ook andere talen.
// Engelse vakwoorden (stack, headless, developers) zijn op Nederlandse sites gewoon; die tellen als goed.
let speller, english;
async function spelling(text) {
  if (!speller) { const [{ default: nspell }, { default: nl }, { default: en }] = await Promise.all([import('nspell'), import('dictionary-nl'), import('dictionary-en')]); speller = nspell(nl); english = nspell(en); }
  const ok = (w) => speller.correct(w) || speller.correct(w.toLowerCase()) || english.correct(w.replace(/'s$/, ''));
  const compound = (w, depth = 0) => {
    for (let i = 3; i <= w.length - 3; i++) {
      const a = w.slice(0, i), rest = w.slice(i);
      for (const b of [rest, rest.replace(/^s/, ''), rest.replace(/^e?n?/, '')]) if (ok(a) && b.length >= 3 && (ok(b) || (depth < 1 && compound(b, depth + 1)))) return true;
    }
    return false;
  };
  const out = new Map();
  for (const zin of text.split(/(?<=[.!?])\s+|\n+/)) {
    for (const [w] of zin.matchAll(/(?<![\p{L}\d@./-])\p{Ll}[\p{Ll}'-]{3,}(?![\p{L}\d@/]|\.\p{L})/gu)) {
      if (out.has(w) || w.split('-').every((p) => p.length < 2 || ok(p) || compound(p))) continue;
      const sug = speller.suggest(w);
      if (sug.length) out.set(w, { word: w, suggest: sug.slice(0, 3), zin: zin.trim().slice(0, 160) });
    }
    if (out.size >= 25) break;
  }
  return [...out.values()];
}

// Ontwerp vergelijken: per rol de stijl van het eerste zichtbare element. ponytail: eerste element per
// rol en alleen ontwerp-pagina 1 tegen site-pagina 1; de echte versie koppelt ontwerppagina's aan sjablonen.
const ROLES = [
  ['h1', 'Kop 1', 'h1'], ['h2', 'Kop 2', 'h2'], ['h3', 'Kop 3', 'h3'],
  ['tekst', 'Lopende tekst', 'main p, article p, p'],
  ['link', 'Link in tekst', 'p a'],
  ['knop', 'Knop', 'button, .btn, .button, a[class*="btn"], a[class*="button"], input[type=submit]'],
  ['veld', 'Invoerveld', 'input[type=text], input[type=email], input[type=search], textarea'],
];
const PROPS = { font: 'lettertype', size: 'tekstgrootte', weight: 'dikte', lh: 'regelhoogte', color: 'tekstkleur', bg: 'achtergrond', radius: 'afronding', pad: 'binnenruimte' };
const styles = (p) => p.evaluate((roles) => {
  const out = {};
  for (const [key, , sel] of roles) {
    // Echt zichtbaar (geen sr-only "Naar inhoud" van 1px); een knop moet tekst hebben en knopformaat (geen menupijl).
    const el = [...document.querySelectorAll(sel)].find((e) => e.offsetWidth > 1 && e.offsetHeight > 1 && getComputedStyle(e).visibility !== 'hidden'
      && (key !== 'knop' || (e.offsetWidth >= 20 && e.offsetHeight >= 16 && e.innerText.trim().length >= 2)));
    if (!el) continue;
    const s = getComputedStyle(el);
    out[key] = {
      font: s.fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase(),
      size: parseFloat(s.fontSize), weight: +s.fontWeight, lh: s.lineHeight === 'normal' ? null : parseFloat(s.lineHeight), color: s.color,
      ...(key === 'knop' || key === 'veld' ? { bg: s.backgroundColor, radius: parseFloat(s.borderTopLeftRadius), pad: parseFloat(s.paddingLeft) } : {}),
    };
  }
  return out;
}, ROLES);
// Kleurverschil ΔE (CIE76). ponytail: CIE76 is grover dan ΔE2000; drempel 5 = duidelijk zichtbaar.
const rgba = (c) => (c?.match(/[\d.]+/g) || []).map(Number);
const lab = ([r, g, b]) => {
  const f = (v) => ((v /= 255) > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92);
  const [R, G, B] = [f(r), f(g), f(b)];
  const xyz = [(R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, R * 0.2126 + G * 0.7152 + B * 0.0722, (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883].map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
  return [116 * xyz[1] - 16, 500 * (xyz[0] - xyz[1]), 200 * (xyz[1] - xyz[2])];
};
const deltaE = (a, b) => {
  const [x, y] = [rgba(a), rgba(b)];
  const clear = (c) => c.length === 4 && c[3] === 0;
  if (clear(x) || clear(y)) return clear(x) === clear(y) ? 0 : 100;
  return Math.hypot(...lab(x).map((v, i) => v - lab(y)[i]));
};
const near = (a, b) => a == null || b == null || Math.abs(a - b) <= Math.max(2, Math.abs(a) * 0.05); // ±2px of ±5%
const same = (prop, a, b) => (prop === 'color' || prop === 'bg' ? deltaE(a, b) <= 5 : prop === 'font' ? a === b : prop === 'weight' ? Math.abs(a - b) < 100 : near(a, b));
const hex = (c) => { const [r, g, b, a] = rgba(c); return a === 0 ? 'transparant' : '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''); };
const show = (prop, v) => (v == null ? '–' : prop === 'color' || prop === 'bg' ? hex(v) : typeof v === 'number' && prop !== 'weight' ? `${Math.round(v * 10) / 10}px` : String(v));

// TLS-handdruk; met version alleen die ene versie (om te zien of oude versies nog werken).
function tlsInfo(host, version) {
  return new Promise((res) => {
    const s = connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout: 10000, ...(version ? { minVersion: version, maxVersion: version, ciphers: 'DEFAULT@SECLEVEL=0' } : {}) }, () => {
      const c = s.getPeerCertificate();
      res({ ok: true, protocol: s.getProtocol(), authorized: s.authorized, authError: String(s.authorizationError || ''), validTo: c?.valid_to });
      s.end();
    });
    s.on('error', (e) => res({ ok: false, error: String(e.message || e) }));
    s.on('timeout', () => { s.destroy(); res({ ok: false, error: 'Geen antwoord op poort 443' }); });
  });
}

// Schermafbeelding van de hele pagina zoals een bezoeker hem ziet: scherm voor scherm scrollen,
// per positie een foto, daarna aan elkaar plakken. Werkt ook bij scroll-animaties die weer
// verdwijnen als ze uit beeld gaan (dat mist page.screenshot({fullPage})).
// Vooraf: álle sticky elementen terug in de normale stroom (anders staat een vastgeplakte kop op
// elke strook) en hun "aanloop" ingeklapt: een ouder die veel hoger is dan het sticky kind is alleen
// scrollruimte voor een vastgepinde sectie en zou anders een lege vlakte geven.
// Na het eerste scherm: vaste elementen lager dan 60% van het scherm (header, cookiebanner,
// chatknop) verborgen. ponytail: max 30.000 px hoog (canvaslimiet); een vastgepinde sectie toont
// alleen zijn beginstand (bij draad.nl: de eerste kaart van de horizontale strook).
async function capture(p, file, quality = 72) {
  const { width: vw, height: vh } = p.viewportSize();
  await p.evaluate(() => {
    for (const el of document.querySelectorAll('body *')) {
      if (getComputedStyle(el).position !== 'sticky') continue;
      el.dataset.tsHidden = 'p';
      el.style.setProperty('position', 'relative', 'important');
      const par = el.parentElement, ph = par.getBoundingClientRect().height, eh = el.getBoundingClientRect().height;
      if (ph > eh * 1.5 && ph > innerHeight * 1.5) {
        par.dataset.tsRunway = '1';
        par.style.setProperty('height', 'auto', 'important');
        par.style.setProperty('min-height', '0', 'important');
      }
    }
  });
  const total = Math.min(await p.evaluate(() => document.documentElement.scrollHeight), 30000);
  const tiles = [];
  for (let y = 0; y < total; y += vh) {
    await p.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), y);
    await p.waitForTimeout(tiles.length ? 450 : 200);
    const at = await p.evaluate(() => window.scrollY);
    tiles.push({ y: at, data: (await p.screenshot({ type: 'png' })).toString('base64') });
    if (tiles.length === 1) await p.evaluate((vh) => {
      for (const el of document.querySelectorAll('body *')) {
        const s = getComputedStyle(el);
        const h = el.getBoundingClientRect().height;
        if (s.position === 'fixed' && h < vh * 0.6) { el.dataset.tsHidden = 'v'; el.style.setProperty('visibility', 'hidden', 'important'); }
      }
    }, vh);
    if (at + vh >= total) break;
  }
  await p.evaluate(() => {
    document.querySelectorAll('[data-ts-hidden]').forEach((el) => { el.style.removeProperty(el.dataset.tsHidden === 'v' ? 'visibility' : 'position'); delete el.dataset.tsHidden; });
    document.querySelectorAll('[data-ts-runway]').forEach((el) => { el.style.removeProperty('height'); el.style.removeProperty('min-height'); delete el.dataset.tsRunway; });
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  const c = await p.context().newPage();
  const jpg = await c.evaluate(async ({ tiles, w, h, q }) => {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    for (const t of tiles) { const im = new Image(); im.src = 'data:image/png;base64,' + t.data; await im.decode(); g.drawImage(im, 0, t.y); }
    return cv.toDataURL('image/jpeg', q).split(',')[1];
  }, { tiles, w: vw, h: Math.min(total, tiles.at(-1).y + vh), q: quality / 100 });
  await c.close();
  await writeFile(file, Buffer.from(jpg, 'base64'));
}

// Beweegt er nog iets terwijl de bezoeker "verminder beweging" aan heeft? Scrolt de pagina door en
// telt (1) elementen waarvan JavaScript de transform/opacity steeds aanpast (scroll-animaties,
// vastgeplakte zijwaartse secties), (2) lopende CSS- of Web-animaties langer dan 100 ms (tickers) en
// (3) CSS-animaties die aan het scrollen hangen (animation-timeline).
// ponytail: canvas/WebGL-beweging ziet dit niet; elementen kleiner dan 100×40 tellen niet mee.
async function motion(p) {
  return p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const big = (el) => { const r = el.getBoundingClientRect(); return r.width >= 100 && r.height >= 40; };
    const name = (el) => el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
    const scroll = new Map(), anim = new Set();
    const obs = new MutationObserver((ms) => {
      for (const m of ms) {
        const now = m.target.getAttribute('style') || '';
        if (m.oldValue !== now && /transform|translate|opacity/.test((m.oldValue || '') + now) && big(m.target)) scroll.set(m.target, (scroll.get(m.target) || 0) + 1);
      }
    });
    obs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'], attributeOldValue: true });
    const look = () => { for (const a of document.getAnimations()) { const t = a.effect?.target; const d = a.effect?.getTiming().duration; if (a.playState === 'running' && t && big(t) && (d === Infinity || +d > 100 || (a.timeline && a.timeline !== document.timeline))) anim.add(name(t)); } };
    look();
    for (let i = 0; i < 60 && scrollY + innerHeight < document.documentElement.scrollHeight; i++) { scrollBy(0, innerHeight * 0.5); await wait(250); look(); }
    obs.disconnect();
    scrollTo(0, 0);
    const moving = [...scroll].filter(([, n]) => n >= 3).map(([el]) => name(el));
    return [...new Set([...moving, ...anim])];
  });
}

try {
  const start = new URL(input.url);
  await mkdir(input.outDir, { recursive: true });
  const browser = await chromium.launch();
  // Altijd met "verminder beweging": animaties zijn dan voorspelbaar en sites die het respecteren
  // tonen alles meteen. Of een site het respecteert, meet motion() hieronder.
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();

  // 1. Pagina's kiezen
  emit({ ev: 'phase', key: 'kiezen' });
  let pages = [start.href];
  for (const x of input.extra || []) { try { const u = new URL(x, start.origin); if (u.host === start.host && !pages.includes(u.href)) pages.push(u.href); } catch {} }
  // Ontwerp uit Studio: eerst openen en de pagina's ervan verzamelen, zodat die voorrang krijgen bij het kiezen.
  // De geheime code van Studio gaat alleen naar de host van het ontwerp, nooit naar de site of andere hosts.
  const trim = (x) => x.replace(/^\/+|\/+$/g, '');
  const dKey = (u) => {
    const p = u.searchParams.get('p');
    const k = p != null ? trim(p) : /\.html?$/.test(u.pathname) ? u.pathname.split('/').pop().replace(/\.html?$/, '') : trim(u.pathname);
    return k === 'index' ? '' : k;
  };
  let dctx = null, dPages = null;
  if (input.design && want('ontwerp')) {
    const d0 = new URL(input.design);
    dctx = await browser.newContext({ reducedMotion: 'reduce' });
    await dctx.route((u) => u.host === d0.host, (route) => {
      if (/\/beheer\/comments\./.test(route.request().url())) return route.abort(); // commentaarknop van Studio
      return route.continue(input.designToken ? { headers: { ...route.request().headers(), 'x-screenshot-token': input.designToken } } : undefined);
    });
    const dp = await dctx.newPage();
    try {
      await dp.goto(d0.href, { waitUntil: 'load', timeout: 45000 });
      if (/\/auth\/site\//.test(dp.url())) throw new Error('Studio vraagt om het klantwachtwoord: de suite heeft geen toegang tot dit ontwerp.');
      await settle(dp);
      // ?p=… (één HTML met alle pagina's), losse .html-bestanden in dezelfde map, of gewone paden.
      const dir = d0.pathname.replace(/[^/]*$/, '');
      dPages = new Map([[dKey(d0), d0.href]]);
      for (const h of await dp.$$eval('a[href]', (as) => as.map((a) => a.href))) {
        try {
          const u = new URL(h); u.hash = '';
          if (u.origin !== d0.origin || !u.pathname.startsWith(dir)) continue;
          if (u.searchParams.has('p') && u.pathname !== d0.pathname) continue;
          if (!dPages.has(dKey(u))) dPages.set(dKey(u), u.href);
        } catch {}
      }
      // Dezelfde paden op de site, als ze bestaan (na doorverwijzing), vooraan in de lijst.
      const max = input.maxPages || (input.type === 'volledig' ? 50 : 10);
      for (const k of dPages.keys()) {
        if (!k || pages.length >= max || input.type === 'pagina') continue; // één pagina blijft één pagina
        const r = await get(start.origin + '/' + k);
        if (!r.ok || !r.url) continue;
        const u = new URL(r.url), key = u.origin + u.pathname;
        if (u.host === start.host && !pages.some((x) => { const y = new URL(x); return y.origin + y.pathname === key; })) pages.push(key);
      }
    } catch (e) {
      add('ontwerp', 'laden', 'Ontwerp is te openen', 'kritiek', false, input.design, String(e.message).split('\n')[0].slice(0, 200), 'Controleer het ontwerp-adres. Achter het klantwachtwoord heeft de suite STUDIO_PREVIEW_TOKEN nodig.');
      dPages = null;
    }
    await dp.close();
  }
  if (input.type === 'steekproef') {
    await page.goto(start.href, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const links = await page.$$eval('a[href]', (as) => as.map((a) => a.href));
    const seen = new Set(pages.map((u) => { const x = new URL(u); return x.origin + x.pathname; }));
    for (const l of links) {
      if (pages.length >= (input.maxPages || 10)) break;
      try {
        const u = new URL(l);
        if (u.host !== start.host || /\.(pdf|jpe?g|png|zip|docx?|xlsx?)$/i.test(u.pathname)) continue;
        const k = u.origin + u.pathname;
        if (seen.has(k)) continue;
        seen.add(k); pages.push(k);
      } catch {}
    }
  }
  let found = 0, skipped = [];
  if (input.type === 'volledig') {
    // Alle pagina's uit de sitemap (ook sitemap-index); zonder sitemap: links volgen vanaf de home.
    // ponytail: max maxPages pagina's (50, ±15 s per pagina); later verdelen we over meerdere workers.
    const max = input.maxPages || 50;
    const key = (u) => u.origin + u.pathname;
    const seen = new Set(pages.map((u) => key(new URL(u))));
    const norm = (l) => {
      try {
        const u = new URL(l.replace(/&amp;/g, '&'), start.origin);
        // www.x.nl en x.nl tellen als dezelfde site (sitemaps noemen vaak de andere variant).
        if (u.host.replace(/^www\./, '') !== start.host.replace(/^www\./, '') || /\.(pdf|jpe?g|png|gif|svg|webp|zip|docx?|xlsx?|xml)$/i.test(u.pathname)) return null;
        return start.origin + u.pathname;
      } catch { return null; }
    };
    const push = (k) => { if (k && !seen.has(k) && pages.length < max) { seen.add(k); pages.push(k); } };
    // Eerst het menu van de home: dat zijn de pagina's die ertoe doen.
    const homeHtml = (await get(start.href)).text || '';
    // Hooguit de helft van de plekken, anders eet een groot (mega)menu alles op.
    const menuMax = Math.ceil(max / 2);
    for (const blok of homeHtml.match(/<(nav|header)\b[\s\S]*?<\/\1>/gi) || []) for (const [, h] of blok.matchAll(/<a\s[^>]*href=["']([^"'#]+)/gi)) if (pages.length < menuMax) push(norm(h));
    // Dan de sitemap, gespreid: per groep (eerste deel van het pad, bijv. /nieuws/) om de beurt één,
    // zodat 300 nieuwsberichten niet alle plekken opeten. Eén fout in een sjabloon zie je op één bericht al.
    const robotsTxt = (await get(start.origin + '/robots.txt')).text || '';
    const maps = [...robotsTxt.matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => m[1]);
    if (!maps.length) maps.push(start.origin + '/sitemap.xml');
    const all = new Set();
    for (let n = 0; n < maps.length && n < 50 && all.size < 20000; n++) {
      const xml = (await get(maps[n])).text || '';
      const locs = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/g)].map((m) => m[1]);
      if (/<sitemapindex/.test(xml)) maps.push(...locs); else for (const l of locs) { const k = norm(l); if (k) all.add(k); }
    }
    const groups = new Map();
    for (const k of all) {
      const parts = new URL(k).pathname.split('/').filter(Boolean);
      const g = parts.length > 1 ? parts[0] : '';
      groups.set(g, [...(groups.get(g) || []), k]);
    }
    const lists = [...groups.values()];
    for (let i = 0; pages.length < max && lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) push(l[i]);
    if (!all.size) {
      for (let n = 0; n < pages.length && pages.length < max; n++) {
        const html = (await get(pages[n])).text || '';
        for (const [, h] of html.matchAll(/<a\s[^>]*href=["']([^"'#]+)/gi)) push(norm(h));
      }
    }
    found = new Set([...all, ...seen]).size;
    skipped = [...all].filter((k) => !seen.has(k)).slice(0, 2000);
  }
  emit({ ev: 'pages', pages });

  // 2. Sitebrede checks (één keer)
  emit({ ev: 'phase', key: 'site' });
  const home = await get(start.href);
  const robots = await get(start.origin + '/robots.txt');
  if (want('veiligheid')) {
    const http = await get(start.href.replace(/^https:/, 'http:'), { redirect: 'manual' });
    add('veiligheid', 'https', 'Site draait op https', 'kritiek', start.protocol === 'https:', start.href, null, 'Zet een certificaat op de site, bijvoorbeeld via Let\'s Encrypt.');
    add('veiligheid', 'https-redirect', 'http stuurt door naar https', 'hoog', http.status >= 300 && http.status < 400 && (http.headers?.get('location') || '').startsWith('https:'), start.href, `http gaf status ${http.status || 'geen antwoord'}`, 'Stuur alle http-verzoeken met een 301 door naar https.');
    // Eigen checks in plaats van internet.nl. ponytail: geen DNSSEC (Node ziet de AD-vlag niet) en
    // geen volledige cipher-lijst; daarvoor in de echte versie testssl.sh in de worker.
    if (start.protocol === 'https:') {
      const t = await tlsInfo(start.hostname);
      const old = [];
      for (const v of ['TLSv1', 'TLSv1.1']) if ((await tlsInfo(start.hostname, v)).ok) old.push(v.replace('TLSv', 'TLS '));
      add('veiligheid', 'tls-modern', 'Alleen TLS 1.2 en 1.3', 'hoog', t.ok && !old.length, start.origin, t.ok ? `Verbinding via ${t.protocol}${old.length ? '; ook ' + old.join(' en ') + ' werkt nog' : ''}` : t.error, 'Zet TLS 1.0 en 1.1 uit in de webserver.');
      const days = t.validTo ? Math.floor((new Date(t.validTo) - Date.now()) / 864e5) : -1;
      add('veiligheid', 'cert', 'Certificaat is geldig en nog minstens 14 dagen houdbaar', 'kritiek', t.ok && t.authorized && days >= 14, start.origin, t.ok ? `${t.authorized ? 'Geldig' : 'Niet vertrouwd: ' + t.authError}, verloopt over ${days} dagen` : t.error, 'Vernieuw het certificaat en zet automatisch verlengen aan.');
    }
    const txt = async (n) => { try { return (await resolveTxt(n)).map((r) => r.join('')); } catch { return []; } };
    const domain = start.hostname.replace(/^www\./, '');
    const spf = (await txt(domain)).find((r) => /^v=spf1/i.test(r));
    const dmarc = (await txt('_dmarc.' + domain)).find((r) => /^v=DMARC1/i.test(r));
    add('veiligheid', 'spf', 'SPF-record voor mail', 'middel', !!spf, domain, spf || 'Geen SPF-record', 'Zet een SPF-record in de DNS met de servers die namens het domein mailen.');
    add('veiligheid', 'dmarc', 'DMARC-beleid voor mail', 'middel', !!dmarc && !/(^|;)\s*p=none/i.test(dmarc), domain, dmarc || 'Geen DMARC-record', 'Zet een DMARC-record met p=quarantine of p=reject, zodat niemand namens het domein kan mailen.');
    const h = home.headers || new Headers();
    add('veiligheid', 'hsts', 'Strict-Transport-Security staat aan', 'hoog', h.has('strict-transport-security'), start.href, null, 'Voeg de header Strict-Transport-Security toe met max-age van minstens een half jaar.');
    add('veiligheid', 'csp', 'Content-Security-Policy is ingesteld', 'middel', h.has('content-security-policy'), start.href, null, 'Stel een Content-Security-Policy in. Begin met report-only om niets te breken.');
    add('veiligheid', 'nosniff', 'X-Content-Type-Options: nosniff', 'laag', (h.get('x-content-type-options') || '').includes('nosniff'), start.href, null, 'Voeg de header X-Content-Type-Options: nosniff toe.');
    add('veiligheid', 'referrer', 'Referrer-Policy is ingesteld', 'laag', h.has('referrer-policy'), start.href, null, 'Voeg Referrer-Policy: strict-origin-when-cross-origin toe.');
  }
  if (want('google')) {
    add('google', 'robots', 'robots.txt bestaat', 'middel', robots.ok, start.origin + '/robots.txt', null, 'Zet een robots.txt in de hoofdmap met een verwijzing naar de sitemap.');
    const sm = (robots.text?.match(/^sitemap:\s*(\S+)/im) || [])[1] || start.origin + '/sitemap.xml';
    const smr = await get(sm);
    add('google', 'sitemap', 'Er is een sitemap', 'middel', smr.ok && /<(urlset|sitemapindex)/.test(smr.text || ''), sm, null, 'Maak een XML-sitemap en noem hem in robots.txt.');
  }
  if (want('ai')) {
    const llms = await get(start.origin + '/llms.txt');
    add('ai', 'llms', 'llms.txt bestaat', 'laag', llms.ok && !/<html/i.test(llms.text || ''), start.origin + '/llms.txt', null, 'Zet een llms.txt neer met een korte beschrijving en de belangrijkste pagina\'s.');
    const blocked = AI_BOTS.filter((b) => robotsBlocks(robots.text, b));
    // Hoort niet vindbaar te zijn: AI-bots weren is dan juist goed.
    if (!input.noindex) add('ai', 'ai-bots', 'AI-zoekmachines mogen de site lezen', 'middel', !blocked.length, start.origin + '/robots.txt', blocked.length ? 'Geblokkeerd: ' + blocked.join(', ') : null, 'Haal de Disallow: / weg voor deze bots als je in AI-antwoorden wilt verschijnen.');
  }

  if (want('agents') && !input.noindex) {
    const blockedA = AGENTS.map(([n]) => n).filter((b) => robotsBlocks(robots.text, b) || robotsBlocks(robots.text, '\\*'));
    add('agents', 'robots-agents', 'robots.txt laat AI-agents toe', 'middel', !blockedA.length, start.origin + '/robots.txt', blockedA.length ? 'Geblokkeerd: ' + blockedA.join(', ') : null, 'Sta ChatGPT-User, Claude-User en Perplexity-User toe in robots.txt. Die bezoeken de site alleen als een mens dat vraagt.');
    // Weert een firewall of botbescherming agents? 401/403/429/503 of een uitdagingspagina.
    const walled = [];
    for (const [n, ua] of AGENTS) {
      const r = await get(start.href, { ua });
      if ([0, 401, 403, 429, 503].includes(r.status) || /cf-chl|challenge-platform|captcha-delivery|px-captcha|_Incapsula_/i.test(r.text || '')) walled.push(`${n}: ${r.status ? 'status ' + r.status : 'geen antwoord'}`);
    }
    add('agents', 'bot-toegang', 'AI-agents worden niet geweerd', 'hoog', !walled.length, start.href, walled.join('\n') || null, 'Zet ChatGPT-User, Claude-User en Perplexity-User op de toegestane lijst van de firewall of botbescherming (bijvoorbeeld Cloudflare "Verified bots").');
  }

  // 3. Per pagina
  const trackersSeen = new Set();
  const chromeErr = new Set(), chromeOver = new Set(); // om Firefox en WebKit tegen Chrome af te zetten
  const pageOut = [], spell = [], linkPages = new Map(); // interne link -> pagina's waar hij op staat
  const agentSite = { contact: false, webmcp: false };
  for (const [i, url] of pages.entries()) {
    if (i === 0) emit({ ev: 'phase', key: 'meten' });
    emit({ ev: 'page', i, n: pages.length, url });
    const p = await ctx.newPage();
    const consoleErrors = [], failed = [];
    p.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text().slice(0, 200)));
    p.on('response', (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url()}`.slice(0, 200)));
    p.on('request', (r) => { const t = TRACKERS.find((t) => r.url().includes(t)); if (t) trackersSeen.add(t); });
    p.on('pageerror', () => chromeErr.add(url));
    await p.setViewportSize({ width: 1440, height: 900 });
    let resp;
    try { resp = await p.goto(url, { waitUntil: 'load', timeout: 45000 }); await settle(p); }
    catch (e) { add('werking', 'load', 'Pagina laadt', 'kritiek', false, url, String(e.message).slice(0, 200), 'Controleer of de pagina bereikbaar is.'); await p.close(); continue; }
    const status = resp?.status() ?? 0;
    const shot = `p${i}`;
    await capture(p, `${input.outDir}/${shot}-1440.jpg`);

    if (want('werking')) {
      add('werking', 'status', 'Pagina geeft status 200', 'kritiek', status === 200, url, `Status ${status}`, 'Zorg dat de pagina zonder fout of omweg laadt.');
      add('werking', 'console', 'Geen JavaScript-fouten', 'middel', !consoleErrors.length, url, consoleErrors.slice(0, 3).join('\n') || null, 'Los de fouten op die in de console staan.');
      add('werking', 'requests', 'Alle bestanden laden', 'hoog', !failed.length, url, failed.slice(0, 5).join('\n') || null, 'Repareer of verwijder de bestanden die niet laden.');
      // Links alleen verzamelen; na alle pagina's checken we elke unieke link één keer.
      const site = start.hostname.replace(/^www\./, '');
      for (const h of await p.$$eval('a[href]', (as) => as.map((a) => a.href))) {
        try { const u = new URL(h); u.hash = ''; if (/^https?:$/.test(u.protocol) && u.hostname.replace(/^www\./, '') === site) (linkPages.get(u.href) ?? linkPages.set(u.href, new Set()).get(u.href)).add(new URL(url).pathname); } catch {}
      }
    }

    const meta = await p.evaluate(() => ({
      title: document.title,
      desc: document.querySelector('meta[name=description]')?.content || '',
      h1: document.querySelectorAll('h1').length,
      lang: document.documentElement.lang,
      canonical: document.querySelector('link[rel=canonical]')?.href || '',
      robots: document.querySelector('meta[name=robots]')?.content || '',
      viewport: document.querySelector('meta[name=viewport]')?.content || '',
      jsonld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => { try { const j = JSON.parse(s.textContent); return [].concat(j['@graph'] || j).map((x) => x['@type']).flat(); } catch { return []; } }).flat(),
      textLen: document.body.innerText.length,
    }));

    if (want('google')) {
      // Draad-richtlijn: max 70 tekens. 66 tot 70 kan, maar Google kapt soms al eerder af: dan alleen laag.
      const tl = meta.title.length, tlTxt = `"${meta.title}" (${tl})`;
      add('google', 'title', 'Paginatitel tussen 10 en 70 tekens', 'hoog', tl >= 10 && tl <= 70, url, tlTxt, 'Schrijf per pagina een eigen titel van 10 tot 70 tekens.');
      if (tl >= 10 && tl <= 70) add('google', 'title-65', 'Paginatitel liefst niet langer dan 65 tekens', 'laag', tl <= 65, url, tlTxt, 'Google kapt titels boven ±65 tekens soms af. Kort in als het kan.');
      add('google', 'desc', 'Meta-omschrijving aanwezig', 'middel', meta.desc.length >= 50, url, meta.desc ? `${meta.desc.length} tekens` : 'Ontbreekt', 'Schrijf een omschrijving van 50 tot 160 tekens.');
      add('google', 'h1', 'Precies één h1', 'middel', meta.h1 === 1, url, `${meta.h1} gevonden`, 'Gebruik één h1 per pagina voor de hoofdtitel.');
      add('google', 'canonical', 'Canonical-link aanwezig', 'laag', !!meta.canonical, url, null, 'Voeg een link rel=canonical toe.');
      if (!input.noindex) add('google', 'noindex', 'Pagina mag in Google', 'kritiek', !/noindex/i.test(meta.robots + ' ' + (resp.headers()['x-robots-tag'] || '')), url, meta.robots || null, 'Haal noindex weg als deze pagina gevonden moet worden.');
    }
    if (want('ai')) {
      add('ai', 'jsonld', 'Gestructureerde gegevens (schema.org)', 'middel', meta.jsonld.length > 0, url, meta.jsonld.join(', ') || null, 'Voeg JSON-LD toe, bijvoorbeeld Organization en WebPage.');
      const raw = await get(url);
      const rawText = (raw.text || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/\s+/g, ' ').length;
      add('ai', 'ssr', 'Tekst staat in de HTML, niet alleen via JavaScript', 'hoog', rawText > meta.textLen * 0.5, url, `${rawText} tekens zonder JavaScript, ${meta.textLen} met`, 'Render de inhoud op de server, zodat AI-crawlers zonder JavaScript hem lezen.');
    }
    if (want('agents')) {
      const ag = await p.evaluate(agentScan);
      agentSite.contact ||= ag.contact;
      agentSite.webmcp ||= ag.webmcp;
      const list = (a) => a.length ? `${a.length}: ${a.slice(0, 6).join(', ')}${a.length > 6 ? ', …' : ''}` : null;
      add('agents', 'klikbaar', 'Klikbare elementen zijn echte knoppen of links', 'hoog', !ag.fake.length, url, list(ag.fake), 'Maak van klikbare div\'s en span\'s een <button> of <a href>. Een agent leest de pagina via de toegankelijkheidsboom en ziet ze anders niet als iets om op te klikken.');
      if (ag.fields) {
        add('agents', 'velden', 'Invoervelden hebben een naam', 'hoog', !ag.noName.length, url, list(ag.noName), 'Geef elk veld een <label for> of aria-label. Een placeholder alleen is niet genoeg: die verdwijnt en geldt niet als naam.');
        add('agents', 'formulier', 'Velden staan in een formulier met een verzendknop', 'middel', !ag.loose && !ag.noSubmit, url, [ag.loose && `${ag.loose} veld(en) buiten een <form>`, ag.noSubmit && `${ag.noSubmit} formulier(en) zonder verzendknop`].filter(Boolean).join('; ') || null, 'Zet velden in een <form> met een <button type="submit">, zodat een agent weet wat bij elkaar hoort en hoe je het verstuurt.');
      }
      if (ag.kinds) add('agents', 'autocomplete', 'Velden zeggen wat erin hoort (type en autocomplete)', 'middel', !ag.auto.length, url, ag.auto.slice(0, 6).join('\n') || null, 'Gebruik type="email" en type="tel", en autocomplete (name, email, tel, postal-code), zodat een agent of browser het formulier goed invult.');
      add('agents', 'captcha', 'Geen CAPTCHA op de pagina', 'middel', !ag.captcha, url, ag.captcha || null, 'Een CAPTCHA houdt ook agents tegen die namens een klant iets doen. Gebruik liever een honeypot-veld of rate limiting.');
      add('agents', 'linkteksten', 'Linkteksten zeggen waar ze heen gaan', 'laag', !ag.vague.length, url, ag.vague.length ? `${ag.vague.length}×: ${[...new Set(ag.vague)].slice(0, 5).map((t) => `"${t}"`).join(', ')}` : null, 'Vervang "lees meer" en "klik hier" door een tekst die zegt waarheen, of geef de link een aria-label.');
    }
    if (want('schermen')) {
      add('schermen', 'viewport', 'Viewport-instelling voor mobiel', 'hoog', /width=device-width/.test(meta.viewport), url, null, 'Voeg <meta name="viewport" content="width=device-width, initial-scale=1"> toe.');
      for (const w of [375, 768]) {
        await p.setViewportSize({ width: w, height: 800 });
        await p.waitForTimeout(400);
        const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (w === 375 && over > 1) chromeOver.add(url);
        add('schermen', `overflow-${w}`, `Geen horizontaal scrollen op ${w}px`, 'hoog', over <= 1, url, over > 1 ? `${over}px te breed` : null, 'Zoek het element dat te breed is en maak het flexibel.');
      }
    }
    // Schermafbeeldingen altijd, ongeacht de gekozen thema's.
    await p.setViewportSize({ width: 375, height: 800 });
    await p.waitForTimeout(400);
    await capture(p, `${input.outDir}/${shot}-375.jpg`, 78);
    await p.setViewportSize({ width: 1440, height: 900 });
    if (want('toegankelijkheid')) {
      const moving = await motion(p);
      add('toegankelijkheid', 'motion', 'Beweging stopt bij "verminder beweging"', 'middel', !moving.length, url, moving.length ? `${moving.length} element(en) bewegen nog: ${moving.slice(0, 4).join(', ')}` : null, 'Zet scroll-animaties, tickers en meeschuivende secties uit met @media (prefers-reduced-motion: reduce); toon de inhoud dan gewoon onder elkaar.');
      if (meta.lang) add('toegankelijkheid', 'lang', 'Taal van de pagina is ingesteld', 'hoog', true, url);
      const ax = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      const SEV = { critical: 'kritiek', serious: 'hoog', moderate: 'middel', minor: 'laag' };
      for (const v of ax.violations) add('toegankelijkheid', 'axe-' + v.id, v.help, SEV[v.impact] || 'middel', false, url, `${v.nodes.length}× · ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`.slice(0, 300), v.helpUrl);
      for (const v of ax.passes) add('toegankelijkheid', 'axe-' + v.id, v.help, SEV[v.impact] || 'middel', true, url);
    }
    // Spelfouten altijd meten (telt niet mee), alleen bij Nederlandse pagina's.
    if (!meta.lang || /^nl/i.test(meta.lang)) {
      const text = await p.evaluate(() => document.body.innerText);
      for (const s of await spelling(text)) spell.push({ ...s, url });
    }
    pageOut.push({ url, status, title: meta.title, shot });
    await p.close();
  }

  if (want('agents') && pageOut.length) {
    add('agents', 'contact', 'Contactgegevens zijn machineleesbaar', 'middel', agentSite.contact, start.href, null, 'Zet telefoon en e-mail in een tel:- en mailto:-link, of in JSON-LD (Organization met telephone, email of contactPoint).');
    add('agents', 'webmcp', 'De site biedt acties aan voor agents (WebMCP)', 'laag', agentSite.webmcp, start.href, null, 'Bied belangrijke acties (zoeken, afspraak maken, contact) aan als WebMCP-tool: een <form toolname="…" tooldescription="…"> of navigator.modelContext.registerTool().');
  }

  // Interne links: elke unieke link één keer, als één check voor de hele site.
  // ponytail: max 1000 links, 5 tegelijk; externe links, ankers en zachte 404's nog niet.
  if (want('werking') && linkPages.size) {
    const { broken, redirected, geenAntwoord } = linkReport(await checkLinks([...linkPages.keys()].slice(0, 1000), UA), linkPages);
    const n = Math.min(linkPages.size, 1000);
    add('werking', 'links', 'Interne links werken', 'hoog', !broken.length, start.href, broken.length ? `${broken.length} van ${n} links stuk:\n` + broken.slice(0, 50).join('\n') : `${n} links gecontroleerd`, 'Pas de links aan of zet een doorverwijzing op de oude adressen.');
    add('werking', 'links-antwoord', 'Alle links geven antwoord', 'laag', !geenAntwoord.length, start.href, geenAntwoord.length ? `${geenAntwoord.length} links gaven twee keer geen antwoord (time-out):\n` + geenAntwoord.slice(0, 50).join('\n') : null, 'Open deze links zelf. Werken ze, dan was de server tijdens de test te druk of weerde hij de testsuite; dan is er niets aan de hand.');
    add('werking', 'links-redirect', 'Links wijzen direct naar het juiste adres', 'laag', !redirected.length, start.href, redirected.length ? `${redirected.length} links gaan via een doorverwijzing:\n` + redirected.slice(0, 50).join('\n') : null, 'Laat de link direct naar het eindadres wijzen, dan is er geen omweg (sneller, en Google volgt lange ketens niet).');
  }

  // Firefox en WebKit (de motor van Safari): dezelfde pagina's, alleen wat daar anders gaat dan in Chrome telt.
  // ponytail: laden, JS-fouten en horizontaal scrollen; geen volledige test per browser (3× zo lang, meestal gelijk).
  if (want('schermen') && pageOut.length) {
    emit({ ev: 'phase', key: 'browsers' });
    for (const [engine, key, label] of [[firefox, 'ff', 'Firefox'], [webkit, 'wk', 'Safari (WebKit)']]) {
      let b;
      try { b = await engine.launch(); } catch (e) { process.stderr.write(`${label} start niet: ${e.message}\n`); continue; }
      const bctx = await b.newContext({ reducedMotion: 'reduce' });
      for (const [j, out] of pageOut.entries()) {
        emit({ ev: 'phase', key: `browsers:${label.split(' ')[0]} ${pages.indexOf(out.url) + 1}/${pages.length}:${(key === 'ff' ? 0 : 1) * pageOut.length + j}/${2 * pageOut.length}` });
        const p = await bctx.newPage();
        const errs = [], prob = [];
        p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160)));
        try {
          await p.setViewportSize({ width: 1440, height: 900 });
          const r = await p.goto(out.url, { waitUntil: 'load', timeout: 45000 });
          await settle(p);
          const st = r?.status() ?? 0;
          if (st >= 400 && out.status < 400) prob.push(`Status ${st}, in Chrome ${out.status}`);
          await capture(p, `${input.outDir}/${out.shot}-${key}-1440.jpg`);
          await p.setViewportSize({ width: 375, height: 800 });
          await p.waitForTimeout(400);
          const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (over > 1 && !chromeOver.has(out.url)) prob.push(`${over}px te breed op 375px (in Chrome niet)`);
          await capture(p, `${input.outDir}/${out.shot}-${key}-375.jpg`, 78);
          (out.browsers ??= []).push(key);
        } catch (e) { prob.push('Laadt niet: ' + String(e.message).split('\n')[0].slice(0, 160)); }
        if (errs.length && !chromeErr.has(out.url)) prob.push(`JavaScript-fout (in Chrome niet): ${errs.slice(0, 2).join(' | ')}`);
        add('schermen', key, `Werkt in ${label}`, 'hoog', !prob.length, out.url, prob.join('\n') || null, `Open de pagina in ${label} en los op wat daar anders gaat dan in Chrome.`);
        await p.close();
      }
      await b.close();
    }
  }

  // Ontwerp: de HTML-pagina's uit Studio naast de gebouwde site. Per gekoppelde pagina screenshots
  // (1440 en 375), stijl per onderdeel en de koppen. ponytail: geen 768 en geen pixelvergelijking
  // (andere foto's en teksten maken die onbruikbaar); de screenshots naast elkaar doen dat werk.
  let design = null;
  if (dPages && want('ontwerp')) {
    emit({ ev: 'phase', key: 'ontwerp' });
    const dp = await dctx.newPage(), sp = await ctx.newPage();
    try {
      // Koppelen aan de geteste pagina's: zelfde pad, anders zelfde laatste deel (als dat uniek is).
      const sKey = (u) => trim(new URL(u).pathname);
      const last = (k) => k.split('/').pop();
      const pairs = [], unpaired = [];
      for (const [k, dUrl] of dPages) {
        let i = pageOut.findIndex((o) => sKey(o.url) === k);
        if (i < 0 && k) { const m = pageOut.flatMap((o, n) => (last(sKey(o.url)) === last(k) ? [n] : [])); if (m.length === 1) i = m[0]; }
        if (i >= 0 && !pairs.some((x) => x.i === i)) pairs.push({ i, key: k, dUrl }); else if (i < 0) unpaired.push(k || 'home');
      }
      const heads = (p) => p.$$eval('h1, h2, h3', (hs) => hs.filter((h) => h.offsetWidth > 0).map((h) => h.innerText.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim()).filter(Boolean));
      const SEVS = { font: 'hoog', color: 'middel', size: 'middel', bg: 'middel', weight: 'middel', lh: 'laag', radius: 'laag', pad: 'laag' };
      emit({ ev: 'design', rows: pairs.slice(0, 12).map((x) => pages.indexOf(pageOut[x.i].url)) });
      for (const [n, { i, dUrl }] of pairs.slice(0, 12).entries()) {
        emit({ ev: 'phase', key: `ontwerp:pagina ${n + 1} van ${Math.min(pairs.length, 12)}` });
        const out = pageOut[i], st = {};
        for (const [p, u, side] of [[dp, dUrl, 'd'], [sp, out.url, 's']]) {
          await p.setViewportSize({ width: 1440, height: 900 });
          await p.goto(u, { waitUntil: 'load', timeout: 45000 }); await settle(p);
          st[side + 1440] = await styles(p); st[side + 'h'] = await heads(p);
          if (side === 'd') await capture(p, `${input.outDir}/${out.shot}-ontwerp-1440.jpg`);
          await p.setViewportSize({ width: 375, height: 800 }); await p.waitForTimeout(400);
          st[side + 375] = await styles(p);
          if (side === 'd') await capture(p, `${input.outDir}/${out.shot}-ontwerp-375.jpg`, 78);
        }
        out.design = dUrl;
        let compared = 0;
        for (const [role, name] of ROLES) {
          for (const prop of Object.keys(PROPS)) {
            const fails = [];
            for (const w of [375, 1440]) {
              const [d, x] = [st['d' + w][role], st['s' + w][role]];
              if (!d || !x || !(prop in d)) continue;
              compared++;
              if (!same(prop, d[prop], x[prop])) fails.push(`${w}: ontwerp ${show(prop, d[prop])}, site ${show(prop, x[prop])}`);
            }
            if (st.d1440[role] && st.s1440[role] && prop in st.d1440[role]) add('ontwerp', `${role}-${prop}`, `${name}: ${PROPS[prop]} als in het ontwerp`, SEVS[prop], !fails.length, out.url, fails.join('\n') || null, `Zet de ${PROPS[prop]} van ${name.toLowerCase()} gelijk aan het ontwerp, of markeer het als bewuste keuze.`);
          }
        }
        if (!compared) add('ontwerp', 'rollen', 'Ontwerp en site hebben vergelijkbare onderdelen', 'hoog', false, out.url, 'Geen koppen, tekst of knoppen gevonden aan beide kanten.', 'Controleer of het ontwerp-adres een gewone HTML-pagina is.');
        const sh = new Set(st.sh), missing = [...new Set(st.dh)].filter((h) => !sh.has(h));
        add('ontwerp', 'koppen', 'Alle koppen uit het ontwerp staan op de site', 'middel', !missing.length, out.url, missing.length ? `${missing.length} ${missing.length === 1 ? 'ontbreekt' : 'ontbreken'}: ${missing.slice(0, 5).map((h) => `"${h}"`).join(', ')}` : null, 'Kijk of deze secties ontbreken of een andere tekst hebben gekregen.');
      }
      add('ontwerp', 'koppeling', "Pagina's van het ontwerp gevonden op de site", 'hoog', pairs.length > 0, input.design, pairs.length ? null : `Geen van de ${dPages.size} ontwerppagina's komt overeen met een geteste pagina.`, 'Test dezelfde pagina\'s als in het ontwerp, bijvoorbeeld via "Extra pagina\'s".');
      design = { url: input.design, pairs: pairs.length, unpaired };
    } catch (e) {
      add('ontwerp', 'laden', 'Ontwerp is te vergelijken', 'kritiek', false, input.design, String(e.message).split('\n')[0].slice(0, 200), 'Controleer of het ontwerp en de site allebei bereikbaar zijn.');
    }
    await dp.close(); await sp.close();
  }
  await dctx?.close();

  if (want('veiligheid')) {
    add('veiligheid', 'trackers', 'Geen trackers vóór toestemming', 'hoog', !trackersSeen.size, start.href, [...trackersSeen].join(', ') || null, 'Laad analytics en advertenties pas na toestemming via de cookiebanner.');
    const cookies = (await ctx.cookies()).filter((c) => !c.domain.endsWith(start.hostname.replace(/^www\./, '')));
    add('veiligheid', 'cookies', 'Geen cookies van derden vóór toestemming', 'hoog', !cookies.length, start.href, cookies.map((c) => `${c.name} (${c.domain})`).slice(0, 6).join(', ') || null, 'Plaats cookies van derden pas na toestemming.');
  }
  await browser.close();

  // 4. Snelheid: Lighthouse op de eerste pagina, mobiel én desktop.
  // ponytail: alleen de eerste pagina; meer pagina's kost ±30 s per meting.
  let lighthouse = null;
  if (want('snelheid')) {
    emit({ ev: 'phase', key: 'lighthouse' });
    const { default: lh } = await import('lighthouse');
    const { default: desktopConfig } = await import('lighthouse/core/config/desktop-config.js');
    const { launch } = await import('chrome-launcher');
    const chrome = await launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless=new', '--no-sandbox'] });
    const url = pages[0];
    const s = (ms) => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
    lighthouse = {};
    try {
      for (const [ff, config, label] of [['mobile', undefined, 'mobiel'], ['desktop', desktopConfig, 'desktop']]) {
        const r = await lh(url, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] }, config);
        const a = r.lhr.audits;
        const m = (k) => a[k]?.numericValue ?? null;
        const x = (lighthouse[ff] = { score: Math.round((r.lhr.categories.performance.score ?? 0) * 100), lcp: m('largest-contentful-paint'), cls: m('cumulative-layout-shift'), tbt: m('total-blocking-time'), fcp: m('first-contentful-paint'), weight: m('total-byte-weight') });
        add('snelheid', 'lcp-' + ff, `Grootste element binnen 2,5 s (LCP, ${label})`, 'hoog', x.lcp <= 2500, url, s(x.lcp), 'Maak de hoofdafbeelding kleiner (WebP/AVIF) en laad hem met fetchpriority="high".');
        add('snelheid', 'cls-' + ff, `Pagina verspringt niet (CLS onder 0,1, ${label})`, 'hoog', x.cls <= 0.1, url, x.cls.toFixed(3).replace('.', ','), 'Geef afbeeldingen en embeds een vaste breedte en hoogte.');
        add('snelheid', 'tbt-' + ff, `Blokkeertijd onder 200 ms (TBT, ${label})`, 'middel', x.tbt <= 200, url, Math.round(x.tbt) + ' ms', 'Laad minder JavaScript, of later.');
        add('snelheid', 'fcp-' + ff, `Eerste inhoud binnen 1,8 s (FCP, ${label})`, 'middel', x.fcp <= 1800, url, s(x.fcp), 'Verklein CSS en fonts die het tonen blokkeren.');
      }
      const w = lighthouse.mobile.weight;
      add('snelheid', 'weight', 'Pagina kleiner dan 3 MB', 'middel', w <= 3e6, url, (w / 1e6).toFixed(1).replace('.', ',') + ' MB', 'Comprimeer afbeeldingen en verwijder ongebruikte scripts.');
    } finally { await chrome.kill(); }
  }

  emit({ ev: 'done', pages: pageOut, checks, lighthouse, spelling: spell, found, skipped, design });
} catch (e) {
  emit({ ev: 'error', message: String(e.stack || e).slice(0, 1000) });
  process.exitCode = 1;
}
