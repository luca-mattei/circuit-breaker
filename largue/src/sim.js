// Moteur de course, sans affichage : le même code tourne chez l'hôte, en prédiction chez l'invité
// et dans les tests. Pas fixe de 1/60 s.
import { construire } from './pistes.js';

export const DT = 1 / 60;
export const MANCHES = 8; // premier à huit manches
export const ECART = 34; // distance (m) à mettre pour gagner la manche, toujours la même : l'autre sort de l'écran
/** Tout ce qui fait la sensation au volant. Modifiable en jeu (bouton « réglages »), l'hôte l'impose aux deux. */
export const DEFAUT = {
  vitesse: 36, acceleration: 30, braquage: 3.1, adherence: 5.2,
  force: 1.35, // poussée du choc, au-delà du réaliste
  rebond: 0.55, // part de la vitesse d'impact rendue
  pivot: 1, // rotation donnée par un coup dans l'aile
  glisse: 0.22, // adhérence pendant qu'on est sonné : plus c'est bas, plus la poussée porte
  reprise: 5.5, // vitesse à laquelle la voiture arrête de pivoter
};
export const R = { ...DEFAUT };
const FROTTEMENT = 0.35, DEMI_LONG = 1.15, RAYON = 1, INERTIE = 1.9, MASSE_MINI = 0.35;
const FREIN = 46, GRAVITE = 42;
const PENTE = 24; // ce que la pente prend en montant et rend en descendant
const CHUTE = 1.1, MORT = 1.1; // s avant de revenir

/**
 * Voitures : chacune multiplie les réglages de base. Écarts volontairement faibles, le pilotage compte plus.
 * masse : qui pousse qui au contact.
 */
export const VOITURES = [
  { id: 'coupe', nom: 'Coupé', vitesse: 1.007, acceleration: 1.05, adherence: 1, braquage: 1, masse: 1 },
  { id: 'fleche', nom: 'Flèche', vitesse: 1.074, acceleration: 0.96, adherence: 0.92, braquage: 0.97, masse: 0.92 },
  { id: 'puce', nom: 'Puce', vitesse: 0.955, acceleration: 1.275, adherence: 1.12, braquage: 1.1, masse: 0.75 },
  { id: 'rallye', nom: 'Rallye', vitesse: 0.984, acceleration: 1.09, adherence: 1.35, braquage: 1.04, masse: 0.95 },
  { id: 'muscle', nom: 'Muscle', vitesse: 1.004, acceleration: 0.99, adherence: 0.74, braquage: 1, masse: 1.15 },
  { id: 'pick-up', nom: 'Pick-up', vitesse: 0.992, acceleration: 1.045, adherence: 1.05, braquage: 0.95, masse: 1.5 },
];
const fiche = (v) => VOITURES[v.modele] ?? VOITURES[0];

/** Bonus : charges, et durée de l'effet quand il porte sur la voiture. Tous se déclenchent à la main. */
export const BONUS = {
  turbo: { nom: 'turbo', charges: 1, duree: 1.7 },
  huile: { nom: 'huile', charges: 1 },
  colle: { nom: 'colle', charges: 1 },
  roquette: { nom: 'roquettes', charges: 5 },
  tazer: { nom: 'tazer', charges: 1, duree: 4.5 },
  geant: { nom: 'géante', charges: 1, duree: 5 },
  mini: { nom: 'mini', charges: 1, duree: 6 },
  rebond: { nom: 'rebond', charges: 1, duree: 4 },
  vol: { nom: 'vol', charges: 1, duree: 4 },
};
export const OBJETS = Object.keys(BONUS);
const EN_POCHE = 3;
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const DUREES = ['turbo', 'toupie', 'mini', 'geant', 'tazer', 'rebond', 'vol', 'plat', 'colle', 'noir', 'abri', 'sonne', 'bascule'];

export function creerVoiture() {
  return {
    x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, cap: 0, i: 0, d: 0, sol: true, w: 0, vire: 0, derape: 0, tour: 0,
    chute: 0, mort: 0, turbo: 0, toupie: 0, mini: 0, geant: 0, tazer: 0, rebond: 0, vol: 0, plat: 0, colle: 0, noir: 0, abri: 0, sonne: 0, bascule: 0,
    r: -1, j: 0, de: 0, res: 0, // raccourci suivi, position dessus, distance à son entrée
    poche: [], modele: 0,
  };
}
export const CHAMPS = [...Object.keys(creerVoiture()), 'dir', 'gaz', 'frein'];

