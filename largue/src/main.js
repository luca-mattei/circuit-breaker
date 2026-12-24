import { construire, PISTES } from './pistes.js';
import { Prediction } from './prediction.js';
import { creerRendu } from './rendu.js';
import { nouveauCode, rejoindre } from './reseau.js';
import { BONUS, CHAMPS, creerPartie, DEFAUT, DT, ECART, MANCHES, pas, R, robot, VOITURES } from './sim.js';
import * as son from './son.js';

const $ = (id) => document.getElementById(id);
const SILENCE = 2500; // ms sans nouvelle avant la pause
const rendu = creerRendu($('toile'));

let mode = 'menu'; // menu | solo | hote | invite
let piste = PISTES[0].id, partie = null, moi = 0, code = '', lien = null, vuA = 0, accumule = 0, dernier = 0, tic = 0;
let phaseVue = '', bipVu = 0;

/* ---------- Commandes ---------- */
const appuis = new Set();
let tirs = 0, changes = 0, changesVus = 0, klaxons = 0, klaxonsVus = 0;
const CLAVIER = { ArrowLeft: 'gauche', a: 'gauche', q: 'gauche', ArrowRight: 'droite', d: 'droite', ArrowDown: 'frein', s: 'frein', ' ': 'tir', Enter: 'tir', ArrowUp: 'gaz', w: 'gaz', z: 'gaz', Shift: 'change', e: 'change', h: 'klaxon' };
const appuyer = (t) => { if (!appuis.has(t)) { if (t === 'tir') tirs++; if (t === 'change') changes++; if (t === 'klaxon') klaxons++; } appuis.add(t); };
addEventListener('keydown', (e) => {
  const t = CLAVIER[e.key] ?? CLAVIER[e.key.toLowerCase()];
  if (!t || mode === 'menu' || !partie || partie.phase === 'fin') return;
  e.preventDefault();
  appuyer(t);
});
addEventListener('keyup', (e) => appuis.delete(CLAVIER[e.key] ?? CLAVIER[e.key.toLowerCase()]));
addEventListener('blur', () => { appuis.clear(); lacherVolant(); });
for (const b of [...$('touches').querySelectorAll('button'), $('klaxon')]) {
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
  $('hud').hidden = $('touches').hidden = $('quitter').hidden = $('klaxon').hidden = !jeu;
  $('reglages').hidden = !jeu || mode === 'invite'; $('panneau').hidden = true;
  if (!jeu) { annoncer(''); lacherVolant(); }
  son.mettreMusique(jeu);
}
const CAUSES = {
  chute: ['Tu es tombé dans le vide', "L'autre est tombé dans le vide"], explose: ['Tu as explosé', "L'autre a explosé"], huile: ["Tu as glissé sur l'huile", "L'autre a glissé sur l'huile"],
  bascule: ['Bloqué en pleine montée', "Tu l'as bloqué en montée"],
  roquette: ['Touché par une roquette', 'Ta roquette a fait mouche'], plat: ['Tu as été aplati', "Tu l'as aplati"], seme: ['Trop lent', "L'autre n'a pas suivi"],
};
let annonceVue = '';
function annoncer(texte, petit = false, detail = '') {
  if (annonceVue !== texte + detail) {
    annonceVue = texte + detail;
    const d = document.createElement('small'); d.textContent = detail;
    $('annonce').replaceChildren(texte, ...(detail ? [d] : []));
  }
  $('annonce').classList.toggle('petit', petit);
}
const garder = (c, v) => { try { localStorage.setItem(c, v); } catch {} };
const relire = (c) => { try { return localStorage.getItem(c); } catch { return null; } };
let modele = Math.max(0, VOITURES.findIndex((v) => v.id === relire('largue-voiture'))), modeleAutre = 0, surprise = false;
const TRAITS = [['vitesse', 'Vitesse', 0.93, 1.085], ['acceleration', 'Reprise', 0.88, 1.3], ['adherence', 'Accroche', 0.65, 1.4], ['masse', 'Poids', 0.6, 1.55]];
function carte(image, nom, choisi, clic) {
  const b = document.createElement('button'), i = new Image(), n = document.createElement('span');
  b.type = 'button'; b.setAttribute('aria-pressed', choisi); i.src = image; i.alt = ''; n.textContent = nom; b.append(i, n); b.onclick = clic;
  return b;
}
/** Remplit tous les choix de voiture et de piste (menu, invitation, revanche). */
function choix() {
  for (const r of document.querySelectorAll('.voitures')) {
    const x = r.scrollLeft;
    r.replaceChildren(...VOITURES.map((v, i) => carte(images96.voitures[i], v.nom, i === modele, () => {
      modele = i; garder('largue-voiture', v.id); choix();
      if (mode === 'invite' && accueilli) lien.envoyer({ k: 'voiture', id: monId, mo: modele });
    })));
    r.scrollLeft = x;
  }
  for (const f of document.querySelectorAll('.fiche')) f.replaceChildren(...TRAITS.map(([c, nom, min, max]) => {
    const l = document.createElement('div'), j = document.createElement('i');
    j.style.setProperty('--v', (VOITURES[modele][c] - min) / (max - min)); l.append(nom, j); l.setAttribute('aria-label', `${nom} ${Math.round(((VOITURES[modele][c] - min) / (max - min)) * 10)} sur 10`);
    return l;
  }));
  for (const r of document.querySelectorAll('.pistes')) {
    const x = r.scrollLeft;
    r.replaceChildren(...PISTES.map((p) => carte(`../pistes/${p.id}.webp`, p.nom, !surprise && p.id === piste, () => { surprise = false; piste = p.id; choix(); if (mode === 'menu') vitrine(); })),
      carte('../pistes/surprise.svg', 'Surprise', surprise, () => { surprise = true; choix(); }));
    r.scrollLeft = x;
  }
}
/** Piste de la prochaine partie ; « Surprise » en tire une autre que la précédente. */
function pisteVoulue() {
  if (surprise) { const l = PISTES.filter((p) => p.id !== piste); piste = l[Math.floor(Math.random() * l.length)].id; }
  return piste;
}
function lancer(p) {
  partie = p; accumule = 0; phaseVue = ''; appuis.clear(); tirsVus = tirs; changesVus = changes; klaxonsVus = klaxons;
  rendu.charger(p.piste, p.v.map((v) => v.modele));
  montrer(null);
  $('s0').classList.toggle('moi', moi === 0); $('s1').classList.toggle('moi', moi === 1);
}
// Derrière le menu, deux pilotes automatiques courent.
let demo;
function vitrine() { demo = creerPartie(piste, undefined, [modele, (modele + 3) % VOITURES.length]); demo.phase = 'course'; rendu.charger(piste, demo.v.map((v) => v.modele)); }
function menu(message) {
  if (lien) { lien.envoyer({ k: 'adieu', id: mode === 'hote' ? 'hote' : monId }); setTimeout((l) => l.fermer(), 200, lien); }
  lien = null; mode = 'menu'; partie = null; invite = null;
  son.regimes([{ vx: 0, vz: 0 }, { vx: 0, vz: 0 }], 0, false);
  history.replaceState(null, '', location.pathname);
  vitrine(); montrer('menu');
  if (message) annoncer(message, true);
}

