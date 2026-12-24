// Moteur de course, sans affichage : le même code tourne chez l'hôte, en prédiction chez l'invité
// et dans les tests. Pas fixe de 1/60 s.
import { construire } from './pistes.js';

export const DT = 1 / 60;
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
export const MANCHES = 5; // premier à cinq manches
const ECART_DEPART = 46; // distance (m) à mettre pour gagner la manche
const ECART_MIN = 20;
const DELAI_SERRAGE = 25; // au-delà, l'écart demandé diminue : une manche finit toujours
const FREIN = 46, GRAVITE = 42;
const CHUTE = 0.85; // s avant de revenir
export const OBJETS = ['turbo', 'huile', 'missile', 'mini'];
const borne = (v, a, b) => Math.max(a, Math.min(b, v));

export function creerVoiture() {
  return { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, cap: 0, i: 0, d: 0, sol: true, turbo: 0, toupie: 0, mini: 0, objet: null, derape: 0, chute: 0, abri: 0, vire: 0, w: 0, sonne: 0 };
}

export function creerPartie(pisteId, graine = Math.floor(Math.random() * 1e9)) {
  const e = {
    piste: pisteId, graine, phase: 'depart', t: 0, manche: 0, score: [0, 0], gagnant: null, ecart: ECART_DEPART,
    v: [creerVoiture(), creerVoiture()], caisses: construire(pisteId).caisses.map(() => 0), huiles: [], missiles: [], sons: [], suivant: 1,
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
    Object.assign(v, creerVoiture(), { x: q.x - q.tz * c, z: q.z + q.tx * c, y: q.y, cap: Math.atan2(q.tx, q.tz), i, d: i * p.pas });
  });
  e.huiles = [];
  e.missiles = [];
  e.phase = 'depart';
  e.t = 0;
  e.ecart = ECART_DEPART;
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

/** Avance une voiture d'un pas. `c` : { dir: -1..1, frein: bool }. */
export function avancer(pisteId, v, c, actif = true) {
  const p = construire(pisteId);
  // Tombée dans le vide : elle disparaît, puis revient au milieu de la piste, déjà lancée.
  if (v.chute) {
    v.chute -= DT;
    if (v.chute > 0) {
      v.vy -= GRAVITE * DT;
      v.x += v.vx * DT; v.z += v.vz * DT; v.y += v.vy * DT; v.vire += 3.4 * DT;
      return;
    }
    const q = p.pts[v.i];
    Object.assign(v, { x: q.x, z: q.z, y: q.y, vx: q.tx * 20, vz: q.tz * 20, vy: 0, cap: Math.atan2(q.tx, q.tz), sol: true, chute: 0, abri: 1.3, vire: 0, turbo: 0, toupie: 0, derape: 0, w: 0, sonne: 0 });
  }
  for (const k of ['turbo', 'toupie', 'mini', 'abri', 'sonne']) v[k] = Math.max(0, v[k] - DT);
  let sx = Math.sin(v.cap), sz = Math.cos(v.cap);
  let av = v.vx * sx + v.vz * sz, lat = v.vx * sz - v.vz * sx;
  if (v.sol) {
    const max = R.vitesse * (v.turbo ? 1.5 : 1) * (v.mini ? 0.72 : 1);
    if (!actif) av *= 0.95;
    else if (v.toupie) av *= 0.975;
    else if (c.frein) av = Math.max(-9, av - FREIN * DT);
    else if (av < max) av = Math.min(max, av + R.acceleration * (v.turbo ? 2.6 : 1) * (1.25 - av / max) * DT);
    else av += (max - av) * 2 * DT;
    if (!v.toupie && actif) {
      const braquage = R.braquage * borne(av / 11, -1, 1) * (1 - 0.28 * borne(av / 54, 0, 1));
      v.cap += borne(c.dir, -1, 1) * braquage * DT;
      av *= 1 - Math.abs(c.dir) * 0.16 * DT;
    }
    // Adhérence : ce qui reste de vitesse latérale fait glisser la voiture en virage.
    lat *= Math.exp(-(v.toupie ? 1.2 : R.adherence * p.adherence * (v.sonne ? R.glisse : 1)) * DT);
  }
  sx = Math.sin(v.cap); sz = Math.cos(v.cap);
  // On garde le vecteur vitesse, puis on le ramène vers le nouveau cap : c'est la dérive.
  const nx = Math.sin(v.cap), nz = Math.cos(v.cap);
  if (v.sol) {
    v.vx = nx * av + nz * lat;
    v.vz = nz * av - nx * lat;
    const dl = Math.abs(lat);
    v.derape = dl > 5 ? 1 : Math.max(0, v.derape - 4 * DT);
  }
  if (v.toupie) v.cap += 13 * DT;
  // Rotation donnée par un choc : les pneus la reprennent peu à peu.
  v.cap += v.w * DT;
  v.w *= Math.exp(-(v.sol ? R.reprise : 0.5) * DT);
  v.x += v.vx * DT;
  v.z += v.vz * DT;

  const avant = v.i;
  v.i = reperer(p, v.x, v.z, v.i);
  let saut = v.i - avant;
  if (saut > p.N / 2) saut -= p.N;
  if (saut < -p.N / 2) saut += p.N;
  const q = p.pts[v.i];
  v.d += saut * p.pas;

  // Aucun muret : passé le bord, c'est le vide.
  const cote = (v.x - q.x) * -q.tz + (v.z - q.z) * q.tx;
  if (Math.abs(cote) > p.demi + 0.5 && v.y < q.y + 1.2) {
    v.chute = CHUTE; v.sol = false; v.vy = Math.min(v.vy, 1); v.objet = null; v.turbo = 0;
    return;
  }
  // Relief : la voiture décolle quand la piste descend plus vite qu'elle ne tombe.
  const suiv = p.pts[(v.i + 1) % p.N];
  const h = q.y + (suiv.y - q.y) * borne(((v.x - q.x) * q.tx + (v.z - q.z) * q.tz) / p.pas, -1, 1);
  if (v.sol) {
    const pente = (h - v.y) / DT;
    if (pente < v.vy - GRAVITE * DT - 1.5) { v.sol = false; v.vy -= GRAVITE * DT; v.y += v.vy * DT; }
    else { v.vy = borne(pente, -30, 14); v.y = h; }
  } else {
    v.vy -= GRAVITE * DT;
    v.y += v.vy * DT;
  }
  if (!v.sol && v.y <= h) { v.y = h; v.vy = 0; v.sol = true; }
}