export function creerPartie(pisteId, graine = Math.floor(Math.random() * 1e9), modeles = [0, 0]) {
  const e = {
    piste: pisteId, graine, phase: 'depart', t: 0, manche: 0, score: [0, 0], gagnant: null, cause: '', ennui: [['', -9], ['', -9]],
    v: modeles.map((modele) => ({ ...creerVoiture(), modele })), bonus: [], prochain: 2, flaques: [], roquettes: [], sons: [], suivant: 1,
  };
  aligner(e, 0);
  return e;
}
function hasard(e) {
  e.graine = (e.graine * 1103515245 + 12345) & 0x7fffffff;
  return e.graine / 0x7fffffff;
}
function aligner(e, i) {
  const p = construire(e.piste);
  i = ((i % p.N) + p.N) % p.N;
  e.v.forEach((v, k) => {
    const q = p.pts[i], c = (k === e.manche % 2 ? -1 : 1) * p.demi * 0.42;
    Object.assign(v, creerVoiture(), { modele: v.modele, x: q.x - q.tz * c, z: q.z + q.tx * c, y: q.y, cap: Math.atan2(q.tx, q.tz), i, d: i * p.pas });
  });
  Object.assign(e, { ennui: [['', -9], ['', -9]], flaques: [], roquettes: [], bonus: [], prochain: 1 + hasard(e) * 3, phase: 'depart', t: 0 });
}
/** Point de piste le plus proche, cherché autour du dernier connu : les ponts ne se mélangent pas. */
function reperer(p, x, z, i) {
  let mieux = i, dm = Infinity;
  for (let k = -14; k <= 14; k++) {
    const j = (i + k + p.N) % p.N, q = p.pts[j], d = (q.x - x) ** 2 + (q.z - z) ** 2;
    if (d < dm) [dm, mieux] = [d, j];
  }
  return mieux;
}
/** La voie sous la voiture : la route, ou le raccourci qu'elle suit. `pt(n)` : le point n pas plus loin. */
export function voie(p, v) {
  const c = v.r >= 0 ? p.raccourcis[v.r] : null;
  return c ? { c, q: c.pts[v.j], pt: (n) => (v.j + n < c.N ? c.pts[Math.max(0, v.j + n)] : p.pts[(c.b + v.j + n - c.N + 1) % p.N]) } : { c, q: p.pts[v.i], pt: (n) => p.pts[(v.i + n + p.N) % p.N] };
}
/** Pente dans le sens où regarde la voiture : positive en montée. */
export function pente(p, v) {
  const { q, pt } = voie(p, v), a = pt(-2), b = pt(2), l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return ((b.y - a.y) / l) * (q.tx * Math.sin(v.cap) + q.tz * Math.cos(v.cap));
}
const proche = (l, x, z, de, a) => { let m = de, dm = Infinity; for (let k = Math.max(0, de); k <= Math.min(l.length - 1, a); k++) { const d = (l[k].x - x) ** 2 + (l[k].z - z) ** 2; if (d < dm) [dm, m] = [d, k]; } return m; };
const travers = (q, x, z) => (x - q.x) * -q.tz + (z - q.z) * q.tx;

const enLAir = (v) => v.vol > 0 || v.rebond > 0;
const hors = (v) => v.chute > 0 || v.mort > 0;

function revenir(p, v, elan) {
  // Tombé d'un raccourci : retour à son entrée.
  if (v.r >= 0) { v.i = p.raccourcis[v.r].a; v.d = v.de; }
  const q = p.pts[v.i], garde = { i: v.i, d: v.d, poche: v.poche, modele: v.modele };
  Object.assign(v, creerVoiture(), garde, { x: q.x, z: q.z, y: q.y, vx: q.tx * elan, vz: q.tz * elan, cap: Math.atan2(q.tx, q.tz), abri: 1.3 });
}