/* ---------- Hôte : fait tourner la partie ---------- */
let invite = null, cmdInvite = { dir: 0, frein: false }, tirsInvite = 0, changesInvite = 0, klaxonsInvite = 0, tirsVus = 0, ticInvite = 0, ticRecu = 0, sonsAEnvoyer = [], lot = 0;
function heberger() {
  $('salonChoix').hidden = true;
  mode = 'hote'; moi = 0; code = nouveauCode(); invite = null;
  $('salonTitre').textContent = "Donne ce code à l'autre joueur";
  $('salonCode').textContent = code; $('partager').hidden = false; $('salonEtat').textContent = "En attente de l'autre joueur…";
  montrer('salon');
  lien = rejoindre(code, (m) => {
    if (m.k === 'salut') {
      if (invite && invite !== m.id) return lien.envoyer({ k: 'plein', pour: m.id });
      vuA = performance.now();
      modeleAutre = VOITURES[m.mo] ? m.mo : 0;
      if (!invite) { invite = m.id; lancerHote(); }
      // Un invité qui recharge sa page repart avec ses propres compteurs.
      ticInvite = m.t; ticRecu = tic; tirsInvite = m.n; changesInvite = m.g; klaxonsInvite = m.kl;
      lien.envoyer({ k: 'bienvenue', pour: m.id, r: R });
    }
    if (!invite || m.id !== invite) return;
    if (m.k === 'adieu') return menu("L'autre joueur est parti.");
    if (m.k === 'voiture' && VOITURES[m.mo]) modeleAutre = m.mo;
    if (m.k === 'c') {
      vuA = performance.now();
      if (m.t <= ticInvite) return;
      cmdInvite = { dir: Number(m.d) || 0, gaz: !!m.a, frein: !!m.f };
      ticInvite = m.t; ticRecu = tic;
      if (m.n > tirsInvite) { cmdInvite.tir = true; tirsInvite = m.n; }
      if (m.kl > klaxonsInvite) { cmdInvite.klaxon = true; klaxonsInvite = m.kl; }
      if (m.g > changesInvite) { cmdInvite.change = true; changesInvite = m.g; }
    }
  });
}
function lancerHote() { cmdInvite = { dir: 0, frein: false }; lancer(creerPartie(pisteVoulue(), undefined, [modele, modeleAutre])); }
const ar = (n) => Math.round(n * 1000) / 1000;
function instantane() {
  const e = partie;
  return {
    k: 'e', p: e.piste, ph: e.phase, t: ar(e.t), s: e.score, g: e.gagnant, ca: e.cause, m: e.manche, a: ticInvite + (tic - ticRecu),
    v: e.v.map((v) => CHAMPS.map((c) => (typeof v[c] === 'number' ? ar(v[c]) : v[c] === undefined ? 0 : v[c]))),
    b: e.bonus.map((o) => [o.id, o.o, ar(o.x), ar(o.z), ar(o.y)]), f: e.flaques.map((o) => [o.id, o.o, ar(o.x), ar(o.z), ar(o.y)]), ro: e.roquettes.map((o) => [o.id, ar(o.x), ar(o.z), ar(o.y), ar(o.cap)]),
    so: sonsAEnvoyer, l: ++lot,
  };
}

