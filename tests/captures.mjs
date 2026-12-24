// Une image fixe par piste, en pleine qualité : node tests/captures.mjs dossier [carriere:500:ordi …]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire('/')('playwright');
const [, , dossier, ...vues] = process.argv, port = 3130 + (process.pid % 500);
const srv = spawn('node', ['serveur.mjs'], { env: { ...process.env, PORT: port } });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
await Promise.all((vues.length ? vues : ['carriere:520:ordi', 'docks:620:ordi', 'glacier:560:ordi']).map(async (vue) => {
  const [id, n, ou = 'ordi'] = vue.split(':');
  const p = await (await b.newContext(ou === 'affiche' ? { viewport: { width: 1600, height: 1000 } } : ou === 'large' ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true } : ou === 'tel' ? { ...devices['iPhone 13'], deviceScaleFactor: 2 } : { viewport: { width: 1200, height: 750 } })).newPage();
  p.on('pageerror', (e) => console.log(vue, 'ERREUR', e.message));
  p.on('console', (m) => m.type() === 'error' && console.log(vue, m.text().slice(0, 500)));
  await p.goto(`http://localhost:${port}/largue/?photo=${id}&pas=${n}&${vue.split(':')[3] ?? ''}`);
  await p.waitForFunction(() => document.title.startsWith('ok'), null, { timeout: 50000 });
  if (vue.endsWith('reglages')) await p.evaluate(() => document.getElementById('reglages').click());
  await p.screenshot({ path: `${dossier}/n-${id}-${n}-${ou}${(vue.split(':')[3] ?? '').replace(/\W/g, '')}.png` });
  console.log(vue, await p.title());
}));
await b.close(); srv.kill();