/** Avance une voiture d'un pas. `c` : { dir: -1..1, gaz: bool, frein: bool }. Rend 'mur' au choc contre un mur. */
export function avancer(pisteId, v, c, actif = true) {
  const p = construire(pisteId), m = fiche(v);
  let bruit;
  // Tombée dans le vide : elle explose en bas, puis revient au milieu de la piste.
  if (v.chute) {
    v.chute -= DT;
    if (v.chute <= 0) { revenir(p, v, 18); return; }
    v.vy -= GRAVITE * DT;
    v.x += v.vx * DT; v.z += v.vz * DT; v.y += v.vy * DT; v.vire += 3.4 * DT;
    if (v.chute < CHUTE * 0.6) v.noir = 1;
    return;
  }
  // Explosée sur place : épave noire, puis on repart de là.
  if (v.mort) {
    v.mort -= DT;
    if (v.mort <= 0) { revenir(p, v, 8); return; }
    v.vx *= 0.94; v.vz *= 0.94; v.x += v.vx * DT; v.z += v.vz * DT;
    return;
  }
  const volait = v.vol > 0;
  for (const k of DUREES) v[k] = Math.max(0, v[k] - DT);
  if (volait && !v.vol) { v.sol = false; v.vy = 0; }

  let sx = Math.sin(v.cap), sz = Math.cos(v.cap);
  let av = v.vx * sx + v.vz * sz, lat = v.vx * sz - v.vz * sx;
  const roule = v.sol || v.vol > 0 || v.rebond > 0, cote0 = pente(p, v);
  if (v.bascule) {
    // Bloquée en pleine montée : plus d'adhérence, elle redescend en marche arrière.
    if (v.sol) { const q = voie(p, v).q, k = -Math.sign(cote0) * 16 * DT; v.vx += Math.sin(v.cap) * k; v.vz += Math.cos(v.cap) * k; void q; }
  } else if (v.toupie) {
    // Tête-à-queue : l'élan continue tout droit et meurt, l'axe final dépend du tour tiré au sort.
    v.cap += v.tour * DT;
    v.tour *= Math.exp(-0.9 * DT);
    const f = Math.exp(-2.1 * DT);
    v.vx *= f; v.vz *= f;
    v.derape = 1;
  } else if (roule) {
    const max = R.vitesse * m.vitesse * (v.turbo ? 1.5 : 1) * (enLAir(v) ? 1.28 : 1) * (v.mini ? 1.06 : 1) * (v.plat ? 0.4 : 1) * (v.colle ? 0.35 : 1);
    if (!actif) av *= 0.95;
    else if (c.frein) av = Math.max(-9, av - FREIN * DT);
    else if (!c.gaz && !v.turbo) av -= Math.sign(av) * Math.min(Math.abs(av), (4 + Math.abs(av) * 0.35) * DT); // roue libre
    else if (av < max) av = Math.min(max, av + R.acceleration * m.acceleration * (v.turbo ? 2.6 : 1) * (1.25 - Math.max(av, 0) / max) * DT);
    else av += (max - av) * (v.colle || v.plat ? 5 : 2) * DT;
    if (v.sol) av -= PENTE * cote0 * DT;
    if (actif) {
      const braquage = R.braquage * m.braquage * borne(av / 11, -1, 1) * (1 - 0.28 * borne(av / 54, 0, 1)) * (v.mini ? 1.15 : 1);
      v.cap += borne(c.dir, -1, 1) * braquage * DT;
      av *= 1 - Math.abs(c.dir) * 0.16 * DT;
    }
    // Adhérence : ce qui reste de vitesse latérale fait glisser la voiture en virage.
    lat *= Math.exp(-R.adherence * m.adherence * p.adherence * (v.sonne ? R.glisse : 1) * DT);
    sx = Math.sin(v.cap); sz = Math.cos(v.cap);
    v.vx = sx * av + sz * lat;
    v.vz = sz * av - sx * lat;
    v.derape = Math.abs(lat) > 5 && !enLAir(v) ? 1 : Math.max(0, v.derape - 4 * DT);
  }
  // Rotation donnée par un choc : les pneus la reprennent peu à peu.
  v.cap += v.w * DT;
  v.w *= Math.exp(-(v.sol ? R.reprise : 0.5) * DT);
  v.x += v.vx * DT;
  v.z += v.vz * DT;

  // Où est-on ? Sur la route, ou sur un raccourci ; on passe de l'un à l'autre en roulant.
  // L'écart de distance à une jonction est rendu petit à petit : la jauge ne saute pas.
  const rend = borne(v.res, -0.4, 0.4); v.res -= rend;
  if (v.r >= 0) {
    const c = p.raccourcis[v.r], j = proche(c.pts, v.x, v.z, v.j - 12, v.j + 12);
    v.j = j; v.i = (c.a + Math.round(c.avance[j] / p.pas)) % p.N; v.d = v.de + c.avance[j] - v.res;
    if (j >= c.N - 1 || (Math.abs(travers(c.pts[j], v.x, v.z)) > c.demi && (j < c.N * 0.4 || j > c.N * 0.6))) {
      const i = reperer(p, v.x, v.z, j > c.N / 2 ? c.b : c.a), l = travers(p.pts[i], v.x, v.z);
      if (j >= c.N - 1 || Math.abs(l) < p.large[l > 0 ? 1 : 0][i] + 0.4) { v.res = v.de + (i - c.a) * p.pas - v.d; v.i = i; v.r = -1; }
    }
  } else {
    const avant = v.i;
    v.i = reperer(p, v.x, v.z, v.i);
    let saut = v.i - avant;
    if (saut > p.N / 2) saut -= p.N;
    if (saut < -p.N / 2) saut += p.N;
    v.d += saut * p.pas + rend;
    const l = travers(p.pts[v.i], v.x, v.z);
    if (Math.abs(l) > p.demi - 0.6) p.raccourcis.forEach((c, k) => {
      if (v.r >= 0 || v.i < c.a - 4 || v.i > c.b + 4) return;
      const j = proche(c.pts, v.x, v.z, 0, c.N - 1);
      if (Math.abs(travers(c.pts[j], v.x, v.z)) < c.demi && Math.abs(c.pts[j].y - v.y) < 2.5 && Math.abs(l) > p.large[l > 0 ? 1 : 0][v.i] - 0.2) { v.de = v.d + v.res - (v.i - c.a) * p.pas; v.r = k; v.j = j; v.res = v.de + c.avance[j] - v.d; }
    });
  }
  const { c: coupe, q, pt } = voie(p, v), cote = travers(q, v.x, v.z), k = cote > 0 ? 1 : 0, s = k ? 1 : -1;
  const ex = -q.tz * s, ez = q.tx * s, bord = coupe ? coupe.demi : p.large[k][v.i];

  // Mur dans certains virages ; en vol, une limite lointaine évite de quitter le circuit.
  const lim = !coupe && p.mur[k][v.i] ? p.demi - 1 : v.vol ? p.demi + 9 : Infinity;
  if (Math.abs(cote) > lim) {
    const dep = Math.abs(cote) - lim, vn = v.vx * ex + v.vz * ez;
    v.x -= ex * dep; v.z -= ez * dep;
    if (vn > 0) {
      const f = 1 - Math.min(0.3, vn * 0.014);
      v.vx = (v.vx - ex * vn * 1.4) * f; v.vz = (v.vz - ez * vn * 1.4) * f;
      if (vn > 6) bruit = 'mur';
    }
  } else if (!v.vol && Math.abs(cote) > bord + 0.4 && v.y < q.y + 0.8) {
    // Rien ne signale le bord : passé la limite, c'est le vide.
    v.chute = CHUTE; v.sol = false; v.vy = Math.min(v.vy, 1);
    v.turbo = v.rebond = v.geant = v.mini = v.tazer = v.toupie = v.bascule = 0;
    return 'chute';
  }

  const suiv = pt(1), h = q.y + (suiv.y - q.y) * borne((v.x - q.x) * q.tx + (v.z - q.z) * q.tz, -1, 1);
  if (v.vol) { v.sol = false; v.y += (h + 3.6 + Math.sin(v.vol * 5) * 0.35 - v.y) * Math.min(1, 6 * DT); v.vy = 0; return bruit; }
  if (v.rebond && v.sol) { v.sol = false; v.vy = 15; v.y = h + 0.01; return 'boing'; }
  if (v.sol) {
    // Relief : la voiture décolle quand la piste descend plus vite qu'elle ne tombe.
    // En descente régulière elle colle à la route : il faut une vraie bosse pour décoller.
    const pente = (h - v.y) / DT;
    if (pente < v.vy - GRAVITE * DT - 5) { v.sol = false; v.vy -= GRAVITE * DT; v.y += v.vy * DT; }
    else { v.vy = borne(pente, -30, 14); v.y = h; }
  } else {
    v.vy -= GRAVITE * DT;
    v.y += v.vy * DT;
  }
  if (!v.sol && v.y <= h) { v.y = h; v.vy = borne(cote0 * av, -14, 14); v.sol = true; }
  return bruit;
}