/* ---------- Invité : prédit les deux voitures entre deux états de l'hôte ---------- */
let prediction = new Prediction(), lotVu = 0, monId, accueilli = false, refus = 0;
const ouvrirV = (t) => Object.fromEntries(CHAMPS.map((c, i) => [c, t[i]]));
const dejaVu = (c) => { try { return sessionStorage.getItem('largue-room') === c; } catch { return false; } };
function entrer(c) {
  try { sessionStorage.setItem('largue-room', c); } catch {}
  $('salonChoix').hidden = true;
  mode = 'invite'; moi = 1; code = c; accueilli = false; prediction = new Prediction(); lotVu = 0;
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
  if (neuve) lancer({ piste: m.p, v, bonus: [], flaques: [], roquettes: [], score: [0, 0] });
  const saut = neuve || partie.manche !== m.m, course = m.ph === 'course', avance = course ? Math.min(45, Math.max(0, tic - m.a)) * DT * 72 : 0;
  Object.assign(partie, {
    phase: m.ph, t: m.t, score: m.s, gagnant: m.g, cause: m.ca, manche: m.m,
    bonus: m.b.map(([id, o, x, z, y]) => ({ id, o, x, z, y })), flaques: m.f.map(([id, o, x, z, y]) => ({ id, o, x, z, y })),
    roquettes: m.ro.map(([id, x, z, y, cap]) => ({ id, x: x + Math.sin(cap) * avance, z: z + Math.cos(cap) * avance, y, cap })),
  });
  for (const x of m.so) effet(x);
  prediction.recevoir(m.p, v, course, m.a, tic, saut);
  partie.v = prediction.v;
}
const construireOk = (id) => PISTES.some((p) => p.id === id) && construire(id);

