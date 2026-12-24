// Sons et musique synthétisés sur place : aucun fichier.
let ctx, sortie, moteurs, bruit, actif = true, prochain = 0, pasM = 0, minuteur;
const lire = () => { try { return localStorage.getItem('arcade-son') !== 'non'; } catch { return true; } };

export function demarrer() {
  if (ctx) { ctx.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  ctx = new C();
  actif = lire();
  sortie = ctx.createGain(); sortie.gain.value = actif ? 0.5 : 0;
  const comp = ctx.createDynamicsCompressor(); sortie.connect(comp).connect(ctx.destination);
  const tampon = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = tampon.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  bruit = tampon;
  moteurs = [0, 1].map((k) => {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g).connect(sortie); o.start(); o2.start();
    const crisse = ctx.createBufferSource(), fc = ctx.createBiquadFilter(), gc = ctx.createGain();
    crisse.buffer = bruit; crisse.loop = true; fc.type = 'bandpass'; fc.frequency.value = 1700 + k * 300; fc.Q.value = 5; gc.gain.value = 0;
    crisse.connect(fc).connect(gc).connect(sortie); crisse.start();
    return { o, o2, f, g, gc };
  });
  prochain = ctx.currentTime + 0.1;
  minuteur = setInterval(musique, 60);
}
export function basculer() {
  actif = !actif;
  if (sortie) sortie.gain.setTargetAtTime(actif ? 0.5 : 0, ctx.currentTime, 0.02);
  try { localStorage.setItem('arcade-son', actif ? 'oui' : 'non'); } catch {}
  return actif;
}
export const estActif = lire;

export function regimes(v, moi, roule) {
  if (!ctx) return;
  v.forEach((a, k) => {
    const m = moteurs[k], vit = Math.hypot(a.vx, a.vz), t = ctx.currentTime;
    const rapport = (vit % 13) / 13, hz = 52 + rapport * 62 + vit * 1.5 + (a.mini ? 90 : 0) + k * 5;
    m.o.frequency.setTargetAtTime(hz, t, 0.03); m.o2.frequency.setTargetAtTime(hz / 2, t, 0.03);
    m.f.frequency.setTargetAtTime(300 + vit * 24 + (a.turbo ? 900 : 0), t, 0.05);
    m.g.gain.setTargetAtTime(roule ? (k === moi ? 0.12 : 0.05) : 0, t, 0.06);
    m.gc.gain.setTargetAtTime(roule && a.sol && !a.chute && (a.derape > 0.3 || a.toupie) ? 0.16 : 0, t, 0.04);
  });
}
function note(type, f0, f1, duree, vol, quand = ctx.currentTime) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, quand); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), quand + duree);
  g.gain.setValueAtTime(vol, quand); g.gain.exponentialRampToValueAtTime(0.001, quand + duree);
  o.connect(g).connect(sortie); o.start(quand); o.stop(quand + duree);
}
function souffle(hz, duree, vol, quand = ctx.currentTime, type = 'lowpass') {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = bruit; f.type = type; f.frequency.value = hz;
  g.gain.setValueAtTime(vol, quand); g.gain.exponentialRampToValueAtTime(0.001, quand + duree);
  s.connect(f).connect(g).connect(sortie); s.start(quand, Math.random() * 0.5); s.stop(quand + duree);
}
const EFFETS = {
  bip: () => note('square', 440, 440, 0.12, 0.25),
  go: () => note('square', 880, 880, 0.45, 0.28),
  mur: () => { souffle(700, 0.16, 0.5); note('triangle', 130, 50, 0.14, 0.5); },
  tole: () => { souffle(1100, 0.28, 0.8); note('square', 190, 45, 0.2, 0.35); note('triangle', 620, 300, 0.09, 0.25); },
  choc: () => { souffle(1500, 0.55, 0.8); note('sawtooth', 240, 40, 0.5, 0.4); },
  caisse: () => [660, 880, 1320].forEach((f, i) => note('square', f, f, 0.08, 0.16, ctx.currentTime + i * 0.055)),
  turbo: () => { souffle(2400, 0.8, 0.5, undefined, 'highpass'); note('sawtooth', 140, 900, 0.6, 0.22); },
  chute: () => { note('sine', 900, 110, 0.8, 0.4); souffle(900, 0.7, 0.25); },
  huile: () => note('sine', 520, 90, 0.35, 0.5),
  missile: () => { souffle(1800, 0.6, 0.45); note('sawtooth', 900, 220, 0.5, 0.2); },
  mini: () => note('square', 1400, 180, 0.5, 0.2),
  manche: () => [523, 659, 784, 1047].forEach((f, i) => note('square', f, f, 0.16, 0.2, ctx.currentTime + i * 0.1)),
  victoire: () => [523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => note('square', f, f, 0.22, 0.22, ctx.currentTime + i * 0.13)),
};
export function jouer(nom) { if (ctx && actif) EFFETS[nom]?.(); }

// Boucle originale : basse syncopée, arpège, batterie bruitée.
const BASSE = [45, 0, 45, 57, 0, 45, 0, 48, 41, 0, 41, 53, 0, 43, 0, 47];
const ARP = [[69, 72, 76], [69, 72, 77], [67, 71, 74], [69, 72, 76]];
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
let ambiance = false;
export const mettreMusique = (oui) => { ambiance = oui; if (ctx) prochain = Math.max(prochain, ctx.currentTime + 0.05); };
function musique() {
  if (!ctx || !ambiance || !actif || ctx.state !== 'running') { if (ctx) prochain = ctx.currentTime + 0.05; return; }
  while (prochain < ctx.currentTime + 0.15) {
    const s = pasM % 16, mesure = Math.floor(pasM / 16) % 4;
    if (BASSE[s]) note('sawtooth', hz(BASSE[s] - 12), hz(BASSE[s] - 12), 0.13, 0.13, prochain);
    if (s % 2 === 0 && mesure > 0) note('square', hz(ARP[mesure][(s / 2) % 3]), hz(ARP[mesure][(s / 2) % 3]), 0.09, 0.035, prochain);
    if (s % 8 === 0) note('sine', 140, 40, 0.14, 0.4, prochain);
    if (s % 8 === 4) souffle(2200, 0.12, 0.18, prochain, 'highpass');
    if (s % 2 === 0) souffle(7000, 0.03, 0.07, prochain, 'highpass');
    prochain += 60 / 148 / 4; pasM++;
  }
}