/**
 * Contact de deux carrosseries (deux disques chacune, avant et arrière). L'impulsion s'applique au
 * point touché : de face elle repousse, dans l'aile elle fait pivoter, de côté elle déporte.
 * Rend la vitesse d'impact.
 */
export function heurter(a, b) {
  if (Math.abs(a.y - b.y) > 1.6) return 0;
  const ea = a.mini ? 0.5 : 1, eb = b.mini ? 0.5 : 1;
  let prof = 0, c;
  for (const sa of [1, -1]) for (const sb of [1, -1]) {
    const ax = a.x + Math.sin(a.cap) * DEMI_LONG * sa * ea, az = a.z + Math.cos(a.cap) * DEMI_LONG * sa * ea;
    const bx = b.x + Math.sin(b.cap) * DEMI_LONG * sb * eb, bz = b.z + Math.cos(b.cap) * DEMI_LONG * sb * eb;
    const d = Math.hypot(bx - ax, bz - az), r = RAYON * (ea + eb) - d;
    if (r <= 0) continue;
    // Plusieurs points se touchent (flanc contre flanc) : on prend leur moyenne, pondérée par l'enfoncement.
    const ux = d ? (bx - ax) / d : 1, uz = d ? (bz - az) / d : 0;
    c ??= { nx: 0, nz: 0, x: 0, z: 0, s: 0 };
    c.nx += ux * r; c.nz += uz * r; c.x += (ax + ux * RAYON * ea) * r; c.z += (az + uz * RAYON * ea) * r; c.s += r;
    prof = Math.max(prof, r);
  }
  if (!c) return 0;
  const ln = Math.hypot(c.nx, c.nz) || 1, nx = c.nx / ln, nz = c.nz / ln, ima = 1 / (fiche(a).masse * (a.mini ? MASSE_MINI : 1)), imb = 1 / (fiche(b).masse * (b.mini ? MASSE_MINI : 1));
  const iia = ima / INERTIE, iib = imb / INERTIE;
  // Séparer les carrosseries, au prorata des masses.
  const sep = prof / (ima + imb);
  a.x -= nx * sep * ima; a.z -= nz * sep * ima; b.x += nx * sep * imb; b.z += nz * sep * imb;
  const px = c.x / c.s, pz = c.z / c.s;
  const rax = px - a.x, raz = pz - a.z, rbx = px - b.x, rbz = pz - b.z;
  // Vitesse relative au point touché ; w positif fait tourner de +z vers +x.
  const vx = b.vx + b.w * rbz - (a.vx + a.w * raz), vz = b.vz - b.w * rbx - (a.vz - a.w * rax);
  const vn = vx * nx + vz * nz;
  if (vn >= 0) return 0;
  const bras = (x, z, ux, uz) => z * ux - x * uz;
  const appliquer = (ux, uz, j) => {
    a.vx -= ux * j * ima; a.vz -= uz * j * ima; b.vx += ux * j * imb; b.vz += uz * j * imb;
    a.w -= bras(rax, raz, ux, uz) * j * iia * R.pivot; b.w += bras(rbx, rbz, ux, uz) * j * iib * R.pivot;
  };
  const masse = (ux, uz) => ima + imb + bras(rax, raz, ux, uz) ** 2 * iia + bras(rbx, rbz, ux, uz) ** 2 * iib;
  const jn = (R.force * -(1 + R.rebond * Math.min(1, -vn / 6)) * vn) / masse(nx, nz);
  appliquer(nx, nz, jn);
  const tx = -nz, tz = nx, jt = borne((-(vx * tx + vz * tz)) / masse(tx, tz), -jn * FROTTEMENT, jn * FROTTEMENT);
  appliquer(tx, tz, jt);
  for (const v of [a, b]) { v.w = borne(v.w, -9, 9); v.sonne = Math.max(v.sonne, Math.min(0.55, -vn * 0.045)); }
  return -vn;
}

