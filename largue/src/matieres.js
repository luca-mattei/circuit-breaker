// Textures peintes sur canvas et outils de géométrie : aucun fichier image.
import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export function alea(graine) {
  let g = graine;
  return () => ((g = (g * 16807) % 2147483647) - 1) / 2147483646;
}
// Bruit de valeur lissé, avec octaves.
const grille = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function bruit(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g);
  return (grille(i, j) * (1 - u) + grille(i + 1, j) * u) * (1 - w) + (grille(i, j + 1) * (1 - u) + grille(i + 1, j + 1) * u) * w;
}
export const relief = (x, y) => bruit(x, y) * 0.55 + bruit(x * 2.1, y * 2.1) * 0.28 + bruit(x * 4.3, y * 4.3) * 0.17;

export function toile(l, h, peindre, { couleur = true, repete = true } = {}) {
  const c = document.createElement('canvas'); c.width = l; c.height = h;
  peindre(c.getContext('2d'), l, h);
  const t = new T.CanvasTexture(c);
  if (couleur) t.colorSpace = T.SRGBColorSpace;
  if (repete) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const css = (n) => `#${n.toString(16).padStart(6, '0')}`;

/** Chaussée : grain, fissures et traces, sans aucun marquage. u = largeur, v = 16 m. */
export function chaussee({ base, grain, tache, glace }) {
  const r = alea(11);
  return toile(512, 512, (c, l, h) => {
    c.fillStyle = css(base); c.fillRect(0, 0, l, h);
    for (let i = 0; i < 26000; i++) { c.fillStyle = r() < 0.5 ? css(grain) : '#000'; c.globalAlpha = r() * 0.16; c.fillRect(r() * l, r() * h, 1 + r() * 2, 1 + r() * 2); }
    // Deux bandes de roulement plus sombres.
    for (const x of [0.3, 0.7]) { const g = c.createLinearGradient((x - 0.13) * l, 0, (x + 0.13) * l, 0); g.addColorStop(0, 'transparent'); g.addColorStop(0.5, glace ? '#fff' : '#000'); g.addColorStop(1, 'transparent'); c.globalAlpha = glace ? 0.3 : 0.24; c.fillStyle = g; c.fillRect((x - 0.13) * l, 0, 0.26 * l, h); }
    c.globalAlpha = glace ? 0.55 : 0.3; c.strokeStyle = glace ? '#fff' : '#0b0a0d'; c.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) { let x = r() * l, y = r() * h; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 7; k++) c.lineTo((x += (r() - 0.5) * 60), (y += (r() - 0.5) * 60)); c.stroke(); }
    // Taches de la couleur du décor : le chemin se fond dedans, rien ne marque le bord.
    for (let i = 0; i < 46; i++) { const x = r() < 0.5 ? r() * 0.2 : 0.8 + r() * 0.2, e = 16 + r() * 46, g = c.createRadialGradient(x * l, r() * h, 0, x * l, r() * h, e); g.addColorStop(0, css(tache)); g.addColorStop(1, 'transparent'); c.globalAlpha = 0.5; c.fillStyle = g; c.fillRect(0, 0, l, h); }
  });
}
export const grain = (f = 1) => toile(256, 256, (c, l, h) => {
  const d = c.createImageData(l, h), r = alea(5);
  for (let i = 0; i < l * h; i++) { const v = 105 + bruit((i % l) / (9 * f), Math.floor(i / l) / (9 * f)) * 80 + r() * 60; d.data.set([v, v, v, 255], i * 4); }
  c.putImageData(d, 0, 0);
}, { couleur: false });
export const vagues = () => toile(256, 256, (c, l, h) => {
  const d = c.createImageData(l, h), p = (2 * Math.PI) / l;
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    const v = 128 + 34 * Math.sin((x * 3 + y * 2) * p + 2 * Math.sin(y * 3 * p)) + 30 * Math.sin((x * -2 + y * 5) * p + 1.6 * Math.sin(x * 4 * p)) + 22 * Math.sin((x * 7 - y * 6) * p);
    d.data.set([v, v, v, 255], (y * l + x) * 4);
  }
  c.putImageData(d, 0, 0);
}, { couleur: false });
export const halo = () => toile(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }, { repete: false });
/** Flamme en gros pixels. */
export const pixels = () => { const t = toile(8, 8, (c) => { const r = alea(8); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (Math.hypot(x - 3.5, y - 3.5) < 2.4 + r() * 1.6) { const v = 170 + Math.floor(r() * 86); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, y, 1, 1); } }, { repete: false }); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; return t; };
export const tole = () => toile(256, 128, (c, l, h) => {
  c.fillStyle = '#e4e4e4'; c.fillRect(0, 0, l, h);
  for (let x = 0; x < l; x += 16) { c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(x, 6, 6, h - 12); c.fillStyle = 'rgba(255,255,255,.65)'; c.fillRect(x + 7, 6, 3, h - 12); }
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, l, 5); c.fillRect(0, h - 5, l, 5);
  const r = alea(3); for (let i = 0; i < 50; i++) { c.fillStyle = `rgba(80,40,20,${r() * 0.25})`; c.fillRect(r() * l, r() * h, 2 + r() * 4, 6 + r() * 26); }
});
export const texte = (t, fond, encre, l = 1024, h = 160) => toile(l, h, (c) => {
  c.fillStyle = fond; c.fillRect(0, 0, l, h); c.fillStyle = encre;
  for (let x = -h; x < l + h; x += h) { c.globalAlpha = 0.12; c.beginPath(); c.moveTo(x, h); c.lineTo(x + h, 0); c.lineTo(x + h * 1.5, 0); c.lineTo(x + h * 0.5, h); c.fill(); }
  c.globalAlpha = 1; c.font = `italic 800 ${h * 0.8}px "Barlow Condensed", "Arial Narrow", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, l / 2, h * 0.54);
}, { repete: false });

/** Fusionne des morceaux [géométrie, position, rotation, échelle, couleur] en une géométrie colorée. */
export function assembler(morceaux) {
  const o = new T.Object3D(), c = new T.Color();
  return mergeGeometries(morceaux.map(([geo, p = [0, 0, 0], r = [0, 0, 0], e = 1, couleur = 0xffffff]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    o.position.set(...p); o.rotation.set(...r); Array.isArray(e) ? o.scale.set(...e) : o.scale.setScalar(e); o.updateMatrix();
    g.applyMatrix4(o.matrix);
    c.set(couleur);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) g.deleteAttribute(a);
    return g;
  }));
}
/** Rocher : sphère déformée par le bruit, facettes nettes. */
export function rocher(graine, detail = 2, durete = 0.55) {
  let g = new T.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g);
  const p = g.attributes.position, v = new T.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 - durete / 2 + relief(v.x * 1.4 + graine * 7, v.y * 1.4 + v.z * 1.9 + graine) * durete * 1.3; v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); }
  g = g.toNonIndexed(); g.computeVertexNormals();
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
