// Le curseur au doigt : suit sans lever, tourne du bon côté, revient au centre une fois lâché.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, devices } = createRequire('/')('playwright');
const port = 3170, srv = spawn('node', ['serveur.mjs'], { env: { ...process.env, PORT: port } });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const c = await b.newContext({ ...devices['iPhone 13'] }), p = await c.newPage(), erreurs = [];
  p.on('pageerror', (e) => erreurs.push(e.message));
  await p.goto(`http://localhost:${port}/largue/?test`);
  await p.getByRole('button', { name: /entraîner/ }).tap();
  await p.waitForFunction(() => window.jeu.partie?.phase === 'course', null, { timeout: 40000 });
  const v = await p.locator('#volant').boundingBox(), y = v.y + v.height / 2, cdp = await c.newCDPSession(p);
  const doigt = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const dir = () => p.evaluate(() => window.jeu.partie.v[0].dir), lire = async () => { await p.waitForTimeout(250); return dir(); };
  await doigt('touchStart', v.x + v.width / 2); assert.equal(await lire(), 0);
  await doigt('touchMove', v.x + v.width * 0.7); const peu = await lire();
  await doigt('touchMove', v.x + v.width + 60); const fond = await lire();
  await doigt('touchMove', v.x + 10); const gauche = await lire();
  await p.screenshot({ path: `${process.argv[2] ?? '.'}/volant.png` });
  // Second doigt : gaz maintenu, puis glissé sur le bonus sans lâcher.
  const m = async (s) => { const q = await p.locator(s).boundingBox(); return { x: q.x + q.width / 2, y: q.y + q.height / 2, id: 2 }; };
  const deux = (type, pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: v.x + v.width / 2, y, id: 1 }, pt] });
  // L'ordinateur est retenu à notre hauteur, sinon il gagne la manche pendant l'essai.
  await p.evaluate(() => setInterval(() => { const e = window.jeu.partie; e.v[1].d = e.v[0].d; }, 4));
  await p.waitForFunction(() => window.jeu.partie.phase === 'course' && !window.jeu.partie.v[0].chute);
  await deux('touchStart', await m('[data-t=gaz]')); await p.waitForTimeout(400);
  const avance = await p.evaluate(() => Math.hypot(window.jeu.partie.v[0].vx, window.jeu.partie.v[0].vz) > 1);
  await p.evaluate(() => { window.jeu.partie.v[0].poche = [['mini', 1], ['turbo', 1]]; });
  await deux('touchMove', await m('[data-t=tir]')); await p.waitForTimeout(300);
  const bonus = await p.evaluate(() => [window.jeu.partie.v[0].poche.length, document.querySelector('[data-t=gaz]').classList.contains('appui')]);
  console.log({ avance, bonus });
  assert.ok(avance); assert.deepEqual(bonus, [1, true]);
  await doigt('touchEnd'); const lache = await lire();
  console.log({ peu, fond, gauche, lache });
  assert.ok(peu < 0 && peu > -0.9 && fond === -1 && gauche === 1 && lache === 0);
  assert.deepEqual(erreurs, []);
  console.log('OK');
} catch (e) { console.error('ÉCHEC', e.message); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