/** Choc entre les deux voitures, sauf si l'une est géante, en l'air ou détruite. Rend sa force. */
export function contact(a, b, piste) {
  if (hors(a) || hors(b) || a.geant || b.geant || enLAir(a) || enLAir(b)) return 0;
  const avant = [a, b].map((v) => ({ vx: v.vx, vz: v.vz, w: v.w })), force = heurter(a, b);
  if (!piste || force < 3) return force;
  // Blocage en côte : celle de devant est à l'arrêt ou freine, celle qui tape derrière part à la renverse.
  const p = construire(piste);
  for (const [x, y, k] of [[a, b, 1], [b, a, 0]]) {
    const sx = Math.sin(x.cap), sz = Math.cos(x.cap), dx = y.x - x.x, dz = y.z - x.z, l = Math.hypot(dx, dz) || 1;
    const lente = avant[k].vx * sx + avant[k].vz * sz, rapide = avant[1 - k].vx * sx + avant[1 - k].vz * sz;
    if (x.bascule || x.abri || pente(p, x) < 0.1 || (dx * sx + dz * sz) / l < 0.7 || lente > (y.frein ? 24 : 12) || rapide - lente < 4) continue;
    Object.assign(x, { bascule: 1, vx: -sx * (5 + force * 0.3), vz: -sz * (5 + force * 0.3), vy: 6, sol: false, turbo: 0, w: 0 });
    Object.assign(y, avant[k]);
    return 100;
  }
  return force;
}
/** Les deux voitures seules, chocs compris : la prédiction de l'invité. */
export function rouler(piste, v, cmd) {
  v.forEach((x, k) => avancer(piste, x, cmd[k]));
  contact(v[0], v[1], piste);
}

