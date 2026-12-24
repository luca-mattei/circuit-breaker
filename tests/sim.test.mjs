import assert from 'node:assert/strict';
import { test } from 'node:test';
import { construire, PISTES } from '../largue/src/pistes.js';
import { BONUS, creerPartie, DT, ECART, MANCHES, OBJETS, pas, robot, avancer, creerVoiture, heurter } from '../largue/src/sim.js';

for (const { id } of PISTES) {
  test(`${id} : la piste ne se referme pas sur elle-même`, () => {
    const p = construire(id);
    assert.ok(p.longueur > 400);
    for (let i = 0; i < p.N; i += 4)
      for (let j = i + 40; j < p.N - (i < 40 ? 40 - i : 0); j += 4) {
        const d = Math.hypot(p.pts[i].x - p.pts[j].x, p.pts[i].z - p.pts[j].z);
        assert.ok(d > p.demi * 2, `${id} : ${i} et ${j} à ${d.toFixed(1)} m`);
      }
  });
  test(`${id} : deux pilotes automatiques finissent une partie`, () => {
    for (let g = 1; g <= 8; g++) {
      const e = creerPartie(id, g * 977);
      let s = 0;
      while (e.phase !== 'fin' && s < 60 * 1500) {
        pas(e, [robot(e, 0, 0.97), robot(e, 1, 0.9)]);
        for (const v of e.v) for (const c of ['x', 'z', 'y', 'cap', 'd']) assert.ok(Number.isFinite(v[c]), c);
        s++;
      }
      assert.equal(e.phase, 'fin', `partie ${g} sans fin, score ${e.score}`);
      assert.equal(Math.max(...e.score), MANCHES);
      if (g < 3) console.log(id, e.score.join('-'), `${(s * DT).toFixed(0)} s`);
    }
  });
}
test('distancer l’autre donne la manche, puis on repart côte à côte', () => {
  const e = creerPartie('carriere', 1);
  const arret = { dir: 0, frein: true };
  let s = 0;
  while (e.phase !== 'manche' && s++ < 6000) pas(e, [robot(e, 0, 1), arret]);
  assert.deepEqual(e.score, [1, 0]);
  while (e.phase === 'manche') pas(e, [arret, arret]);
  assert.equal(e.phase, 'depart');
  assert.ok(Math.abs(e.v[0].d - e.v[1].d) < 0.01);
});
test('sans conduire, on tombe de la piste puis on revient dessus', () => {
  const e = creerPartie('docks', 1), v = e.v[0];
  let chutes = 0, avant = 0;
  for (let s = 0; s < 1200; s++) {
    avancer('docks', v, { dir: 0, gaz: true });
    if (v.chute > avant) chutes++;
    avant = v.chute;
  }
  assert.ok(chutes >= 2, `${chutes} chutes`);
});
for (const { id } of PISTES)
  test(`${id} : un bon pilote fait des tours sans tomber`, () => {
    const e = creerPartie(id, 1), p = construire(id), v = e.v[0];
    let chutes = 0, avant = 0, max = 0, s = 0;
    e.v[1].d = 1e6;
    for (; v.d < p.longueur * 3 && s < 60 * 200; s++) {
      e.t = s * DT;
      avancer(id, v, robot(e, 0, 1));
      if (v.chute > avant) chutes++;
      avant = v.chute; max = Math.max(max, Math.hypot(v.vx, v.vz));
    }
    console.log(id, `tour ${((s * DT) / 3).toFixed(1)} s, ${chutes} chutes, ${max.toFixed(0)} m/s`);
    assert.ok(chutes <= 1 && max > 28 && v.d >= p.longueur * 3);
  });