/**
 * Contact de deux carrosseries (deux disques chacune, avant et arrière). L'impulsion s'applique au
 * point touché : de face elle repousse, dans l'aile elle fait pivoter, de côté elle déporte.
 * Rend la vitesse d'impact.
 */
export function heurter(a, b) {
  if (a.chute || b.chute || Math.abs(a.y - b.y) > 1.6) return 0;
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
  const ln = Math.hypot(c.nx, c.nz) || 1, nx = c.nx / ln, nz = c.nz / ln, ima = 1 / (a.mini ? MASSE_MINI : 1), imb = 1 / (b.mini ? MASSE_MINI : 1);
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

function toucher(e, k, duree) {
  const v = e.v[k];
  if (v.toupie || v.chute || v.abri) return;
  v.toupie = duree; v.turbo = 0;
  e.sons.push('choc');
}

function utiliser(e, k) {
  const v = e.v[k], o = v.objet;
  if (!o || v.toupie || v.chute) return;
  v.objet = null;
  const fx = Math.sin(v.cap), fz = Math.cos(v.cap);
  if (o === 'turbo') v.turbo = 1.6;
  if (o === 'huile') e.huiles.push({ id: e.suivant++, x: v.x - fx * 3.4, z: v.z - fz * 3.4, y: v.y, i: v.i, age: 0 });
  if (o === 'missile') e.missiles.push({ id: e.suivant++, x: v.x + fx * 3, z: v.z + fz * 3, y: v.y, i: v.i, cap: v.cap, de: k, age: 0 });
  if (o === 'mini') e.v[1 - k].mini = 4;
  e.sons.push(o);
}

/** Un pas de partie. `cmd` : [{ dir, frein, tir }, …]. */
export function pas(e, cmd) {
  const p = construire(e.piste);
  e.sons = [];
  e.t += DT;
  if (e.phase === 'depart' && e.t >= 3) { e.phase = 'course'; e.t = 0; e.sons.push('go'); }
  if (e.phase === 'manche' && e.t >= 2.2) {
    if (Math.max(...e.score) >= MANCHES) { e.phase = 'fin'; e.t = 0; e.sons.push('victoire'); }
    else { e.manche++; aligner(e, e.v[e.gagnant].i); e.gagnant = null; }
    return;
  }
  if (e.phase === 'depart' || e.phase === 'fin') return;

  const course = e.phase === 'course';
  e.v.forEach((v, k) => {
    const chute = v.chute;
    avancer(e.piste, v, cmd[k], course);
    if (v.chute > chute) e.sons.push('chute');
    if (course && cmd[k].tir) utiliser(e, k);
  });

  const force = heurter(e.v[0], e.v[1]);
  if (force > 3) e.sons.push(force > 11 ? 'tole' : 'mur');
  const [a, b] = e.v;
  if (!course) return;

  e.caisses.forEach((r, n) => {
    if (r > 0) { e.caisses[n] = Math.max(0, r - DT); return; }
    const c = p.caisses[n];
    for (const [k, v] of e.v.entries())
      if (!v.objet && !v.chute && Math.hypot(v.x - c.x, v.z - c.z) < 2.3 && Math.abs(v.y - c.y) < 2.5) {
        // Celui qui est derrière tire un peu plus souvent de quoi revenir.
        const derriere = e.v[1 - k].d - v.d > 10, h = hasard(e);
        v.objet = derriere ? (h < 0.4 ? 'turbo' : h < 0.75 ? 'missile' : 'mini') : OBJETS[Math.floor(h * 3.999)];
        e.caisses[n] = 5;
        e.sons.push('caisse');
        break;
      }
  });
  e.huiles = e.huiles.filter((o) => {
    o.age += DT;
    for (const [k, v] of e.v.entries())
      if (v.sol && o.age > 0.25 && Math.hypot(v.x - o.x, v.z - o.z) < 2.1 && Math.abs(v.y - o.y) < 2) { toucher(e, k, 0.9); return false; }
    return o.age < 25;
  });
  e.missiles = e.missiles.filter((m) => {
    m.age += DT;
    m.i = reperer(p, m.x, m.z, m.i);
    const cible = e.v[1 - m.de], pres = Math.hypot(cible.x - m.x, cible.z - m.z);
    const loin = p.pts[(m.i + 7) % p.N], but = pres < 14 ? cible : loin;
    const vise = Math.atan2(but.x - m.x, but.z - m.z);
    m.cap += borne(Math.atan2(Math.sin(vise - m.cap), Math.cos(vise - m.cap)), -6 * DT, 6 * DT);
    m.x += Math.sin(m.cap) * 60 * DT; m.z += Math.cos(m.cap) * 60 * DT;
    m.y = p.pts[m.i].y;
    if (pres < 2.4) { toucher(e, 1 - m.de, 1.1); return false; }
    return m.age < 4;
  });

  e.ecart = Math.max(ECART_MIN, ECART_DEPART - Math.max(0, e.t - DELAI_SERRAGE) * 0.8);
  const avance = a.d - b.d;
  if (Math.abs(avance) >= e.ecart) {
    e.gagnant = avance > 0 ? 0 : 1;
    e.score[e.gagnant]++;
    e.phase = 'manche';
    e.t = 0;
    e.sons.push('manche');
  }
}

/** Pilote automatique : vise un point devant, freine selon la courbure qui arrive. */
export function robot(e, k, niveau = 0.9) {
  const p = construire(e.piste), v = e.v[k], vit = Math.hypot(v.vx, v.vz);
  const pt = (n) => p.pts[(v.i + Math.round(n / p.pas)) % p.N];
  const q = pt(6 + vit * 0.3), c = Math.sin(e.t * 0.5 + k * 2) * p.demi * 0.22;
  const vise = Math.atan2(q.x - q.tz * c - v.x, q.z + q.tx * c - v.z);
  const ec = Math.atan2(Math.sin(vise - v.cap), Math.cos(vise - v.cap));
  let tient = 99;
  for (let n = 4; n < 34; n += 5) {
    const a = pt(n), b = pt(n + 8), virage = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz)) / 8;
    tient = Math.min(tient, Math.sqrt((26 * p.adherence ** 0.6) / Math.max(virage, 1e-3)) + n * 0.5);
  }
  const devant = v.d > e.v[1 - k].d, droit = tient > 40;
  const tir = v.objet && (v.objet === 'huile' ? devant : v.objet === 'missile' ? !devant : v.objet === 'turbo' ? droit : true) && Math.sin(e.t * 3 + k) > 0.6;
  return { dir: borne(ec * 3, -1, 1), frein: vit > tient * niveau || (vit > R.vitesse * niveau && !v.turbo), tir: !!tir };
}