/** Perte de contrôle : `duree` et axe final au hasard. */
function perdre(e, v, duree) {
  if (v.toupie || hors(v) || v.abri) return false;
  e.ennui[e.v.indexOf(v)] = [duree < 1 ? 'roquette' : 'huile', e.t];
  Object.assign(v, { toupie: duree, turbo: 0, tour: (hasard(e) < 0.5 ? -1 : 1) * (9 + hasard(e) * 8) });
  return true;
}
function exploser(e, v) {
  if (hors(v) || v.abri) return;
  e.ennui[e.v.indexOf(v)] = ['explose', e.t];
  Object.assign(v, { mort: MORT, noir: MORT + 1, turbo: 0, toupie: 0, tazer: 0, geant: 0, mini: 0, rebond: 0, vol: 0, plat: 0, colle: 0 });
  e.sons.push('explose');
}
function utiliser(e, k) {
  const v = e.v[k], b = v.poche[0];
  if (!b || v.toupie || hors(v)) return;
  const [o] = b, fx = Math.sin(v.cap), fz = Math.cos(v.cap);
  if (--b[1] <= 0) v.poche.shift();
  if (BONUS[o].duree) v[o] = BONUS[o].duree;
  if (o === 'geant') v.mini = 0;
  if (o === 'mini') v.geant = 0;
  if (o === 'vol') v.rebond = 0;
  if (o === 'rebond') v.vol = 0;
  if (o === 'huile' || o === 'colle') e.flaques.push({ id: e.suivant++, o, x: v.x - fx * 3.6, z: v.z - fz * 3.6, y: voie(construire(e.piste), v).q.y, age: 0 });
  if (o === 'roquette') e.roquettes.push({ id: e.suivant++, x: v.x + fx * 3, z: v.z + fz * 3, y: v.y, i: v.i, cap: v.cap, de: k, age: 0 });
  e.sons.push(o);
}
/** Un seul bonus à la fois sur la piste, rarement, au hasard devant le meneur ; raté, il a disparu au tour suivant. */
function semer(e, p) {
  e.bonus = e.bonus.filter((b) => (b.age += DT) < 10);
  if (e.bonus.length) return;
  e.prochain -= DT;
  if (e.prochain > 0) return;
  e.prochain = 5 + hasard(e) * 7;
  const tete = e.v[0].d > e.v[1].d ? e.v[0] : e.v[1];
  const i = (tete.i + Math.round((45 + hasard(e) * 130) / p.pas)) % p.N;
  // Tombé sur la portion d'un raccourci, il est une fois sur deux posé dessus : de quoi tenter.
  const coupe = p.raccourcis.find((x) => i > x.a && i < x.b && hasard(e) < 0.5), q = coupe ? coupe.pts[Math.floor(coupe.N / 2)] : p.pts[i], c = coupe ? 0 : (hasard(e) * 2 - 1) * (p.demi - 1.6);
  e.bonus.push({ id: e.suivant++, o: OBJETS[Math.floor(hasard(e) * OBJETS.length) % OBJETS.length], x: q.x - q.tz * c, z: q.z + q.tx * c, y: q.y, i, c, age: 0 });
}

