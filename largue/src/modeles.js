// Modèles : voitures, bonus, missile.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { assembler, texte, toile } from './matieres.js';

function profil(points, largeur, biseau) {
  const f = new T.Shape(points.map(([z, y]) => new T.Vector2(z, y)));
  const g = new T.ExtrudeGeometry(f, { depth: largeur - biseau * 2, bevelEnabled: true, bevelSize: biseau, bevelThickness: biseau, bevelSegments: 3, steps: 1 });
  g.translate(0, 0, -largeur / 2 + biseau); g.rotateY(-Math.PI / 2); // z du profil → avant de la voiture
  return g;
}
const ombre = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

/** Silhouettes : profils [z, y] de la caisse et de la cabine, toit, roues, accessoires. */
const CORPS = [
  { bas: [[-1.95, 0.42], [-2.0, 0.95], [-1.5, 1.14], [-0.4, 1.1], [0.75, 1.02], [1.75, 0.8], [2.1, 0.55], [2.0, 0.36]], cab: [[-1.25, 1.05], [-0.85, 1.56], [0.05, 1.6], [0.8, 1.02]], toit: [1.24, 1.69, -0.42, 1], roue: [1, 1], aileron: 1.78 },
  { bas: [[-2.1, 0.4], [-2.15, 0.86], [-1.5, 0.98], [-0.2, 0.9], [1.2, 0.72], [2.35, 0.42], [2.3, 0.3]], cab: [[-1.0, 0.9], [-0.5, 1.28], [0.1, 1.3], [1.05, 0.84]], toit: [1.0, 1.4, -0.2, 0.6], roue: [0.95, 1], aileron: 1.62, large: 1.8 },
  { bas: [[-1.4, 0.45], [-1.5, 1.05], [-1.1, 1.25], [0.6, 1.2], [1.35, 1.0], [1.55, 0.6], [1.45, 0.4]], cab: [[-1.2, 1.15], [-0.95, 1.86], [0.3, 1.88], [0.95, 1.15]], toit: [1.2, 1.97, -0.32, 1.3], roue: [0.86, 0.86], large: 1.6, court: true },
  { bas: [[-1.8, 0.5], [-1.9, 1.15], [-1.3, 1.28], [0.7, 1.22], [1.7, 1.02], [1.95, 0.7], [1.85, 0.46]], cab: [[-1.65, 1.18], [-1.35, 1.8], [0.1, 1.82], [0.85, 1.18]], toit: [1.24, 1.91, -0.62, 1.4], roue: [1.12, 1.12], aileron: 2.12, phares: true },
  { bas: [[-2.2, 0.42], [-2.25, 1.0], [-1.6, 1.12], [0.2, 1.06], [1.9, 1.0], [2.25, 0.78], [2.2, 0.38]], cab: [[-1.6, 1.05], [-0.95, 1.5], [-0.15, 1.52], [0.35, 1.04]], toit: [1.24, 1.61, -0.56, 0.7], roue: [1, 1.18], moteur: true },
  { bas: [[-2.2, 0.6], [-2.25, 1.15], [-0.55, 1.18], [0.4, 1.3], [1.7, 1.24], [2.1, 1.0], [2.05, 0.55]], cab: [[-0.6, 1.2], [-0.45, 2.0], [0.55, 2.02], [1.1, 1.26]], toit: [1.3, 2.11, 0.06, 0.95], roue: [1.22, 1.22], benne: true },
];