/* ---------- Boucle ---------- */
function effet(s) {
  if (s.startsWith('klaxon')) { const k = Number(s[6]); son.klaxon(partie.v[k]?.modele ?? 0); rendu.klaxon(k); return; }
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
  if (mode === 'invite') { prediction.amortir(dt); e = { ...partie, v: prediction.vue() }; }
  rendu.dessiner(e, dt);
  son.regimes(e.v, moi, !silence && e.phase !== 'fin');
  tableau(silence);
}
function pasLocal() {
  tic++;
  const c = { ...commande(), tir: tirs > tirsVus, change: changes > changesVus, klaxon: klaxons > klaxonsVus };
  tirsVus = tirs; changesVus = changes; klaxonsVus = klaxons;
  const autre = mode === 'solo' ? robot(partie, 1, 0.94) : cmdInvite;
  pas(partie, [c, autre]);
  [c, autre].forEach((x, k) => Object.assign(partie.v[k], { dir: x.dir, gaz: x.gaz ? 1 : 0, frein: x.frein ? 1 : 0 }));
  if (mode === 'hote') {
    cmdInvite.tir = cmdInvite.change = cmdInvite.klaxon = false;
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
    if (tic % 15 === 0) lien.envoyer({ k: 'salut', id: monId, t: tic, n: tirs, g: changes, kl: klaxons, mo: modele });
    if (!accueilli && performance.now() > refus) menu(`Aucune partie avec le code ${code}.`);
    if (!partie) return;
  }
  if (!partie || silence) return;
  const c = commande();
  const course = partie.phase === 'course';
  prediction.avancer(tic, c, course);
  if (course) for (const q of partie.roquettes) { q.x += Math.sin(q.cap) * 72 * DT; q.z += Math.cos(q.cap) * 72 * DT; }
  partie.v[1].dir = c.dir;
  if (tic % 3 === 0) lien.envoyer({ k: 'c', id: monId, t: tic, d: c.dir, a: c.gaz ? 1 : 0, f: c.frein ? 1 : 0, n: tirs, g: changes, kl: klaxons });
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
  else if (e.phase === 'manche') annoncer(e.gagnant === moi ? 'Semé !' : 'Largué !', false, (e.gagnant === moi ? CAUSES[e.cause]?.[1] : CAUSES[e.cause]?.[0]) ?? '');
  else if (e.phase === 'fin' && phaseVue !== 'fin') {
    $('finTitre').textContent = e.score[moi] >= MANCHES ? 'Gagné' : 'Perdu';
    $('finScore').textContent = `${e.score[moi]} manche${e.score[moi] > 1 ? 's' : ''} à ${e.score[1 - moi]}`;
    $('revanche').hidden = $('finPistes').hidden = mode === 'invite'; choix(); $('finAttente').hidden = mode !== 'invite';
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
function lancerSolo() { lancer(creerPartie(pisteVoulue(), undefined, [modele, (modele + 1 + Math.floor(Math.random() * (VOITURES.length - 1))) % VOITURES.length])); }
$('creer').onclick = heberger;
$('solo').onclick = () => { mode = 'solo'; moi = 0; lancerSolo(); };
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
$('revanche').onclick = () => { if (mode === 'solo') lancerSolo(); else lancerHote(); };
// Pas d'adieu à la fermeture de la page : un rechargement doit pouvoir reprendre la partie.

const params = new URLSearchParams(location.search);
images96 = rendu.vignettes();
if (params.has('test')) { window.jeu = { pilote: false, mesure: () => rendu.mesure(), get partie() { return partie; }, get vue() { return mode === 'invite' ? prediction.vue() : partie.v; }, get mode() { return mode; }, couper: () => lien.couper() }; rendu.leger(); }
choix();
// ?photo=docks&pas=600 : une seule image, après ce nombre de pas joués par deux pilotes automatiques.
if (params.has('photo')) {
  mode = 'solo'; lancer(creerPartie(params.get('photo'), Number(params.get('graine') ?? 5), (params.get('voitures') ?? '0,0').split(',').map(Number))); $('touches').hidden = $('coin').hidden = params.has('nu'); if (params.has('nu')) $('hud').hidden = $('klaxon').hidden = true;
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
  if (PISTES.some((p) => p.id === params.get('piste'))) { piste = params.get('piste'); choix(); }
  vitrine();
  const invitation = params.get('room')?.toUpperCase();
  // Lien reçu : on choisit sa voiture puis on rejoint ; un rechargement reprend la partie directement.
  if (!/^[A-Z]{4}$/.test(invitation ?? '')) montrer('menu');
  else if (params.has('test') || dejaVu(invitation)) entrer(invitation);
  else {
    montrer('salon'); $('salonTitre').textContent = 'On t’invite à jouer'; $('salonCode').textContent = invitation; $('partager').hidden = true; $('salonEtat').textContent = '';
    $('salonChoix').hidden = false; $('accepter').onclick = () => entrer(invitation);
  }
  requestAnimationFrame(boucle);
}