/** Un pas de partie. `cmd` : [{ dir, gaz, frein, tir, change }, …]. */
export function pas(e, cmd) {
  const p = construire(e.piste);
  e.sons = [];
  cmd.forEach((c, k) => { if (c.klaxon) e.sons.push(`klaxon${k}`); }); // à tout moment, même la manche finie
  e.t += DT;
  if (e.phase === 'depart' && e.t >= 3) { e.phase = 'course'; e.t = 0; e.sons.push('go'); }
  if (e.phase === 'manche' && e.t >= 2.2) {
    if (Math.max(...e.score) >= MANCHES) { e.phase = 'fin'; e.t = 0; e.sons.push('victoire'); }
    else { e.manche++; aligner(e, e.v[e.gagnant].i); e.gagnant = null; }
    return;
  }
  if (e.phase !== 'course') return; // avant le départ et dès la manche gagnée, plus rien ne bouge

  e.v.forEach((v, k) => {
    const noir = v.noir, tazer = v.tazer, bruit = avancer(e.piste, v, cmd[k]);
    if (bruit) e.sons.push(bruit);
    if (bruit === 'chute') e.ennui[k] = ['chute', e.t];
    if (v.chute && v.noir && !noir) e.sons.push('explose'); // elle explose en tombant
    if (tazer && !v.tazer && !hors(v)) exploser(e, v); // personne de touché à temps : c'est pour soi
    if (cmd[k].change && v.poche.length > 1) { v.poche.push(v.poche.shift()); e.sons.push('change'); }
    if (cmd[k].tir) utiliser(e, k);
  });

  const [a, b] = e.v, dist = Math.hypot(b.x - a.x, b.z - a.z), hauteur = Math.abs(a.y - b.y);
  if (!hors(a) && !hors(b)) {
    for (const [x, y] of [[a, b], [b, a]]) {
      // Le turbo crache du feu : la voiture juste derrière est noircie.
      const dx = y.x - x.x, dz = y.z - x.z, recul = -(dx * Math.sin(x.cap) + dz * Math.cos(x.cap));
      if (x.turbo && recul > 1 && recul < 9 && Math.abs(dx * Math.cos(x.cap) - dz * Math.sin(x.cap)) < 2 && hauteur < 2) y.noir = Math.max(y.noir, 2.5);
      // Tazer : au moindre contact, l'autre explose.
      if (x.tazer && dist < 3.3 && hauteur < 3.2 && !y.abri) { x.tazer = 0; exploser(e, y); }
      // Géante : elle passe dessus et aplatit.
      if (x.geant && !y.geant && !enLAir(y) && dist < 3.4 && hauteur < 3 && !y.plat && !y.abri) { y.plat = 2.2; e.ennui[e.v.indexOf(y)] = ['plat', e.t]; e.sons.push('plat'); }
    }
    const force = contact(a, b, e.piste);
    if (force === 100) { const k = a.bascule > b.bascule ? 0 : 1; e.ennui[k] = ['bascule', e.t]; e.sons.push('tole'); }
    else if (force > 3) e.sons.push(force > 11 ? 'tole' : 'mur');
  }
  semer(e, p);
  e.bonus = e.bonus.filter((n) => {
    // Un seul preneur : le plus proche si les deux arrivent ensemble.
    const loin = (v) => Math.hypot(v.x - n.x, v.z - n.z);
    for (const v of [...e.v].sort((x, y) => loin(x) - loin(y)))
      if (!hors(v) && v.poche.length < EN_POCHE && Math.hypot(v.x - n.x, v.z - n.z) < (v.geant ? 3.4 : 2.3) && Math.abs(v.y - n.y) < 4.5) {
        const deja = v.poche.find((x) => x[0] === n.o);
        if (deja) deja[1] += BONUS[n.o].charges; else v.poche.push([n.o, BONUS[n.o].charges]);
        e.sons.push('ramasse');
        return false;
      }
    return true;
  });
  e.flaques = e.flaques.filter((o) => {
    o.age += DT;
    for (const v of e.v) {
      if (!v.sol || v.geant || hors(v) || o.age < 0.3 || Math.hypot(v.x - o.x, v.z - o.z) > 2.2 || Math.abs(v.y - o.y) > 2) continue;
      if (o.o === 'colle') { if (!v.colle) e.sons.push('gluant'); v.colle = 1.1; continue; }
      if (perdre(e, v, 1 + hasard(e))) { e.sons.push('glisse'); return false; }
    }
    return o.age < 20;
  });
  e.roquettes = e.roquettes.filter((m) => {
    m.age += DT;
    m.i = reperer(p, m.x, m.z, m.i);
    m.x += Math.sin(m.cap) * 72 * DT; m.z += Math.cos(m.cap) * 72 * DT;
    const q = p.pts[m.i], cote = (m.x - q.x) * -q.tz + (m.z - q.z) * q.tx, k = cote > 0 ? 1 : 0, cible = e.v[1 - m.de];
    if (Math.abs(cote) < p.large[k][m.i]) m.y += (q.y - m.y) * 0.3;
    if (!hors(cible) && Math.hypot(cible.x - m.x, cible.z - m.z) < (cible.geant ? 3.4 : 2.1) && Math.abs(cible.y - m.y) < 2.4) {
      perdre(e, cible, 0.65);
      e.sons.push('impact');
      return false;
    }
    if (p.mur[k][m.i] && Math.abs(cote) > p.demi - 0.3) { e.sons.push('impact'); return false; }
    return m.age < 1.6;
  });

  const avance = a.d - b.d;
  if (Math.abs(avance) >= ECART) {
    e.gagnant = avance > 0 ? 0 : 1;
    e.score[e.gagnant]++;
    // Ce qui a coûté la manche, si ça date de moins de 4 s.
    const [quoi, quand] = e.ennui[1 - e.gagnant];
    e.cause = e.t - quand < 4 ? quoi : 'seme';
    e.phase = 'manche';
    e.t = 0;
    for (const v of e.v) v.vx = v.vz = v.vy = v.w = 0; // arrêt net
    e.sons.push('manche');
  }
}