const auto = (o) => Object.assign(creerVoiture(), o);
const elan = (l) => l.reduce(([x, z], v) => [x + v.vx, z + v.vz], [0, 0]);
test('choc arrière : l’élan passe à la voiture de devant, sans pivoter', () => {
  const a = auto({ vz: 30 }), b = auto({ z: 4.2, vz: 20 });
  const f = heurter(a, b);
  assert.ok(Math.abs(f - 10) < 0.01 && b.vz > 25 && a.vz < 25);
  assert.ok(Math.abs(elan([a, b])[1] - 50) < 1e-9, 'quantité de mouvement conservée');
  assert.ok(Math.abs(a.w) < 1e-9 && Math.abs(b.w) < 1e-9);
});
test('coup dans l’aile arrière : elle est déportée et pivote', () => {
  const a = auto({ x: -1.8, z: -2.2, vx: 12, vz: 26 }), b = auto({ vz: 24 });
  heurter(a, b);
  assert.ok(b.vx > 3, `déport ${b.vx}`);
  assert.ok(Math.abs(b.w) > 1, `rotation ${b.w}`);
  assert.ok(Math.abs(elan([a, b])[0] - 12) < 1e-9);
});
test('plus on tape fort, plus on repousse ; une voiture rétrécie vole plus loin', () => {
  const pousse = (v, mini = 0) => { const a = auto({ x: -1.9, vx: v }), b = auto({ mini }); if (mini) a.x = -1.2; heurter(a, b); return b.vx; };
  assert.ok(pousse(5) < pousse(10) && pousse(10) < pousse(20));
  assert.ok(pousse(10, 1) > pousse(10) * 1.3);
});
test('une poussée latérale près du bord fait tomber', () => {
  const p = construire('docks'), e = creerPartie('docks', 1), q = p.pts[30], c = p.demi - 1.6;
  assert.ok(!p.mur[1][30] && p.large[1][30] === p.demi);
  const pose = (v, cote, elanLat) => Object.assign(v, creerVoiture(), { i: 30, d: 30, y: q.y, x: q.x - q.tz * cote, z: q.z + q.tx * cote, cap: Math.atan2(q.tx, q.tz), vx: q.tx * 25 - q.tz * elanLat, vz: q.tz * 25 + q.tx * elanLat });
  pose(e.v[0], c, 0); pose(e.v[1], c - 2.1, 14);
  e.phase = 'course';
  for (let s = 0; s < 60 && !e.v[0].chute; s++) pas(e, [{ dir: 0 }, { dir: 0 }]);
  assert.ok(e.v[0].chute > 0);
});

const rien = { dir: 0, gaz: true, frein: false };
/** Deux voitures à l'arrêt côte à côte ou l'une derrière l'autre, en course, sans bonus semés. */
function scene(piste = 'docks', devant = 12) {
  const e = creerPartie(piste, 3), p = construire(piste);
  e.phase = 'course'; e.prochain = 1e9;
  e.v.forEach((v, k) => { const i = 25 + (k ? devant : 0), q = p.pts[i]; Object.assign(v, creerVoiture(), { i, d: i * p.pas, x: q.x, z: q.z, y: q.y, cap: Math.atan2(q.tx, q.tz) }); });
  return e;
}
const donner = (v, o) => { v.poche = [[o, BONUS[o].charges]]; };
const tirer = { ...rien, tir: true }, arret = { dir: 0, frein: true };
const immobile = (e, s, c = [rien, rien]) => { for (let i = 0; i < s * 60; i++) { for (const v of e.v) if (!v.toupie) { v.vx = 0; v.vz = 0; } pas(e, c); } };

