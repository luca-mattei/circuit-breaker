import assert from 'node:assert/strict';
import { test } from 'node:test';
import { construire, PISTES } from '../largue/src/pistes.js';
import { creerPartie, DT, MANCHES, pas, robot, avancer, creerVoiture, heurter } from '../largue/src/sim.js';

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
      while (e.phase !== 'fin' && s < 60 * 900) {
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
    avancer('docks', v, { dir: 0, frein: false });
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
  const pose = (v, cote, elanLat) => Object.assign(v, creerVoiture(), { i: 30, d: 30, y: q.y, x: q.x - q.tz * cote, z: q.z + q.tx * cote, cap: Math.atan2(q.tx, q.tz), vx: q.tx * 25 - q.tz * elanLat, vz: q.tz * 25 + q.tx * elanLat });
  pose(e.v[0], c, 0); pose(e.v[1], c - 2.1, 14);
  e.phase = 'course';
  for (let s = 0; s < 60 && !e.v[0].chute; s++) pas(e, [{ dir: 0 }, { dir: 0 }]);
  assert.ok(e.v[0].chute > 0);
});
