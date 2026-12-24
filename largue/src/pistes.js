// Pistes : points de contrôle [x, z, hauteur] d'une boucle, demi-largeur, thème.
// Tracés originaux. La courbe passe par tous les points (Catmull-Rom fermée).
export const PISTES = [
  {
    id: 'carriere', relief: 1.5,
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
    id: 'docks', relief: 1,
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
    id: 'glacier', relief: 1.5,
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
  {
    id: 'volcan', relief: 1.35, nom: 'Le Volcan', demi: 7.4, adherence: 0.95,
    points: [
      [0, 0, 0], [4, 58, 0], [-14, 108, 5], [8, 152, 10], [56, 160, 10], [84, 124, 4], [74, 80, 0], [104, 48, 0],
      [148, 62, 6], [164, 108, 11], [206, 128, 9], [240, 96, 2], [226, 50, 0], [180, 16, 0], [196, -32, 5],
      [168, -68, 8], [120, -56, 4], [84, -22, 0], [46, -52, 0], [12, -46, 0],
    ],
  },
  {
    id: 'jungle', relief: 1.1, nom: 'La Jungle', demi: 7.6, adherence: 0.88,
    points: [
      [0, 0, 0], [0, 50, 3], [-28, 88, 7], [-22, 134, 7], [22, 148, 2], [60, 124, 0], [104, 140, 4], [144, 122, 9],
      [140, 78, 9], [98, 62, 3], [92, 22, 0], [130, 0, 0], [176, 18, 5], [216, 0, 9], [208, -46, 6], [164, -58, 0],
      [118, -46, 0], [76, -66, 4], [34, -56, 3], [6, -38, 0],
    ],
  },
  {
    id: 'orbite', relief: 1.2, nom: 'Orbite', demi: 7, adherence: 1.08,
    points: [
      [0, 0, 0], [0, 64, 0], [0, 118, 6], [36, 146, 10], [72, 122, 10], [66, 76, 4], [88, 40, 0], [130, 44, 0],
      [150, 84, 5], [138, 128, 10], [170, 160, 12], [212, 144, 8], [218, 96, 2], [198, 50, 0], [214, 2, 4],
      [186, -40, 9], [138, -36, 9], [96, -14, 3], [58, -48, 0], [18, -46, 0],
    ],
  },
];

const PAS = 1; // un échantillon par mètre environ

function catmull(a, b, c, d, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
}

/**
 * Bords de la piste, sans marquage : le vide presque partout, un mur dans certains virages, et des
 * culs-de-sac où la piste a l'air de continuer tout droit. large[côté][i], mur[côté][i], côté 0 = gauche.
 */
function border(p) {
  const { pts, N, pas, demi } = p, n = (m) => Math.round(m / pas);
  p.large = [0, 1].map(() => new Float32Array(N).fill(demi));
  p.mur = [0, 1].map(() => new Uint8Array(N));
  const tourne = (i) => { const a = pts[(i - n(13) + N) % N], b = pts[(i + n(13)) % N]; return Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz); };
  const t = pts.map((_, i) => tourne(i)), virages = [];
  for (let i = 0; i < N; i++) {
    if (Math.abs(t[i]) < 0.62) continue;
    let max = true;
    for (let k = -n(22); k <= n(22) && max; k++) max = Math.abs(t[(i + k + N) % N]) <= Math.abs(t[i]);
    if (max && i > n(30) && i < N - n(20)) { virages.push(i); i += n(22); }
  }
  virages.forEach((i, k) => {
    const c = t[i] > 0 ? 0 : 1, s = c ? 1 : -1; // extérieur du virage
    if (k % 3 === 1) { for (let j = -n(17); j <= n(13); j++) p.mur[c][(i + j + N) % N] = 1; return; }
    if (k % 3 === 2) return;
    const plus = 9, libre = [];
    for (let j = -n(20); j <= n(2); j++) {
      const m = (i + j + N) % N, q = pts[m], x = q.x - q.tz * s * (demi + plus), z = q.z + q.tx * s * (demi + plus);
      if (pts.some((o, l) => Math.min(Math.abs(l - m), N - Math.abs(l - m)) > n(34) && Math.hypot(o.x - x, o.z - z) < demi + 4)) return;
      libre.push([m, Math.min(1, (j + n(20)) / n(15))]);
    }
    for (const [m, r] of libre) p.large[c][m] = demi + plus * r * r * (3 - 2 * r);
  });
}

/**
 * Raccourcis : une passerelle étroite, sans mur, qui coupe l'intérieur d'une grande courbe. Cherchés sur
 * le tracé : assez de gain, pas trop loin de la route (caméra commune), à l'écart du reste du circuit.
 */