test('bonus : rares, au hasard, disparus au tour suivant, jamais déclenchés tout seuls', () => {
  const e = creerPartie('carriere', 9), vus = new Map();
  let max = 0;
  for (let s = 0; s < 60 * 120; s++) {
    e.v.forEach((v) => { v.poche = [['turbo', 1], ['huile', 1], ['vol', 1]]; });
    if (e.phase === 'manche') e.score = [0, 0];
    pas(e, [{ ...robot(e, 0, 0.9), tir: false }, { ...robot(e, 1, 0.9), tir: false }]);
    max = Math.max(max, e.bonus.length);
    for (const b of e.bonus) { vus.set(b.id, b); assert.ok(b.age < 10.1); }
    assert.ok(e.v.every((v) => !v.turbo && !v.vol && v.poche.length === 3));
  }
  const l = [...vus.values()];
  assert.ok(max === 1 && l.length > 3 && l.length < 15, `${l.length} bonus en 2 min`);
  assert.ok(new Set(l.map((b) => b.i)).size > l.length * 0.8);
});
test('huile : 1 à 2 s de tête-à-queue, arrêt, axe au hasard', () => {
  const axes = [];
  for (let g = 1; g < 9; g++) {
    const e = scene('docks', -8); e.graine = g * 7919;
    donner(e.v[1], 'huile'); e.v[1].cap += Math.PI; // la flaque tombe devant l'autre
    e.v[0].vx = Math.sin(e.v[0].cap) * 30; e.v[0].vz = Math.cos(e.v[0].cap) * 30;
    e.v[1].i = 25; const p = construire('docks'), q = p.pts[34]; Object.assign(e.v[1], { x: q.x, z: q.z, i: 34, d: 34 * p.pas, cap: Math.atan2(q.tx, q.tz) });
    pas(e, [rien, tirer]);
    e.flaques[0].age = 1;
    let t = 0, cap0;
    for (let s = 0; s < 240; s++) { e.v[1].vx = e.v[1].vz = 0; pas(e, [rien, arret]); if (e.v[0].toupie) { cap0 ??= e.v[0].cap; t += DT; } else if (t) break; if (e.v[0].chute) break; }
    if (e.v[0].chute) continue;
    assert.ok(t > 0.95 && t < 2.1, `durée ${t}`);
    axes.push((((e.v[0].cap - cap0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
  }
  assert.ok(axes.length >= 3 && Math.max(...axes) - Math.min(...axes) > 1, axes.map((x) => x.toFixed(1)).join(' '));
});
test('roquettes : cinq tirs, perte de contrôle plus courte que l’huile', () => {
  const e = scene(); donner(e.v[0], 'roquette');
  let touche = 0;
  for (let k = 0; k < 5; k++) { assert.equal(e.v[0].poche[0][1], 5 - k); immobile(e, DT, [tirer, rien]); if (!touche) immobile(e, 0.3); touche ||= e.v[1].toupie; }
  assert.equal(e.v[0].poche.length, 0);
  assert.ok(touche > 0 && touche < 0.9);
});
test('tazer : au contact l’autre explose ; sinon c’est soi, après 4 à 5 s', () => {
  const e = scene('docks', 14); donner(e.v[0], 'tazer');
  immobile(e, DT, [tirer, rien]);
  immobile(e, 3.9); assert.ok(!e.v[0].mort);
  immobile(e, 1); assert.ok(e.v[0].mort > 0 && e.v[0].noir > 0 && !e.v[1].mort);
  const f = scene('docks', 3); donner(f.v[0], 'tazer');
  immobile(f, DT * 2, [tirer, rien]);
  assert.ok(f.v[1].mort > 0 && !f.v[0].mort && !f.v[0].tazer);
});
test('géante : pas de choc, elle aplatit et ralentit l’autre', () => {
  const e = scene('docks', 3); donner(e.v[0], 'geant');
  pas(e, [tirer, rien]); pas(e, [rien, rien]);
  assert.ok(e.v[1].plat > 2 && !e.v[1].sonne && !e.v[0].plat);
});
test('rebond et vol : aucun contact, plus vite ; le vol passe au-dessus du vide', () => {
  for (const o of ['rebond', 'vol']) {
    const e = scene('glacier', 1); donner(e.v[0], o);
    pas(e, [tirer, rien]);
    let max = 0;
    for (let s = 0; s < 150; s++) { e.v[1].d = e.v[0].d; pas(e, [robot(e, 0, 1.4), arret]); max = Math.max(max, Math.hypot(e.v[0].vx, e.v[0].vz)); assert.ok(!e.v[1].sonne); }
    assert.ok(max > 39, `${o} ${max}`);
  }
  const v = Object.assign(creerPartie('docks', 1).v[0], { vol: 3 });
  for (let s = 0; s < 150; s++) { avancer('docks', v, rien); assert.ok(!v.chute); }
});
test('turbo : la voiture juste derrière devient noire ; tomber fait exploser', () => {
  const e = scene('docks', 5); donner(e.v[1], 'turbo');
  pas(e, [rien, tirer]); pas(e, [rien, rien]);
  assert.ok(e.v[0].noir > 2 && !e.v[0].mort);
  const f = scene('docks', 20), sons = [];
  for (let s = 0; s < 600 && !sons.includes('explose'); s++) { pas(f, [rien, arret]); f.phase = 'course'; f.score = [0, 0]; sons.push(...f.sons); }
  assert.ok(sons.includes('chute') && sons.includes('explose') && f.v[0].noir > 0);
});
for (const { id } of PISTES)
  test(`${id} : du vide, au moins un mur et un cul-de-sac`, () => {
    const p = construire(id), bas = (l) => l.some((c) => c.some((x) => x));
    assert.ok(bas(p.mur), 'mur');
    assert.ok(p.large.some((c) => c.some((x) => x > p.demi + 6)), 'cul-de-sac');
  });
test('exploser ou tomber coûte presque toujours la manche', () => {
  let perdues = 0, total = 0;
  for (const { id } of PISTES) for (let g = 0; g < 8; g++) for (const sort of ['chute', 'mort']) {
    const e = creerPartie(id, g * 311 + 5), n = 200 + g * 170;
    for (let s = 0; s < n || e.phase !== 'course' || Math.abs(e.v[0].d - e.v[1].d) > 6; s++) { e.prochain = 1e9; e.score = [0, 0]; pas(e, [robot(e, 0, 0.94), robot(e, 1, 0.94)]); if (s > 9000) break; }
    const m = e.score[1];
    Object.assign(e.v[0], sort === 'mort' ? { mort: 1.1, noir: 2 } : { chute: 1.1 });
    let gagne = null;
    for (let s = 0; s < 60 * 6 && gagne === null; s++) { e.prochain = 1e9; pas(e, [robot(e, 0, 0.94), robot(e, 1, 0.94)]); if (e.phase === 'manche') gagne = e.gagnant; }
    total++; if (gagne === 1) perdues++; void m;
  }
  console.log(`manche perdue ${perdues} fois sur ${total} après une explosion, écart ${ECART} m`);
  assert.ok(perdues / total > 0.8);
});
test('un bonus n’est pris que par un joueur, le plus proche', () => {
  const e = scene('docks', 1), n = e.v[1];
  e.bonus = [{ id: 1, o: 'vol', x: n.x, z: n.z, y: n.y, i: n.i, c: 0, age: 0 }];
  pas(e, [rien, rien]);
  assert.deepEqual([e.v[0].poche.length, e.v[1].poche.length, e.bonus.length], [0, 1, 0]);
});
test('manche gagnée : tout s’arrête net', () => {
  const e = creerPartie('carriere', 4);
  for (let s = 0; e.phase !== 'manche' && s < 9000; s++) pas(e, [robot(e, 0, 1), arret]);
  const fige = JSON.stringify(e.v);
  for (let s = 0; s < 90; s++) pas(e, [{ dir: 1 }, { dir: -1 }]);
  assert.equal(e.phase, 'manche');
  assert.equal(JSON.stringify(e.v), fige);
});
test('sans accélérateur, la voiture ne part pas et ralentit en roue libre', () => {
  const v = creerPartie('docks', 1).v[0], vit = () => Math.hypot(v.vx, v.vz);
  for (let s = 0; s < 120; s++) avancer('docks', v, { dir: 0 });
  assert.equal(vit(), 0);
  for (let s = 0; s < 50; s++) avancer('docks', v, { dir: 0, gaz: true });
  const lance = vit();
  for (let s = 0; s < 40; s++) avancer('docks', v, { dir: 0 });
  assert.ok(lance > 15 && vit() < lance - 4 && vit() > 3, `${lance} puis ${vit()}`);
});

const { Prediction } = await import('../largue/src/prediction.js');
/** Enfoncement des deux carrosseries, en mètres. */
function imbrique(a, b) {
  let m = 0;
  for (const s of [1, -1]) for (const t of [1, -1]) m = Math.max(m, 2 - Math.hypot(b.x + Math.sin(b.cap) * 1.15 * t - a.x - Math.sin(a.cap) * 1.15 * s, b.z + Math.cos(b.cap) * 1.15 * t - a.z - Math.cos(a.cap) * 1.15 * s));
  return m;
}
/** Deux pilotes qui se rentrent dedans sans arrêt. */
const bagarreur = (e, k, s) => {
  const r = robot(e, k, 1), v = e.v[k], o = e.v[1 - k], a = Math.atan2(o.x - v.x, o.z - v.z) - v.cap;
  if (Math.hypot(o.x - v.x, o.z - v.z) < 9 && Math.floor(s / 90) % 3) r.dir = Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2));
  return { ...r, tir: false, change: false };
};
for (const trajet of [2, 5, 9])
  test(`en ligne, ${Math.round(trajet * 16.7)} ms de trajet : les voitures ne se traversent jamais chez l’invité`, () => {
    const e = creerPartie('docks', 2), p = new Prediction(), aller = [], retour = [];
    let cmd = { dir: 0 }, vuTic = 0, recuA = 0, manche = -1, lot = 0, max = 0, chocs = 0, erreur = 0, n = 0, image = null, bond = 0;
    for (let s = 1; s < 60 * 150; s++) {
      e.prochain = 1e9; e.score = [0, 0];
      while (aller[0]?.a <= s) { ({ cmd, tic: vuTic } = aller.shift()); recuA = s; }
      const c0 = bagarreur(e, 0, s);
      pas(e, [c0, cmd]);
      Object.assign(e.v[0], { dir: c0.dir, gaz: 1, frein: c0.frein ? 1 : 0 });
      chocs += e.sons.filter((x) => x === 'tole' || x === 'mur').length;
      if (s % 3 === 0) retour.push({ a: s + trajet, v: structuredClone(e.v), ph: e.phase, m: e.manche, ack: vuTic + s - recuA, lot: ++lot });
      const c1 = bagarreur(e, 1, s);
      const course = p.v && image?.ph === 'course';
      p.avancer(s, c1, course);
      if (s % 3 === 0) aller.push({ a: s + trajet, cmd: c1, tic: s });
      while (retour[0]?.a <= s) { image = retour.shift(); p.recevoir('docks', image.v, image.ph === 'course', image.ack, s, image.m !== manche); manche = image.m; }
      p.amortir(DT);
      if (!p.v || e.phase !== 'course' || image.ph !== 'course' || image.m !== e.manche || p.v.some((v) => v.chute || v.mort || v.abri) || Math.abs(p.v[0].y - p.v[1].y) > 1.5) { bond = 0; continue; }
      const [a, b] = p.vue();
      max = Math.max(max, imbrique(a, b)); n++;
      if (!e.v[0].chute) erreur += Math.hypot(a.x - e.v[0].x, a.z - e.v[0].z);
    }
    void bond;
    console.log(`trajet ${trajet} pas : ${chocs} chocs, enfoncement max ${max.toFixed(2)} m, adversaire à ${(erreur / n).toFixed(2)} m de sa vraie place`);
    assert.ok(chocs > 15 && n > 1000);
    assert.ok(max < 0.12, `enfoncement ${max}`);
  });

const { VOITURES } = await import('../largue/src/sim.js');
test('voitures : chacune a son caractère, et le garde après une chute ou une manche', () => {
  const mesure = (modele) => {
    const v = { ...creerPartie('docks', 1, [modele, 0]).v[0], vol: 0 };
    let a30 = 0, max = 0;
    const e = creerPartie('docks', 1, [modele, 0]); e.v[1].d = 1e6; void v;
    for (let s = 0; s < 900; s++) { e.t = s * DT; avancer('docks', e.v[0], robot(e, 0, 1.2)); const vit = Math.hypot(e.v[0].vx, e.v[0].vz); if (!a30 && vit > 25) a30 = s * DT; max = Math.max(max, vit); }
    return { a30, max };
  };
  const m = Object.fromEntries(VOITURES.map((x, i) => [x.id, mesure(i)]));
  assert.ok(m.fleche.max > m.puce.max + 2 && m.puce.a30 < m.fleche.a30, JSON.stringify(m));
  const e = creerPartie('docks', 1, [2, 5]);
  e.v[0].chute = DT / 2; e.phase = 'course';
  pas(e, [rien, rien]);
  assert.equal(e.v[0].modele, 2);
  e.phase = 'manche'; e.gagnant = 0; e.t = 3; pas(e, [rien, rien]);
  assert.deepEqual(e.v.map((v) => v.modele), [2, 5]);
});
test('le pick-up pousse plus fort que la puce', () => {
  const recul = (modele) => { const a = auto({ z: -4.2, vz: 30, modele }), b = auto({ vz: 20 }); heurter(a, b); return b.vz; };
  assert.ok(recul(5) > recul(2) + 1.5, `${recul(5)} contre ${recul(2)}`);
});
test('équilibre : aucune voiture ne domine ni ne coule', () => {
  const g = VOITURES.map(() => 0), n = VOITURES.map(() => 0);
  VOITURES.forEach((_, a) => VOITURES.forEach((__, b) => {
    if (a === b) return;
    for (const { id } of PISTES) {
      const e = creerPartie(id, a * 31 + b * 7 + 3, [a, b]);
      for (let s = 0; s < 60 * 45 && e.phase !== 'fin'; s++) pas(e, [robot(e, 0, 1.02), robot(e, 1, 1.02)]);
      const d = e.score[0] - e.score[1] || Math.sign(e.v[0].d - e.v[1].d) * 0.5;
      n[a]++; n[b]++; if (d > 0) g[a]++; else g[b]++;
    }
  }));
  const t = g.map((x, i) => Math.round((100 * x) / n[i]));
  console.log('duels gagnés', VOITURES.map((v, i) => `${v.nom} ${t[i]} %`).join(', '));
  assert.ok(Math.min(...t) >= 33 && Math.max(...t) <= 67);
});
test('la manche dit ce qui l’a coûtée', () => {
  const e = scene('docks', 30); e.v[0].d = 0; e.v[1].d = 20;
  Object.assign(e.v[0], { x: e.v[0].x + 40 });
  for (let s = 0; s < 400 && e.phase === 'course'; s++) pas(e, [rien, robot(e, 1, 1)]);
  assert.equal(e.gagnant, 1); assert.equal(e.cause, 'chute');
});

for (const { id } of PISTES)
  test(`${id} : raccourcis praticables et plus courts`, () => {
    const p = construire(id), pmax = Math.max(...p.pts.map((q, i) => Math.abs(p.pts[(i + 4) % p.N].y - q.y) / (4 * p.pas)));
    console.log(id, `pente max ${(pmax * 100).toFixed(0)} %, raccourcis :`, p.raccourcis.map((c) => `gain ${c.gain.toFixed(0)} m`).join(', ') || 'aucun');
    p.raccourcis.forEach((c, k) => {
      const v = creerVoiture(), q = p.pts[c.a - 20], depart = (c.a - 20) * p.pas;
      Object.assign(v, { i: c.a - 20, d: depart, x: q.x, z: q.z, y: q.y, cap: Math.atan2(q.tx, q.tz) });
      let pris = false, s = 0, dmax = 0;
      for (; s < 60 * 20 && v.i < c.b + 12; s++) {
        const u = v.r === k ? v.j + 7 : v.i + 7 - c.a, but = v.r < 0 && v.i > c.b - 8 ? p.pts[(v.i + 7) % p.N] : u < 0 ? p.pts[v.i + 7] : u < c.N ? c.pts[u] : p.pts[(c.b + u - c.N + 1) % p.N];
        const a = Math.atan2(but.x - v.x, but.z - v.z) - v.cap, ec = Math.atan2(Math.sin(a), Math.cos(a)), avant = v.d;
        avancer(id, v, { dir: Math.max(-1, Math.min(1, ec * 3)), gaz: Math.hypot(v.vx, v.vz) < 17 });
        pris ||= v.r === k; dmax = Math.max(dmax, Math.abs(v.d - avant));
        assert.ok(!v.chute, `chute au raccourci ${k}, position ${v.j}/${c.N}`);
      }
      assert.ok(pris && v.r === -1 && s < 1200, 'pris puis quitté');
      assert.ok(dmax < 2 && Math.abs(v.d - v.i * p.pas) < 3, `distance continue ${dmax.toFixed(1)} ${(v.d - v.i * p.pas).toFixed(1)}`);
    });
  });
test('en côte : freiner devant l’autre l’arrête net et le renvoie en bas ; à plat, simple choc', () => {
  const p = construire('volcan'), monte = (i) => (p.pts[(i + 14) % p.N].y - p.pts[i].y) / 14;
  let haut = 0; for (let i = 20; i < p.N - 30; i++) if (monte(i) > monte(haut) && !p.raccourcis.some((c) => i > c.a - 20 && i < c.b)) haut = i;
  const essai = (i) => {
    const e = scene('volcan', 0);
    e.v.forEach((v, k) => { const n = i + (k ? 7 : 0), q = p.pts[n]; Object.assign(v, creerVoiture(), { i: n, d: n * p.pas, x: q.x, z: q.z, y: q.y, cap: Math.atan2(q.tx, q.tz), vx: q.tx * (k ? 6 : 28), vz: q.tz * (k ? 6 : 28) }); });
    let bascule = 0, recul = 0, d0;
    for (let s = 0; s < 90; s++) { pas(e, [rien, arret]); e.phase = 'course'; if (e.v[0].bascule && !bascule) d0 = e.v[0].d; bascule = Math.max(bascule, e.v[0].bascule); if (d0) recul = Math.max(recul, d0 - e.v[0].d); }
    return { bascule, recul };
  };
  const cote = essai(haut); let plat = 60; while (Math.abs(monte(plat)) > 0.02 || p.pts[plat].y > 1) plat++;
  assert.ok(cote.bascule > 0.9 && cote.recul > 3, JSON.stringify(cote));
  assert.equal(essai(plat).bascule, 0);
});