/** Pilote automatique : vise un point devant, freine selon la courbure qui arrive, va chercher les bonus. */
export function robot(e, k, niveau = 0.9) {
  const p = construire(e.piste), v = e.v[k], autre = e.v[1 - k], vit = Math.hypot(v.vx, v.vz);
  // Un raccourci sur trois est tenté ; sinon on reste sur la route.
  const ici = voie(p, v), prevu = v.r < 0 && p.raccourcis.find((x, m) => v.i > x.a - 45 && v.i < x.a + 14 && (Math.floor(e.v[k].d / p.longueur) + m + k + e.manche) % 3 === 0);
  const pt = (n) => { const m = Math.round(n / p.pas); if (!prevu) return ici.pt(m); const u = v.i + m - prevu.a; return u < 0 ? p.pts[(v.i + m) % p.N] : prevu.pts[Math.min(prevu.N - 1, u)]; };
  const n = 6 + vit * 0.3, q = pt(n), visee = e.bonus?.find((b) => { const m = ((b.i - v.i + p.N) % p.N) * p.pas; return m > 2 && m < 34; });
  const c = visee && !ici.c && !prevu && v.poche.length < EN_POCHE ? borne(visee.c, -p.demi + 2.4, p.demi - 2.4) : ici.c || prevu ? 0 : Math.sin(e.t * 0.5 + k * 2) * p.demi * 0.22;
  const vise = Math.atan2(q.x - q.tz * c - v.x, q.z + q.tx * c - v.z);
  const ec = Math.atan2(Math.sin(vise - v.cap), Math.cos(vise - v.cap));
  let tient = 99;
  for (let m = 4; m < 34; m += 5) {
    const a = pt(m), b = pt(m + 8), virage = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz)) / 8;
    tient = Math.min(tient, Math.sqrt((26 * p.adherence ** 0.6) / Math.max(virage, 1e-3)) + m * 0.5);
  }
  const ecart = v.d - autre.d, pres = Math.hypot(v.x - autre.x, v.z - autre.z), droit = tient > 40;
  const angle = Math.atan2(autre.x - v.x, autre.z - v.z) - v.cap, vers = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  const o = v.poche[0]?.[0];
  const bon = { turbo: droit, huile: ecart > 3, colle: ecart > 3, roquette: ecart < -4 && vers < 0.1, tazer: pres < 9, geant: ecart < 0 && pres < 14, mini: droit, rebond: droit, vol: droit }[o];
  return { dir: borne(ec * 3, -1, 1), gaz: true, frein: vit > tient * niveau || (Math.abs(ec) > 1 && vit > 9) || (vit > R.vitesse * niveau * (v.turbo || enLAir(v) ? 1.6 : 1)), tir: !!bon && Math.sin(e.t * 5 + k) > 0.9, change: !bon && v.poche.length > 1 && Math.sin(e.t * 2 + k) > 0.995 };
}
