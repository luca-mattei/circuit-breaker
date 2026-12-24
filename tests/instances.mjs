// Comme Vercel sans Redis : un répartiteur envoie chaque connexion au hasard sur trois instances.
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const ports = [3301, 3302, 3303], srv = ports.map((p) => spawn('node', ['serveur.mjs'], { env: { ...process.env, PORT: p, REDIS_URL: '', KV_URL: '' } }));
let tour = 0, liaisons = 0;
const rep = http.createServer((q, r) => { q.pipe(http.request({ port: ports[0], path: q.url, method: q.method, headers: q.headers }, (s) => { r.writeHead(s.statusCode, s.headers); s.pipe(r); })); });
rep.on('upgrade', (q, s, t) => { liaisons++; const c = net.connect(ports[tour++ % 3], () => { c.write(`${q.method} ${q.url} HTTP/1.1\r\n${q.rawHeaders.reduce((a, v, i) => a + v + (i % 2 ? '\r\n' : ': '), '')}\r\n`); c.write(t); s.pipe(c).pipe(s); }); for (const x of [s, c]) x.on('error', () => { s.destroy(); c.destroy(); }); });
rep.listen(3300); await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const ouvrir = async (c) => { const p = await (await b.newContext()).newPage(); p.setDefaultTimeout(50000); await p.goto(`http://localhost:3300/largue/${c}`); return p; };
  const h = await ouvrir('?test'); await h.getByRole('button', { name: 'Créer une partie à deux' }).click();
  const g = await ouvrir(`?test&room=${await h.locator('#salonCode').textContent()}`);
  await g.waitForFunction(() => window.jeu.partie?.phase === 'course');
  console.log('OK, réunis après', liaisons, 'connexions');
  // L'hôte est coupé et revient ailleurs : l'invité le suit.
  await h.evaluate(() => window.jeu.couper());
  await h.waitForTimeout(3000);
  const t = await g.evaluate(() => window.jeu.partie.t);
  await g.waitForFunction((x) => window.jeu.partie.t !== x, t);
  console.log('OK, partie reprise après coupure de l’hôte,', liaisons, 'connexions');
} catch (e) { console.error('ÉCHEC', e.message); process.exitCode = 1; } finally { await b.close(); srv.forEach((s) => s.kill()); process.exit(); }
