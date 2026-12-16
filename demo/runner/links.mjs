// Linkcheck voor de hele site: elke unieke link één keer, doorverwijzingen zelf volgen zodat we ketens zien.

const MAX_HOPS = 5;

// { status, hops: [301, 302, ...], final } — status 0 = geen antwoord (time-out, DNS) of een doorverwijs-lus.
export async function checkLink(url, ua = 'DraadTestsuite') {
  const hops = [];
  let u = url;
  for (let i = 0; i <= MAX_HOPS; i++) {
    let r;
    try {
      const req = (method) => fetch(u, { method, redirect: 'manual', headers: { 'user-agent': ua }, signal: AbortSignal.timeout(15000) });
      r = await req('HEAD');
      // Sommige servers kennen HEAD niet; dan nog een keer met GET.
      if (r.status === 405 || r.status === 501) { r = await req('GET'); r.body?.cancel(); }
    } catch (e) {
      return { status: 0, hops, final: u, error: String(e.cause?.code || e.name || e.message) };
    }
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) { hops.push(r.status); u = new URL(loc, u).href; continue; }
    return { status: r.status, hops, final: u };
  }
  return { status: 0, hops, final: u, error: `meer dan ${MAX_HOPS} doorverwijzingen` };
}

// Alle links tegelijk, n per keer. Gaf een link geen antwoord (vaak: server even te druk),
// dan nog één keer, rustig na elkaar.
export async function checkLinks(urls, ua, n = 5, pauze = 1000) {
  const out = new Map(), queue = [...urls];
  await Promise.all(Array.from({ length: n }, async () => { while (queue.length) { const u = queue.shift(); out.set(u, await checkLink(u, ua)); } }));
  for (const [u, r] of out) {
    if (r.status !== 0 || r.error?.startsWith('meer dan')) continue;
    await new Promise((ok) => setTimeout(ok, pauze));
    out.set(u, await checkLink(u, ua));
  }
  return out;
}

// Regels voor het rapport. linkPages: Map link -> Set pagina's waar hij op staat.
// broken = echt stuk (foutcode of doorverwijs-lus); geenAntwoord = ook na een tweede poging niets terug, niet zeker stuk.
export function linkReport(results, linkPages) {
  const kort = (u) => { try { const x = new URL(u); return x.pathname + x.search; } catch { return u; } };
  const where = (l) => { const p = [...linkPages.get(l)]; return `op ${p.slice(0, 3).join(', ')}${p.length > 3 ? ` en nog ${p.length - 3}` : ''}`; };
  const broken = [], redirected = [], geenAntwoord = [];
  for (const [l, r] of results) {
    if (r.status === 0 && r.error?.startsWith('meer dan')) broken.push(`Doorverwijs-lus · ${kort(l)} · ${where(l)}`);
    else if (r.status === 0) geenAntwoord.push(`${kort(l)} · ${where(l)}`);
    else if (r.status >= 400) broken.push(`${r.status === 404 ? '404 bestaat niet' : r.status >= 500 ? r.status + ' serverfout' : r.status} · ${kort(l)} · ${where(l)}`);
    else if (r.hops.length) redirected.push(`${r.hops.join(' → ')} · ${kort(l)} → ${kort(r.final)} · ${where(l)}`);
  }
  return { broken, redirected, geenAntwoord };
}
