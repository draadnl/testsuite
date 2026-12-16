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

// Alle links tegelijk, n per keer.
export async function checkLinks(urls, ua, n = 5) {
  const out = new Map(), queue = [...urls];
  await Promise.all(Array.from({ length: n }, async () => { while (queue.length) { const u = queue.shift(); out.set(u, await checkLink(u, ua)); } }));
  return out;
}

// Regels voor het rapport. linkPages: Map link -> Set pagina's waar hij op staat.
export function linkReport(results, linkPages) {
  const where = (l) => { const p = [...linkPages.get(l)]; return `staat op ${p.length} pagina${p.length === 1 ? '' : "'s"}: ${p.slice(0, 3).join(', ')}${p.length > 3 ? ', …' : ''}`; };
  const broken = [], redirected = [];
  for (const [l, r] of results) {
    if (r.status === 0 || r.status >= 400) broken.push(`${r.status || 'geen antwoord'}${r.error ? ` (${r.error})` : ''} ${l} — ${where(l)}`);
    else if (r.hops.length) redirected.push(`${r.hops.join(' → ')} → ${r.status} ${l} → ${r.final} — ${where(l)}`);
  }
  return { broken, redirected };
}
