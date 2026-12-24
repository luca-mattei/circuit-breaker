import { construire, PISTES } from './pistes.js';
import { creerRendu } from './rendu.js';
import { nouveauCode, rejoindre } from './reseau.js';
import { avancer, BONUS, CHAMPS, creerPartie, DEFAUT, DT, ECART, MANCHES, pas, R, robot } from './sim.js';
import * as son from './son.js';

const $ = (id) => document.getElementById(id);
const RETARD = 0.1; // l'adversaire est affiché avec 100 ms de retard pour lisser le réseau
const SILENCE = 2500; // ms sans nouvelle avant la pause
const rendu = creerRendu($('toile'));

let mode = 'menu'; // menu | solo | hote | invite
let piste = PISTES[0].id, partie = null, moi = 0, code = '', lien = null, vuA = 0, accumule = 0, dernier = 0, tic = 0;
let phaseVue = '', bipVu = 0;

/* ---------- Commandes ---------- */
const appuis = new Set();
let tirs = 0, changes = 0, changesVus = 0;
const CLAVIER = { ArrowLeft: 'gauche', a: 'gauche', q: 'gauche', ArrowRight: 'droite', d: 'droite', ArrowDown: 'frein', s: 'frein', ' ': 'tir', Enter: 'tir', ArrowUp: 'gaz', w: 'gaz', z: 'gaz', Shift: 'change', e: 'change' };
const appuyer = (t) => { if (!appuis.has(t)) { if (t === 'tir') tirs++; if (t === 'change') changes++; } appuis.add(t); };
addEventListener('keydown', (e) => {
  const t = CLAVIER[e.key] ?? CLAVIER[e.key.toLowerCase()];
  if (!t || mode === 'menu' || !partie || partie.phase === 'fin') return;
  e.preventDefault();
  appuyer(t);
});
addEventListener('keyup', (e) => appuis.delete(CLAVIER[e.key] ?? CLAVIER[e.key.toLowerCase()]));
addEventListener('blur', () => { appuis.clear(); lacherVolant(); });
for (const b of $('touches').querySelectorAll('button')) {
  const t = b.dataset.t, lacher = () => { appuis.delete(t); b.classList.remove('appui'); };
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); appuyer(t); b.classList.add('appui'); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, lacher);
  // Le pouce posé sur « gaz » peut glisser sur le bonus ou le frein sans lâcher.
  if (t === 'gaz') {
    let sur = null;
    const quitter = () => { if (sur) { appuis.delete(sur.dataset.t); sur.classList.remove('appui'); sur = null; } };
    b.addEventListener('pointermove', (e) => {
      if (!appuis.has('gaz')) return;
      const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('#touches button'), n = c && c !== b ? c : null;
      if (n === sur) return;
      quitter();
      if (n) { sur = n; appuyer(n.dataset.t); n.classList.add('appui'); }
    });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, quitter);
  }
}
// Volant : le curseur suit le doigt, même s'il sort de la barre ; lâché, il revient au milieu.
let volant = 0, doigt = null;
function tourner(x) {
  const b = $('volant').getBoundingClientRect(), pouce = $('pouce').offsetWidth / 2, course = b.width / 2 - pouce;
  const d = Math.max(-1, Math.min(1, (x - b.left - b.width / 2) / course)), f = Math.max(0, Math.abs(d) - 0.04) / 0.96;
  volant = -Math.sign(d) * f ** 1.25; // doux près du centre, franc au bout
  $('pouce').style.transform = `translateX(${d * course}px)`;
  $('volant').setAttribute('aria-valuenow', Math.round(d * 100));
}
function lacherVolant() { doigt = null; volant = 0; $('pouce').style.transform = ''; $('volant').setAttribute('aria-valuenow', 0); }
$('volant').addEventListener('pointerdown', (e) => { e.preventDefault(); doigt = e.pointerId; try { $('volant').setPointerCapture(doigt); } catch {} tourner(e.clientX); });
$('volant').addEventListener('pointermove', (e) => { if (e.pointerId === doigt) tourner(e.clientX); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('volant').addEventListener(n, (e) => { if (e.pointerId === doigt) lacherVolant(); });
// Le cap augmente vers la gauche de l'écran : gauche = +1.
const commande = () => (window.jeu?.pilote ? { ...robot(partie, moi, 1), tir: false, change: false } : { dir: (appuis.has('gauche') ? 1 : 0) - (appuis.has('droite') ? 1 : 0) || Math.round(volant * 100) / 100 || 0, gaz: appuis.has('gaz'), frein: appuis.has('frein') });

/* ---------- Écrans ---------- */
function montrer(ecran) {
  for (const id of ['menu', 'salon', 'fin']) $(id).hidden = id !== ecran;
  const jeu = !ecran;
  $('hud').hidden = $('touches').hidden = $('quitter').hidden = !jeu;
  $('reglages').hidden = !jeu || mode === 'invite'; $('panneau').hidden = true;
  if (!jeu) { annoncer(''); lacherVolant(); }
  son.mettreMusique(jeu);
}
function annoncer(texte, petit = false) {
  if ($('annonce').textContent !== texte) $('annonce').textContent = texte;
  $('annonce').classList.toggle('petit', petit);
}
function choixPistes(boite) {
  boite.replaceChildren(...PISTES.map((p) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = p.nom; b.setAttribute('aria-pressed', p.id === piste);
    b.onclick = () => { piste = p.id; for (const x of [$('pistes'), $('finPistes').querySelector('div')]) choixPistes(x); if (mode === 'menu') vitrine(); };
    return b;
  }));
}
function lancer(p) {
  partie = p; accumule = 0; phaseVue = ''; appuis.clear(); tirsVus = tirs; changesVus = changes;
  rendu.charger(p.piste);
  montrer(null);
  $('s0').classList.toggle('moi', moi === 0); $('s1').classList.toggle('moi', moi === 1);
}
// Derrière le menu, deux pilotes automatiques courent.
let demo;
function vitrine() { demo = creerPartie(piste); demo.phase = 'course'; rendu.charger(piste); }
function menu(message) {
  if (lien) { lien.envoyer({ k: 'adieu', id: mode === 'hote' ? 'hote' : monId }); setTimeout((l) => l.fermer(), 200, lien); }
  lien = null; mode = 'menu'; partie = null; invite = null;
  son.regimes([{ vx: 0, vz: 0 }, { vx: 0, vz: 0 }], 0, false);
  history.replaceState(null, '', location.pathname);
  vitrine(); montrer('menu');
  if (message) annoncer(message, true);
}

/* ---------- Hôte : fait tourner la partie ---------- */
let invite = null, cmdInvite = { dir: 0, frein: false }, tirsInvite = 0, changesInvite = 0, tirsVus = 0, ticInvite = 0, ticRecu = 0, sonsAEnvoyer = [], lot = 0;
function heberger() {
  mode = 'hote'; moi = 0; code = nouveauCode(); invite = null;
  $('salonTitre').textContent = "Donne ce code à l'autre joueur";
  $('salonCode').textContent = code; $('partager').hidden = false; $('salonEtat').textContent = "En attente de l'autre joueur…";
  montrer('salon');
  lien = rejoindre(code, (m) => {
    if (m.k === 'salut') {
      if (invite && invite !== m.id) return lien.envoyer({ k: 'plein', pour: m.id });
      vuA = performance.now();
      if (!invite) { invite = m.id; lancerHote(); }
      // Un invité qui recharge sa page repart avec ses propres compteurs.
      ticInvite = m.t; ticRecu = tic; tirsInvite = m.n; changesInvite = m.g;
      lien.envoyer({ k: 'bienvenue', pour: m.id, r: R });
    }
    if (!invite || m.id !== invite) return;
    if (m.k === 'adieu') return menu("L'autre joueur est parti.");
    if (m.k === 'c') {
      vuA = performance.now();
      if (m.t <= ticInvite) return;
      cmdInvite = { dir: Number(m.d) || 0, gaz: !!m.a, frein: !!m.f };
      ticInvite = m.t; ticRecu = tic;
      if (m.n > tirsInvite) { cmdInvite.tir = true; tirsInvite = m.n; }
      if (m.g > changesInvite) { cmdInvite.change = true; changesInvite = m.g; }
    }
  });
}
function lancerHote() { cmdInvite = { dir: 0, frein: false }; lancer(creerPartie(piste)); }
const ar = (n) => Math.round(n * 1000) / 1000;
function instantane() {
  const e = partie;
  return {
    k: 'e', p: e.piste, ph: e.phase, t: ar(e.t), s: e.score, g: e.gagnant, m: e.manche, a: ticInvite + (tic - ticRecu),
    v: e.v.map((v) => CHAMPS.map((c) => (typeof v[c] === 'number' ? ar(v[c]) : v[c] === undefined ? 0 : v[c]))),
    b: e.bonus.map((o) => [o.id, o.o, ar(o.x), ar(o.z), ar(o.y)]), f: e.flaques.map((o) => [o.id, o.o, ar(o.x), ar(o.z), ar(o.y)]), ro: e.roquettes.map((o) => [o.id, ar(o.x), ar(o.z), ar(o.y), ar(o.cap)]),
    so: sonsAEnvoyer, l: ++lot,
  };
}

/* ---------- Invité : prédit sa voiture, lisse l'adversaire ---------- */
let images = [], historique = new Map(), decalage = { x: 0, y: 0, z: 0, cap: 0 }, lotVu = 0, monId, accueilli = false, refus = 0;
const ouvrirV = (t) => Object.fromEntries(CHAMPS.map((c, i) => [c, t[i]]));
function entrer(c) {
  mode = 'invite'; moi = 1; code = c; accueilli = false; images = []; lotVu = 0;
  try { monId = sessionStorage.getItem('largue-id') || crypto.randomUUID(); sessionStorage.setItem('largue-id', monId); } catch { monId = String(Math.random()); }
  $('salonTitre').textContent = 'Connexion à la partie'; $('salonCode').textContent = c; $('partager').hidden = true; $('salonEtat').textContent = 'On cherche la partie, ça peut prendre quelques secondes…';
  montrer('salon');
  history.replaceState(null, '', `?room=${c}`);
  refus = performance.now() + 20000;
  lien = rejoindre(c, (m) => {
    if (m.k === 'plein' && m.pour === monId) return menu('Cette partie est déjà complète.');
    if (m.k === 'bienvenue' && m.pour === monId) { accueilli = true; vuA = performance.now(); regler(m.r, false); }
    if (m.k === 'adieu' && m.id === 'hote' && accueilli) return menu("L'autre joueur est parti.");
    if (m.k === 'reglages' && m.id === 'hote') regler(m.r, false);
    if (m.k === 'e' && accueilli) recevoirEtat(m);
  });
}
function recevoirEtat(m) {
  vuA = performance.now();
  if (m.l <= lotVu && m.l > 5) return;
  lotVu = m.l;
  if (!construireOk(m.p)) return;
  const v = m.v.map(ouvrirV);
  const neuve = !partie || partie.piste !== m.p || (partie.phase === 'fin' && m.ph !== 'fin');
  if (neuve) { lancer({ piste: m.p, v: v.map((x) => ({ ...x })), bonus: [], flaques: [], roquettes: [], score: [0, 0] }); images = []; }
  const nouvelleManche = partie.manche !== m.m;
  images.push({ a: vuA / 1000, v: v[0], ro: m.ro });
  if (nouvelleManche) images = images.slice(-1);
  while (images.length > 30) images.shift();
  Object.assign(partie, { phase: m.ph, t: m.t, score: m.s, gagnant: m.g, manche: m.m, bonus: m.b.map(([id, o, x, z, y]) => ({ id, o, x, z, y })), flaques: m.f.map(([id, o, x, z, y]) => ({ id, o, x, z, y })) });
  for (const s of m.so) effet(s);
  // Réconciliation : on repart de l'état de l'hôte et on rejoue nos commandes plus récentes.
  const avant = partie.v[1], aff = { x: avant.x + decalage.x, y: avant.y + decalage.y, z: avant.z + decalage.z, cap: avant.cap + decalage.cap };
  const r = v[1];
  if (m.ph === 'course') for (let t = Math.max(m.a + 1, tic - 45); t <= tic; t++) avancer(m.p, r, historique.get(t) ?? { dir: 0 }, true);
  partie.v[1] = r;
  const d = { x: aff.x - r.x, y: aff.y - r.y, z: aff.z - r.z, cap: Math.atan2(Math.sin(aff.cap - r.cap), Math.cos(aff.cap - r.cap)) };
  decalage = neuve || nouvelleManche || Math.hypot(d.x, d.z) > 9 ? { x: 0, y: 0, z: 0, cap: 0 } : d;
}
const construireOk = (id) => PISTES.some((p) => p.id === id) && construire(id);
function adversaire(maintenant) {
  const t = maintenant - RETARD;
  let i = images.length - 1;
  while (i > 0 && images[i].a > t) i--;
  const A = images[i], B = images[i + 1];
  if (!A) return;
  const k = B ? Math.min(1, Math.max(0, (t - A.a) / (B.a - A.a || 1))) : 0, C = B ?? A;
  const v = { ...C.v };
  for (const c of ['x', 'z', 'y']) v[c] = A.v[c] + (C.v[c] - A.v[c]) * k;
  v.cap = A.v.cap + Math.atan2(Math.sin(C.v.cap - A.v.cap), Math.cos(C.v.cap - A.v.cap)) * k;
  partie.v[0] = v;
  partie.roquettes = A.ro.map(([id, x, z, y, cap]) => {
    const f = C.ro.find((o) => o[0] === id) ?? [id, x, z, y, cap];
    return { id, x: x + (f[1] - x) * k, z: z + (f[2] - z) * k, y, cap: f[4] };
  });
}

/* ---------- Boucle ---------- */
function effet(s) {
  son.jouer(s);
  if (s === 'impact') rendu.secouer(0.6);
  if (s === 'mur') rendu.secouer(0.3);
  if (s === 'tole') rendu.secouer(0.9);
}
function boucle(ms) {
  requestAnimationFrame(boucle);
  const dt = Math.min(0.25, (ms - dernier) / 1000 || 0);
  dernier = ms;
  accumule += dt;
  const silence = (mode === 'hote' || mode === 'invite') && partie && performance.now() - vuA > SILENCE;
  while (accumule >= DT) {
    accumule -= DT;
    if (mode === 'menu') { pas(demo, [robot(demo, 0, 0.95), robot(demo, 1, 0.95)]); if (demo.phase === 'fin') vitrine(); continue; }
    if (mode === 'invite') pasInvite(silence);
    if (partie && !silence && mode !== 'invite') pasLocal();
  }
  if (mode === 'menu') { rendu.dessiner(demo, dt); return; }
  if (!partie) { rendu.dessiner(demo, dt); return; }
  let e = partie;
  if (mode === 'invite') {
    adversaire(performance.now() / 1000);
    const f = Math.exp(-dt * 9);
    for (const c in decalage) decalage[c] *= f;
    const v = partie.v[1];
    e = { ...partie, v: [partie.v[0], { ...v, x: v.x + decalage.x, y: v.y + decalage.y, z: v.z + decalage.z, cap: v.cap + decalage.cap }] };
  }
  rendu.dessiner(e, dt);
  son.regimes(e.v, moi, !silence && e.phase !== 'fin');
  tableau(silence);
}
function pasLocal() {
  tic++;
  const c = { ...commande(), tir: tirs > tirsVus, change: changes > changesVus };
  tirsVus = tirs; changesVus = changes;
  const autre = mode === 'solo' ? robot(partie, 1, 0.94) : cmdInvite;
  pas(partie, [c, autre]);
  partie.v[0].dir = c.dir; partie.v[1].dir = autre.dir;
  if (mode === 'hote') {
    cmdInvite.tir = cmdInvite.change = false;
    sonsAEnvoyer.push(...partie.sons);
    if (tic % 3 === 0) { lien.envoyer(instantane()); sonsAEnvoyer = []; }
  }
  partie.sons.forEach(effet);
}
function pasInvite(silence) {
  tic++;
  if (!accueilli || silence) {
    // Sans réponse après trois saluts, on change de connexion jusqu'à trouver l'hôte.
    if (tic % 90 === 89) lien.changer();
    if (tic % 15 === 0) lien.envoyer({ k: 'salut', id: monId, t: tic, n: tirs, g: changes });
    if (!accueilli && performance.now() > refus) menu(`Aucune partie avec le code ${code}.`);
    if (!partie) return;
  }
  if (!partie || silence) return;
  const c = commande();
  historique.set(tic, c); historique.delete(tic - 120);
  if (partie.phase === 'course') avancer(partie.piste, partie.v[1], c, true);
  partie.v[1].dir = c.dir;
  if (tic % 3 === 0) lien.envoyer({ k: 'c', id: monId, t: tic, d: c.dir, a: c.gaz ? 1 : 0, f: c.frein ? 1 : 0, n: tirs, g: changes });
}
let pocheVue = '', images96;
function image(o) { const i = new Image(44, 44); i.src = images96[o]; i.alt = BONUS[o].nom; return i; }
function tableau(silence) {
  const e = partie, av = e.v[0].d - e.v[1].d;
  $('s0').firstChild.textContent = e.score[0]; $('s1').firstChild.textContent = e.score[1];
  $('curseur').style.left = `${50 - Math.max(-1, Math.min(1, av / ECART)) * 46}%`;
  $('metres').textContent = `${Math.min(Math.round(Math.abs(av)), ECART)} / ${ECART} m`;
  const poche = e.v[moi].poche, cle = JSON.stringify(poche);
  if (cle !== pocheVue) {
    pocheVue = cle;
    const [o, n] = poche[0] ?? [];
    $('bonus').replaceChildren(...(o ? [image(o), `${BONUS[o].nom}${n > 1 ? ` ×${n}` : ''}`] : ['–']));
    $('bonus').parentElement.classList.toggle('plein', !!o);
    $('change').hidden = poche.length < 2;
    $('change').replaceChildren(...poche.slice(1).map(([x]) => image(x)));
  }
  if (silence) annoncer("Connexion perdue, on attend l'autre joueur…", true);
  else if (e.phase === 'depart') {
    const n = Math.max(1, 3 - Math.floor(e.t));
    annoncer(String(n));
    if (phaseVue !== 'depart' || bipVu !== n) { son.jouer('bip'); bipVu = n; }
    if (phaseVue !== 'depart') rendu.recentrer();
  } else if (e.phase === 'course') annoncer(e.t < 0.8 ? 'Partez !' : '');
  else if (e.phase === 'manche') annoncer(e.gagnant === moi ? 'Semé !' : 'Largué !');
  else if (e.phase === 'fin' && phaseVue !== 'fin') {
    $('finTitre').textContent = e.score[moi] >= MANCHES ? 'Gagné' : 'Perdu';
    $('finScore').textContent = `${e.score[moi]} manche${e.score[moi] > 1 ? 's' : ''} à ${e.score[1 - moi]}`;
    $('revanche').hidden = $('finPistes').hidden = mode === 'invite'; $('finAttente').hidden = mode !== 'invite';
    montrer('fin');
  }
  if (e.phase === 'fin') annoncer(silence ? "Connexion perdue, on attend l'autre joueur…" : '', true);
  phaseVue = e.phase;
}

/* ---------- Réglages de conduite ---------- */
const CURSEURS = {
  force: ['Force des chocs', 0.3, 3], rebond: ['Rebond', 0, 1.2], pivot: ['Tête-à-queue au contact', 0, 3], glisse: ['Accroche après un choc', 0, 1],
  adherence: ['Accroche en virage', 1.5, 10], braquage: ['Direction', 1.5, 5], vitesse: ['Vitesse', 22, 55], acceleration: ['Reprise', 10, 60],
};
function regler(v, garder = true) {
  for (const [c, [, min, max]] of Object.entries(CURSEURS)) if (Number.isFinite(v?.[c])) R[c] = Math.min(max, Math.max(min, v[c]));
  for (const i of $('curseurs').querySelectorAll('input')) { i.value = R[i.name]; i.previousElementSibling.lastChild.textContent = R[i.name].toFixed(2); }
  if (garder) try { localStorage.setItem('largue-reglages', JSON.stringify(R)); } catch {}
  if (garder && mode === 'hote' && invite) lien.envoyer({ k: 'reglages', id: 'hote', r: R });
}
for (const [c, [nom, min, max]] of Object.entries(CURSEURS)) {
  const l = document.createElement('label'), t = document.createElement('span'), i = document.createElement('input');
  t.append(`${nom} `, document.createElement('b')); Object.assign(i, { type: 'range', name: c, min, max, step: (max - min) / 100 });
  i.oninput = () => regler({ [c]: Number(i.value) });
  l.append(t, i); $('curseurs').append(l);
}
$('reglages').onclick = () => { $('panneau').hidden = !$('panneau').hidden; $('reglages').blur(); };
$('origine').onclick = () => regler(DEFAUT);
$('copier').onclick = async () => {
  const t = Object.keys(CURSEURS).map((c) => `${c} ${R[c].toFixed(2)}`).join(', ');
  try { await navigator.clipboard.writeText(t); $('copier').textContent = 'Copié'; } catch { $('copier').textContent = t; }
};
let gardes; try { gardes = JSON.parse(localStorage.getItem('largue-reglages')); } catch {}
regler(gardes, false);

/* ---------- Boutons ---------- */
addEventListener('pointerdown', () => son.demarrer(), { capture: true });
addEventListener('keydown', () => son.demarrer(), { capture: true });
document.addEventListener('contextmenu', (e) => e.preventDefault());
const etatSon = (oui) => { $('son').textContent = oui ? 'son' : 'muet'; $('son').setAttribute('aria-pressed', oui); };
etatSon(son.estActif());
$('son').onclick = () => { etatSon(son.basculer()); $('son').blur(); };
$('creer').onclick = heberger;
$('solo').onclick = () => { mode = 'solo'; moi = 0; lancer(creerPartie(piste)); };
$('rejoindre').onsubmit = (e) => {
  e.preventDefault();
  const c = $('code').value.trim().toUpperCase();
  if (/^[A-Z]{4}$/.test(c)) { $('code').blur(); entrer(c); } else annoncer('Le code fait quatre lettres.', true);
};
$('partager').onclick = async () => {
  const url = `${location.origin}${location.pathname}?room=${code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Largué', text: `Rejoins ma course, code ${code}`, url });
    else { await navigator.clipboard.writeText(url); $('partager').textContent = 'Lien copié'; setTimeout(() => { $('partager').textContent = 'Envoyer le lien'; }, 1800); }
  } catch (err) { if (err.name !== 'AbortError') $('salonEtat').textContent = url; }
};
$('annuler').onclick = $('quitter').onclick = $('finMenu').onclick = () => menu();
$('revanche').onclick = () => { if (mode === 'solo') lancer(creerPartie(piste)); else lancerHote(); };
// Pas d'adieu à la fermeture de la page : un rechargement doit pouvoir reprendre la partie.

const params = new URLSearchParams(location.search);
images96 = rendu.vignettes();
if (params.has('test')) { window.jeu = { pilote: false, mesure: () => rendu.mesure(), get partie() { return partie; }, get mode() { return mode; }, couper: () => lien.couper() }; rendu.leger(); }
choixPistes($('pistes')); choixPistes($('finPistes').querySelector('div'));
// ?photo=docks&pas=600 : une seule image, après ce nombre de pas joués par deux pilotes automatiques.
if (params.has('photo')) {
  mode = 'solo'; lancer(creerPartie(params.get('photo'), 5)); $('touches').hidden = $('coin').hidden = params.has('nu');
  const n = Number(params.get('pas') ?? 500);
  // &avec=turbo,huile : bonus en poche puis déclenchés avant la photo ; &sol=1 : tous les bonus posés devant.
  const avec = params.get('avec')?.split(',') ?? [], quand = Number(params.get('quand') ?? 30);
  for (let i = 0; i < n; i++) {
    const c = [0, 1].map((k) => ({ ...robot(partie, k, 0.95), tir: false, change: false }));
    if (i === n - quand) avec.forEach((o, k) => { if (o) { partie.v[k].poche = [[o, BONUS[o].charges], ['roquette', 5]]; c[k].tir = true; } });
    if (params.has('sol') && i === n - 18) { const q = partie.v[0]; partie.bonus = Object.keys(BONUS).map((o, j) => ({ id: 900 + j, o, x: q.x + Math.sin(q.cap) * (17 + 5 * Math.floor(j / 3)) + Math.cos(q.cap) * ((j % 3) - 1) * 4.2, z: q.z + Math.cos(q.cap) * (17 + 5 * Math.floor(j / 3)) - Math.sin(q.cap) * ((j % 3) - 1) * 4.2, y: q.y, i: q.i, c: 0, age: 0 })); }
    pas(partie, c); if (i > n - 26) rendu.dessiner(partie, DT, i < n - 1); }
  tableau(false); if (partie.phase === 'course') annoncer('');
  document.title = `ok ${JSON.stringify(rendu.mesure())}`;
} else {
  vitrine();
  const invitation = params.get('room')?.toUpperCase();
  if (/^[A-Z]{4}$/.test(invitation ?? '')) entrer(invitation); else montrer('menu');
  requestAnimationFrame(boucle);
}