export function voiture(couleur, numero, modele = 0) {
  const K = CORPS[modele] ?? CORPS[0], [lt, yt, zt, pt] = K.toit;
  const g = new T.Group(), caisse = new T.Group(); g.add(caisse);
  const laque = new T.MeshPhysicalMaterial({ color: couleur, roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08 });
  const piece = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 });
  const vitre = new T.MeshPhysicalMaterial({ color: 0x0b1420, roughness: 0.05, metalness: 0.4, clearcoat: 1 });
  const large = K.large ?? 1.72, bas = profil(K.bas, large, 0.12), cabine = profil(K.cab, Math.min(1.42, large - 0.34), 0.1);
  const toit = new RoundedBoxGeometry(lt, 0.09, pt, 2, 0.04);
  caisse.add(ombre(new T.Mesh(bas, laque)), ombre(new T.Mesh(cabine, vitre)));
  const t = ombre(new T.Mesh(toit, laque)); t.position.set(0, yt, zt); caisse.add(t);
  // Ailes bombées au-dessus des roues.
  const [ra, rb] = K.roue, za = K.court ? 0.95 : 1.2, zb = K.court ? -0.95 : -1.15, avantB = K.bas.at(-2)[0], arriereB = K.bas[1][0];
  for (const [z, e] of [[za, ra], [zb, rb]]) for (const x of [0.94, -0.94]) { const a = ombre(new T.Mesh(new T.TorusGeometry(0.6 * e, 0.13, 8, 14, Math.PI), laque)); a.rotation.y = Math.PI / 2; a.position.set(x, 0.5 * e, z); a.scale.z = 2.1; caisse.add(a); }
  const B = (l, h, p) => new RoundedBoxGeometry(l, h, p, 2, Math.min(l, h, p) * 0.3), N = 0x14161d, G = 0x8d949f, W = 0xfff4dc;
  const Z = [0, 0, 0], dos = yt + 0.055, pieces = [
    [B(1.95, 0.18, 0.4), [0, 0.42, avantB - 0.04], Z, 1, N], [B(1.8, 0.24, 0.3), [0, 0.46, arriereB], Z, 1, N], [B(0.16, 0.16, 1.9), [0.96, 0.4, 0], Z, 1, N], [B(0.16, 0.16, 1.9), [-0.96, 0.4, 0], Z, 1, N],
    ...[0.4, -0.4].map((x) => [new T.CylinderGeometry(0.11, 0.13, 0.4, 10), [x, 0.52, arriereB - 0.12], [Math.PI / 2, 0, 0], 1, G]),
    ...[0.86, -0.86].map((x) => [B(0.24, 0.16, 0.12), [x, K.cab.at(-1)[1] + 0.16, K.cab.at(-1)[0] - 0.25], Z, 1, N]),
    ...[0.36, -0.36].map((x) => [new T.BoxGeometry(0.2, 0.02, pt), [x, dos, zt], Z, 1, W]),
  ];
  if (K.aileron) pieces.push([B(2.15, 0.1, 0.6), [0, K.aileron, arriereB + 0.15], [-0.16, 0, 0], 1, N], ...[0.62, -0.62].map((x) => [B(0.08, K.aileron - 0.9, 0.4), [x, (K.aileron + 0.95) / 2, arriereB + 0.2], [0.2, 0, 0], 1, G]));
  if (K.phares) pieces.push([B(1.3, 0.1, 0.14), [0, 1.3, 1.45], Z, 1, N], ...[-0.48, -0.16, 0.16, 0.48].map((x) => [new T.CylinderGeometry(0.15, 0.15, 0.14, 12), [x, 1.42, 1.5], [Math.PI / 2, 0, 0], 1, 0xfff2b0]), [B(1.1, 0.24, 0.8), [0, dos + 0.12, zt - 0.25], Z, 1, N]);
  if (K.moteur) pieces.push([B(0.8, 0.34, 0.9), [0, 1.2, 1.15], Z, 1, G], ...[-0.26, 0, 0.26].map((x) => [new T.CylinderGeometry(0.1, 0.1, 0.3, 8), [x, 1.48, 1.15], Z, 1, N]), ...[1, -1].flatMap((x) => [0, 1, 2].map((i) => [new T.CylinderGeometry(0.07, 0.07, 0.7, 8), [x * 1.0, 0.72, 0.9 - i * 0.3], [0, 0, x * 1.1], 1, G])));
  if (K.benne) pieces.push([B(1.4, 0.1, 1.35), [0, 1.2, -1.4], Z, 1, 0x2a2d35], ...[0.78, -0.78].map((x) => [B(0.12, 0.42, 1.55), [x, 1.38, -1.4], Z, 1, N]), [B(1.6, 0.42, 0.12), [0, 1.38, -2.12], Z, 1, N], ...[0.62, -0.62].map((x) => [new T.CylinderGeometry(0.08, 0.08, 1.1, 8), [x, 1.75, -0.72], Z, 1, G]), [B(1.4, 0.1, 0.12), [0, 2.28, -0.72], Z, 1, G], [B(2, 0.5, 0.14), [0, 0.78, avantB + 0.2], Z, 1, G], [new T.TorusGeometry(0.36, 0.16, 8, 16), [0, 1.42, -1.5], [Math.PI / 2, 0, 0], 1, 0x17181c]);
  else pieces.push([B(0.62, 0.1, 0.5), [0, K.moteur ? 0.9 : K.cab.at(-1)[1] + 0.02, K.cab.at(-1)[0] + 0.45], [0.14, 0, 0], 1, N]);
  caisse.add(ombre(new T.Mesh(assembler(pieces), piece)));
  const phare = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c0, emissiveIntensity: 1.6 }), feu = new T.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff1a0a, emissiveIntensity: 1.3 });
  for (const x of [0.62, -0.62]) {
    const a = new T.Mesh(new T.SphereGeometry(0.17, 12, 8), phare); a.position.set(x, K.bas.at(-2)[1] + 0.12, avantB - 0.14); a.scale.z = 0.5;
    const b = new T.Mesh(B(0.42, 0.14, 0.08), feu); b.position.set(x, K.bas[1][1] - 0.08, arriereB - 0.02); caisse.add(a, b);
  }
  g.feu = feu;
  // Numéro sur le capot.
  const rond = new T.Mesh(new T.CircleGeometry(0.42, 24), new T.MeshStandardMaterial({ map: toile(128, 128, (c) => { c.fillStyle = '#fff4dc'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#14161d'; c.font = 'italic 800 104px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(numero, 60, 70); }, { repete: false }), roughness: 0.6 }));
  rond.rotation.set(-Math.PI / 2, 0, Math.PI); rond.position.set(0, K.phares ? dos + 0.25 : dos + 0.02, K.phares ? zt - 0.25 : zt); rond.scale.setScalar(Math.min(0.9, pt * 1.05)); caisse.add(rond);
  const roue = assembler([
    [new T.TorusGeometry(0.33, 0.17, 10, 20), [0, 0, 0], [0, 0, 0], [1, 1, 1.35], 0x17181c], [new T.CylinderGeometry(0.27, 0.27, 0.3, 14), [0, 0, 0], [Math.PI / 2, 0, 0], 1, 0xc9ced6],
    ...[0, 1, 2, 3, 4].map((i) => [new T.BoxGeometry(0.08, 0.5, 0.34), [0, 0, 0], [0, 0, (i * Math.PI) / 5], 1, 0x5b626e]), [new T.CylinderGeometry(0.08, 0.08, 0.38, 8), [0, 0, 0], [Math.PI / 2, 0, 0], 1, couleur],
  ]);
  g.roues = [[0.98, za, ra], [-0.98, za, ra], [1.0, zb, rb], [-1.0, zb, rb]].map(([x, z, e]) => {
    const pivot = new T.Group(), m = ombre(new T.Mesh(roue, piece)), axe = new T.Group();
    axe.rotation.y = Math.PI / 2; axe.add(m); pivot.add(axe); pivot.position.set(x, 0.5 * e, z); pivot.scale.setScalar(e); g.add(pivot); pivot.tourne = m;
    return pivot;
  });
  g.flammes = [0.4, -0.4].map((x) => {
    const f = new T.Mesh(new T.ConeGeometry(0.24, 1.9, 10, 1, true), new T.MeshBasicMaterial({ color: 0x58d8ff, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false }));
    f.rotation.x = -Math.PI / 2; f.position.set(x, 0.5, -3.1); f.visible = false; g.add(f); return f;
  });
  g.ailes = new T.Group(); g.ailes.position.set(0, 1.3, -0.2); g.ailes.visible = false;
  for (const x of [1, -1]) { const w = ombre(new T.Mesh(assembler([0, 1, 2].map((i) => [B(2.1 - i * 0.45, 0.08, 0.55), [x * (1.6 - i * 0.12), 0, 0.4 - i * 0.5], [0, x * i * 0.2, 0], 1, i % 2 ? 0x8fd8ff : 0xffffff])), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }))); g.ailes.add(w); }
  g.add(g.ailes);
  g.caisse = caisse;
  // Voiture calcinée : toutes ses matières passent au noir.
  const mats = new Set(); g.traverse((o) => { if (o.isMesh && !g.flammes.includes(o)) mats.add(o.material); });
  const memo = [...mats].map((m) => [m, m.color.clone(), m.emissiveIntensity]);
  g.noircir = (oui) => { if (g.noir === oui) return; g.noir = oui; for (const [m, c, e] of memo) { if (oui) m.color.set(0x060505); else m.color.copy(c); if (e !== undefined) m.emissiveIntensity = oui ? 0 : e; } };
  return g;
}

/** Chaque bonus se reconnaît à sa forme, posé sur la piste. */
export function objetBonus(o) {
  const C = (a, b, h, n = 14) => new T.CylinderGeometry(a, b, h, n), S = (r) => new T.SphereGeometry(r, 14, 10), B = (l, h, q) => new T.BoxGeometry(l, h, q), Z = [0, 0, 0], g = new T.Group();
  const fleches = (s) => [1, -1].flatMap((x) => [[new T.ConeGeometry(0.42, 0.7, 4), [x * 1.55, 0.6, 0], [0, 0, -x * s * Math.PI / 2], 1, 0xffd23e], [B(0.5, 0.24, 0.24), [x * (1.55 - s * 0.5), 0.6, 0], Z, 1, 0xffd23e]]);
  const m = {
    turbo: () => [[C(0.42, 0.42, 1.5), [0, 0.7, 0], [Math.PI / 2, 0, 0], 1, 0x1677ff], [S(0.42), [0, 0.7, 0.75], Z, 1, 0x1677ff], [C(0.44, 0.44, 0.24), [0, 0.7, 0.1], [Math.PI / 2, 0, 0], 1, 0xffffff], [C(0.5, 0.26, 0.4), [0, 0.7, -0.9], [Math.PI / 2, 0, 0], 1, 0x8d949f], [new T.ConeGeometry(0.4, 1.1, 8), [0, 0.7, -1.6], [-Math.PI / 2, 0, 0], 1, 0xff7a1a], [new T.ConeGeometry(0.22, 0.7, 8), [0, 0.7, -1.45], [-Math.PI / 2, 0, 0], 1.2, 0xffe27a]],
    huile: () => [[C(0.62, 0.62, 1.5), [0, 0.8, 0], [0.5, 0, 0], 1, 0x1c1a26], ...[-0.5, 0, 0.5].map((y) => [C(0.67, 0.67, 0.1), [0, 0.8 + y * 0.88, y * 0.48], [0.5, 0, 0], 1, 0xe5322d]), [C(1.25, 1.35, 0.08, 18), [0, 0.06, 0.8], Z, 1, 0x050308]],
    colle: () => [[C(0.7, 0.5, 1), [0, 0.55, 0], Z, 1, 0xd9dee6], [S(0.66), [0, 1.05, 0], Z, [1, 0.6, 1], 0x5be02a], [S(0.26), [0.6, 0.72, 0.2], Z, [1, 2, 1], 0x5be02a], [S(0.22), [-0.5, 0.6, 0.4], Z, [1, 2.4, 1], 0x5be02a], [C(1.1, 1.2, 0.08, 16), [0.3, 0.06, 0.3], Z, 1, 0x3fb31a]],
    roquette: () => [...[[0, 0], [0.46, 0], [-0.46, 0], [0.23, 0.42], [-0.23, 0.42]].flatMap(([x, y]) => [[C(0.21, 0.21, 1.7), [x, 0.55 + y, 0], [Math.PI / 2, 0, 0], 1, 0x4f6b3a], [new T.ConeGeometry(0.18, 0.5, 10), [x, 0.55 + y, 1.05], [Math.PI / 2, 0, 0], 1, 0xff2f4e]]), [B(1.5, 0.2, 0.5), [0, 0.24, 0], Z, 1, 0x2a2e33]],
    tazer: () => [[S(0.5), [0, 0.8, 0], Z, 1, 0xfff36b], ...[0, 1, 2].map((i) => [new T.TorusGeometry(0.85, 0.07, 6, 20), [0, 0.8, 0], [i * 1.05, i * 0.8, 0], 1, 0x35e6ff]), ...[0, 1, 2, 3, 4, 5].map((i) => [new T.ConeGeometry(0.13, 0.9, 5), [Math.cos(i * 1.047) * 0.8, 0.8, Math.sin(i * 1.047) * 0.8], [Math.sin(i * 1.047) * 1.57, 0, -Math.cos(i * 1.047) * 1.57], 1, 0xffffff])],
    geant: () => fleches(1), mini: () => fleches(-1),
    rebond: () => [...Array.from({ length: 6 }, (_, i) => [new T.TorusGeometry(0.55, 0.09, 7, 18), [0, 0.2 + i * 0.22, 0], [Math.PI / 2 + 0.14, 0, 0], 1, 0xe8edf4]), [C(0.75, 0.75, 0.14), [0, 1.5, 0], Z, 1, 0xff5fa2], [C(0.75, 0.75, 0.14), [0, 0.08, 0], Z, 1, 0xff5fa2]],
    vol: () => [[S(0.36), [0, 0.8, 0], Z, [1, 1, 2], 0xffffff], ...[1, -1].flatMap((x) => [0, 1, 2].map((i) => [B(1.1 - i * 0.22, 0.07, 0.3), [x * (0.75 - i * 0.05), 0.86 + i * 0.03, 0.28 - i * 0.3], [0, x * i * 0.22, x * 0.22], 1, i % 2 ? 0x8fd8ff : 0xffffff]))],
  }[o]();
  g.add(ombre(new T.Mesh(assembler(m), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.05 }))));
  if (o === 'geant' || o === 'mini') { const v = voiture(0xb84dff, ''); v.scale.setScalar(o === 'geant' ? 0.5 : 0.24); if (o === 'mini') v.position.y = 0.3; g.add(v); }
  return g;
}
export const missile = () => ({
  geo: assembler([
    [new T.CylinderGeometry(0.3, 0.3, 1.5, 12), [0, 0, 0], [0, 0, 0], 1, 0xf4f4f4], [new T.ConeGeometry(0.3, 0.7, 12), [0, 1.1, 0], [0, 0, 0], 1, 0xff2f4e], [new T.CylinderGeometry(0.31, 0.31, 0.2, 12), [0, 0.45, 0], [0, 0, 0], 1, 0xff2f4e],
    ...[0, 1].map((i) => [new T.BoxGeometry(1.3, 0.55, 0.07), [0, -0.6, 0], [0, (i * Math.PI) / 2, 0], 1, 0xff2f4e]),
  ]), mat: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }),
});
export function portique(demi, fond) {
  const g = new T.Group(), l = demi + 1.6, acier = [];
  for (const s of [-1, 1]) for (const [dx, dz] of [[0, -0.6], [0, 0.6], [s * 1.0, 0]]) acier.push([new T.CylinderGeometry(0.13, 0.13, 13.5, 8), [s * l + dx, 1.2, dz], [0, 0, 0], 1, 0xdfe4ea]);
  for (const s of [-1, 1]) for (let y = -4; y < 7; y += 1.5) acier.push([new T.BoxGeometry(0.08, 0.08, 1.9), [s * l, y, 0], [0.9, 0, 0], 1, 0xaab2bd]);
  acier.push([new T.BoxGeometry(l * 2 + 2.4, 0.22, 1.5), [0, 7.9, 0], [0, 0, 0], 1, 0xdfe4ea], [new T.BoxGeometry(l * 2 + 2.4, 0.22, 1.5), [0, 5.5, 0], [0, 0, 0], 1, 0xdfe4ea]);
  g.add(ombre(new T.Mesh(assembler(acier), new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.35 }))));
  const m = new T.MeshStandardMaterial({ map: texte('LARGUÉ', fond, '#fff4dc'), emissiveIntensity: 0.35, roughness: 0.6 }); m.emissiveMap = m.map; m.emissive.set(0xffffff);
  for (const s of [-1, 1]) { const b = new T.Mesh(new T.PlaneGeometry(l * 2 + 1, 2.2), m); b.position.set(0, 6.7, s * 0.78); if (s < 0) b.rotation.y = Math.PI; g.add(b); }
  return g;
}