function couper(p) {
  const { pts, N, pas, demi } = p, n = (m) => Math.round(m / pas), essais = [];
  p.raccourcis = [];
  for (let a = n(30); a < N - n(130); a += 3) for (let L = 46; L <= 124; L += 6) {
    const b = a + n(L), A = pts[a], B = pts[b];
    if (b > N - n(20)) break;
    const corde = Math.hypot(B.x - A.x, B.z - A.z);
    if (L - corde < 9 || corde < 26) continue;
    const m = Math.round(corde * 1.06), f = corde * 0.75, c = [];
    for (let k = 0; k <= m; k++) {
      const t = k / m, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, -2 * t3 + 3 * t2, t3 - t2];
      c.push({ x: h[0] * A.x + h[1] * A.tx * f + h[2] * B.x + h[3] * B.tx * f, z: h[0] * A.z + h[1] * A.tz * f + h[2] * B.z + h[3] * B.tz * f, y: A.y + (B.y - A.y) * (t2 * (3 - 2 * t)) });
    }
    let long = 0, ecart = 0, ok = true;
    for (let k = 1; k <= m; k++) long += Math.hypot(c[k].x - c[k - 1].x, c[k].z - c[k - 1].z);
    if (L - long < 8 || L - long > 19) continue; // un avantage, pas la manche d'office
    const pres1 = [], proj = [];
    for (let k = 0; k <= m && ok; k += 2) {
      let pres = 1e9, im = a;
      for (let i = 0; i < N; i += 2) {
        const d = Math.hypot(pts[i].x - c[k].x, pts[i].z - c[k].z);
        if (i >= a && i <= b) { if (d < pres) { pres = d; im = i; } } else if (d < demi + 5 && Math.min(Math.abs(i - a), Math.abs(i - b)) > n(16)) ok = false;
      }
      ecart = Math.max(ecart, pres); pres1.push(pres); proj.push(im);
    }
    if (!ok || ecart < demi + 5 || ecart > 24) continue;
    // Tant qu'il touche la route, le raccourci est à sa hauteur ; ensuite il rejoint l'autre côté d'un trait.
    const loin = pres1.map((d) => d > demi + 3.6), k1 = Math.max(0, loin.indexOf(true) - 1) * 2, k2 = Math.min(loin.length - 1, loin.lastIndexOf(true) + 1) * 2;
    const y1 = pts[proj[k1 / 2]].y, y2 = pts[proj[k2 / 2]].y;
    for (let k = 0; k <= m; k++) {
      const t = (k - k1) / (k2 - k1), f0 = Math.min(proj.length - 1, Math.floor(k / 2)), f1 = Math.min(proj.length - 1, f0 + 1);
      c[k].y = t > 0 && t < 1 ? y1 + (y2 - y1) * t : (pts[proj[f0]].y + pts[proj[f1]].y) / 2;
    }
    if (c.some((q, k) => k > 3 && Math.abs(q.y - c[k - 4].y) > 1.5)) continue;
    const brut = c.map((q) => q.y); c.forEach((q, k) => { if (k > k1 - 6 && k < k2 + 6) { let t = 0, n1 = 0; for (let j = Math.max(0, k - 4); j <= Math.min(m, k + 4); j++) { t += brut[j]; n1++; } q.y = k > k1 && k < k2 ? t / n1 : q.y; } });
    essais.push({ a, b, pts: c, gain: L - long, long, demi: 2.7 });
  }
  for (const e of essais.sort((x, y) => y.gain - x.gain)) {
    if (p.raccourcis.length === 2) break;
    if (p.raccourcis.some((o) => e.a < o.b + n(60) && e.b > o.a - n(60))) continue;
    const M = e.pts.length;
    e.pts.forEach((q, i) => { const u = e.pts[Math.max(0, i - 1)], v = e.pts[Math.min(M - 1, i + 1)], l = Math.hypot(v.x - u.x, v.z - u.z); q.tx = (v.x - u.x) / l; q.tz = (v.z - u.z) / l; });
    e.N = M;
    // Avancée sur le circuit le long du raccourci : au rythme de la route aux deux bouts, plus vite au milieu.
    const L = (e.b - e.a) * pas, u = e.long / L;
    e.avance = e.pts.map((_, i) => { const t = i / (M - 1), t2 = t * t, t3 = t2 * t; return L * (u * (t3 - 2 * t2 + t) + (-2 * t3 + 3 * t2) + u * (t3 - t2)); });
    // Côté intérieur dégagé à l'entrée et à la sortie.
    for (const i of [e.a, e.b]) for (let j = -n(6); j < n(24); j++) for (const k of [0, 1]) p.mur[k][(i + j + N) % N] = 0;
    p.raccourcis.push(e);
  }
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
    pts.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: Math.max(0, a[2] + (b[2] - a[2]) * t) * def.relief });
  }
  for (let i = 0; i < N; i++) {
    const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z);
    pts[i].tx = (b.x - a.x) / l;
    pts[i].tz = (b.z - a.z) / l;
  }
  const piste = { ...def, pts, N, pas: total / N, longueur: total };
  border(piste);
  couper(piste);
  cache.set(id, piste);
  return piste;
}
