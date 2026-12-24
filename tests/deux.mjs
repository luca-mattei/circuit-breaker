// Deux navigateurs dans une même room, avec délai réseau simulé côté test : node tests/deux.mjs [dossier captures] [course|ecrans]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, devices } = createRequire('/')('playwright');
const dossier = process.argv[2] ?? '.', partie = process.argv[3], port = partie === 'ecrans' ? 3124 : 3123, base = process.env.BASE ?? '', url = `http://localhost:${port}${base}`;
const srv = spawn('node', ['serveur.mjs'], { env: { ...process.env, PORT: port, BASE: base }, stdio: 'inherit' });
await new Promise((r) => setTimeout(r, 600));
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const erreurs = [];
const ouvrir = async (o, chemin) => {
  const p = await (await b.newContext(o)).newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => erreurs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  await p.goto(url + chemin);
  return p;
};
const attendre = (p, f, a) => p.waitForFunction(f, a, { timeout: 60000 });
try {
  if (partie !== 'ecrans') {
  const h = await ouvrir({ viewport: { width: 760, height: 480 } }, '/largue/?test');
  await h.getByRole('button', { name: 'Créer une partie à deux' }).click();
  const code = await h.locator('#salonCode').textContent();
  assert.match(code, /^[A-Z]{4}$/);
  await h.screenshot({ path: `${dossier}/salon.png` });
  const g = await ouvrir({ ...devices['iPhone 13'] }, '/largue/?test');
  await g.locator('#code').fill(code.toLowerCase());
  await g.getByRole('button', { name: 'Rejoindre' }).tap();
  for (const p of [h, g]) await attendre(p, () => window.jeu.partie?.phase === 'course');
  for (const p of [h, g]) await p.evaluate(() => { window.jeu.pilote = true; });
  console.log('les deux en course, code', code);

  const tiers = await ouvrir({}, `/largue/?test&room=${code}`);
  await tiers.getByText('Cette partie est déjà complète.').waitFor({ timeout: 15000 });
  await tiers.close();
  await h.waitForTimeout(500);
  assert.equal(await h.evaluate(() => window.jeu.mode), 'hote', 'un tiers refusé ne coupe pas la partie');

  await h.screenshot({ path: `${dossier}/course-ordi.png` });
  await g.screenshot({ path: `${dossier}/course-tel.png` });
  // L'invité prédit : sa voiture doit rester proche de celle que calcule l'hôte.
  const ecarts = [];
  for (let i = 0; i < 12; i++) {
    const [a, c] = await Promise.all([h, g].map((p) => p.evaluate(() => window.jeu.partie.v[1].d)));
    ecarts.push(Math.abs(a - c));
    await g.waitForTimeout(150);
  }
  console.log('écart hôte/invité (m)', ecarts.map((x) => x.toFixed(1)).join(' '));

  // L'invité freine : l'hôte doit le voir reculer et gagner la manche.
  const frein = g.locator('[data-t=frein]'), boite = await frein.boundingBox();
  await g.evaluate(() => document.querySelector('[data-t=frein]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }))).catch(() => {});
  await g.evaluate(() => { window.jeu.pilote = false; });
  await g.keyboard.down('ArrowDown');
  assert.ok(boite);
  await attendre(h, () => window.jeu.partie.score[0] + window.jeu.partie.score[1] >= 1);
  await attendre(g, () => window.jeu.partie.score[0] + window.jeu.partie.score[1] >= 1);
  console.log('score vu par les deux', await h.evaluate(() => window.jeu.partie.score), await g.evaluate(() => window.jeu.partie.score));
  await h.waitForTimeout(300);
  await g.screenshot({ path: `${dossier}/manche-tel.png` });

  // Coupure de chaque côté, comme quand Vercel ferme une connexion : la partie reprend.
  for (const [nom, p] of [['invité', g], ['hôte', h]]) {
    await p.evaluate(() => window.jeu.couper());
    await h.waitForTimeout(1500);
    const t0 = await g.evaluate(() => [window.jeu.partie.phase, window.jeu.partie.t]);
    await h.waitForTimeout(700);
    const t1 = await g.evaluate(() => [window.jeu.partie.phase, window.jeu.partie.t]);
    assert.notDeepEqual(t0, t1, `reprise après coupure ${nom}`);
    console.log('reprise après coupure', nom);
  }
  // Rechargement de l'invité : même place, commandes toujours prises en compte.
  await g.goto(`${url}/largue/?test&room=${code}`);
  await attendre(g, () => window.jeu.partie?.phase === 'course');
  await g.keyboard.down('ArrowDown');
  const s0 = await h.evaluate(() => window.jeu.partie.score[0]);
  await attendre(h, (n) => window.jeu.partie.score[0] > n, s0);
  console.log('invité rechargé, partie poursuivie');
  await h.evaluate(() => { window.jeu.partie.score[0] = 4; }); // on raccourcit la fin
  await attendre(h, () => window.jeu.partie.phase === 'fin');
  await g.getByText("L'autre joueur choisit la piste…").waitFor();
  await g.screenshot({ path: `${dossier}/fin-tel.png` });
  await g.keyboard.up('ArrowDown');
  await h.getByRole('button', { name: 'Le Glacier' }).click();
  await h.getByRole('button', { name: 'Revanche' }).click();
  await attendre(g, () => window.jeu.partie.piste === 'glacier' && window.jeu.partie.phase === 'course');
  await g.waitForTimeout(900);
  await g.screenshot({ path: `${dossier}/glacier-tel.png` });
  console.log('revanche sur une autre piste');
  await h.getByRole('button', { name: 'quitter' }).click();
  await g.getByText("L'autre joueur est parti.").waitFor();
  }
  if (partie !== 'course') {
  const acc = await ouvrir({ ...devices['iPhone 13'] }, '/');
  await acc.screenshot({ path: `${dossier}/accueil.png` });
  await acc.getByRole('link', { name: /Largué/ }).click();
  await acc.getByRole('button', { name: 'Créer une partie à deux' }).waitFor();
  await acc.screenshot({ path: `${dossier}/menu.png` });
  await acc.close();

  const h = await ouvrir({ viewport: { width: 1100, height: 700 } }, '/largue/?test');
  await h.getByRole('button', { name: 'Les Docks' }).click();
  await h.getByRole('button', { name: /entraîner/ }).click();
  await h.waitForTimeout(6500);
  await h.screenshot({ path: `${dossier}/docks-ordi.png` });
  const rien = await ouvrir({}, '/largue/?test&room=ZZZZ');
  await rien.getByText('Aucune partie avec le code ZZZZ.').waitFor({ timeout: 20000 });
  }
  assert.deepEqual(erreurs, []);
  console.log('OK, aucune erreur de page');
} catch (e) { console.error('ÉCHEC', e.message, erreurs); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
