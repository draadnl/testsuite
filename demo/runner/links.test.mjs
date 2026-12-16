// node --test runner/links.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { checkLinks, linkReport } from './links.mjs';

test('linkcheck: goed, stuk, keten, lus, geen HEAD, geen antwoord', async () => {
  const srv = createServer((req, res) => {
    const go = (to) => { res.writeHead(301, { location: to }); res.end(); };
    if (req.url === '/ok') return res.end('ok');
    if (req.url === '/a') return go('/b');
    if (req.url === '/b') return go('/ok');
    if (req.url === '/loop') return go('/loop');
    if (req.url === '/nohead') { res.writeHead(req.method === 'HEAD' ? 405 : 200); return res.end(); }
    res.writeHead(404); res.end();
  }).listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const urls = ['/ok', '/weg', '/a', '/loop', '/nohead'].map((p) => base + p).concat('http://127.0.0.1:1/dicht');
  const r = await checkLinks(urls, 'test', 5, 0);
  srv.close();

  assert.equal(r.get(base + '/ok').status, 200);
  assert.equal(r.get(base + '/weg').status, 404);
  assert.deepEqual(r.get(base + '/a').hops, [301, 301]);
  assert.equal(r.get(base + '/a').final, base + '/ok');
  assert.equal(r.get(base + '/loop').status, 0);
  assert.equal(r.get(base + '/nohead').status, 200);
  assert.equal(r.get('http://127.0.0.1:1/dicht').status, 0);

  const pagesOf = new Map(urls.map((u) => [u, new Set(['/home', '/over'])]));
  const { broken, redirected, geenAntwoord } = linkReport(r, pagesOf);
  assert.equal(broken.length, 2); // /weg, /loop
  assert.equal(geenAntwoord.length, 1); // /dicht: niet zeker stuk
  assert.equal(redirected.length, 1); // /a
  assert.match(broken.join('\n'), /404 bestaat niet · \/weg · op \/home, \/over/);
  assert.match(broken.join('\n'), /Doorverwijs-lus · \/loop/);
});
