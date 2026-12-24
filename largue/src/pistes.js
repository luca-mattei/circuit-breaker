// Pistes : points de contrôle [x, z, hauteur] d'une boucle, demi-largeur, thème.
// Tracés originaux. La courbe passe par tous les points (Catmull-Rom fermée).
export const PISTES = [
  {
    id: 'carriere',
    nom: 'La Carrière',
    demi: 7.5,
    adherence: 1,
    theme: { ciel: 0xe9b872, sol: 0xb8743a, route: 0x5a4a42, bord: 0xf2e2c4, bord2: 0xc2412d, decor: 0x8a4f28, decor2: 0xd49a5a, lumiere: 0xfff0d0, type: 'roche' },
    points: [
      [0, 0, 0], [0, 55, 0], [6, 105, 7], [40, 135, 9], [80, 120, 3], [92, 80, 0],
      [70, 50, 0], [86, 12, 5], [130, 4, 9], [165, 32, 9], [160, 78, 1], [182, 112, 0],
      [220, 104, 0], [236, 60, 6], [222, 10, 10], [190, -38, 4], [138, -52, 0],
      [92, -36, 0], [52, -64, 3], [16, -48, 0],
    ],
  },
  {
    id: 'docks',
    nom: 'Les Docks',
    demi: 7,
    adherence: 0.92,
    theme: { ciel: 0x141a3a, sol: 0x232b4d, route: 0x3a3f5c, bord: 0x3ef0d0, bord2: 0xff4fa3, decor: 0x3b57a6, decor2: 0xd8762f, lumiere: 0xb9c6ff, type: 'caisse' },
    points: [
      [0, 0, 0], [0, 60, 0], [0, 110, 0], [32, 134, 0], [66, 112, 0], [64, 66, 5],
      [92, 40, 9], [132, 52, 9], [140, 98, 2], [172, 124, 0], [208, 104, 0], [206, 58, 0],
      [172, 30, 0], [172, -16, 6], [140, -44, 8], [96, -30, 2], [58, -46, 0], [20, -44, 0],
    ],
  },
  {
    id: 'glacier',
    nom: 'Le Glacier',
    demi: 8.5,
    adherence: 0.7,
    theme: { ciel: 0xbfe3f5, sol: 0xe8f4fa, route: 0x8fb6cf, bord: 0x2b5c86, bord2: 0xffffff, decor: 0x2f6b57, decor2: 0xffffff, lumiere: 0xffffff, type: 'sapin' },
    points: [
      [0, 0, 0], [-6, 60, 4], [14, 112, 10], [62, 134, 12], [112, 118, 6], [130, 72, 1],
      [168, 52, 0], [210, 74, 4], [250, 54, 9], [256, 4, 9], [222, -36, 2], [170, -40, 0],
      [124, -18, 0], [84, -44, 3], [36, -50, 2],
    ],
  },
];

const PAS = 1; // un échantillon par mètre environ

function catmull(a, b, c, d, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
}

/** Échantillons régulièrement espacés : position, tangente, hauteur. Mis en cache par piste. */
const cache = new Map();
export function construire(id) {
  if (cache.has(id)) return cache.get(id);
  const def = PISTES.find((p) => p.id === id) ?? PISTES[0];
  const P = def.points, n = P.length, brut = [];
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 60; k++) {
      const [a, b, c, d] = [-1, 0, 1, 2].map((o) => P[(i + o + n) % n]);
      brut.push([0, 1, 2].map((j) => catmull(a[j], b[j], c[j], d[j], k / 60)));
    }
  const cumul = [0];
  for (let i = 0; i < brut.length; i++) {
    const a = brut[i], b = brut[(i + 1) % brut.length];
    cumul.push(cumul[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cumul.at(-1), N = Math.round(total / PAS), pts = [];
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = (i / N) * total;
    while (cumul[j + 1] <= s) j++;
    const t = (s - cumul[j]) / (cumul[j + 1] - cumul[j]);
    const a = brut[j], b = brut[(j + 1) % brut.length];
    pts.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: Math.max(0, a[2] + (b[2] - a[2]) * t) });
  }
  for (let i = 0; i < N; i++) {
    const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z);
    pts[i].tx = (b.x - a.x) / l;
    pts[i].tz = (b.z - a.z) / l;
  }
  const piste = { ...def, pts, N, pas: total / N, longueur: total };
  // Caisses bonus : des rangées de trois, tous les ~90 m.
  piste.caisses = [];
  const rangees = Math.floor(total / 90);
  for (let r = 0; r < rangees; r++)
    for (const cote of [-0.55, 0, 0.55]) {
      const i = Math.floor(((r + 0.6) / rangees) * N) % N, p = pts[i];
      piste.caisses.push({ i, x: p.x - p.tz * cote * def.demi, z: p.z + p.tx * cote * def.demi, y: p.y });
    }
  cache.set(id, piste);
  return piste;
}
