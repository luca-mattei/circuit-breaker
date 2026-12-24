// Trois mondes autour de pistes suspendues : canyon, port de nuit, glacier.
import * as T from 'three';
import { alea, assembler, bruit, grain, halo, relief, rocher, toile, tole, vagues } from './matieres.js';

export const AMBIANCES = {
  carriere: { haut: 0x2f9be8, bas: 0xffe2b0, brume: 0xf6cfa0, loin: [120, 330], soleil: 0xffdfae, force: 3.4, ciel: 0.75, pos: [-50, 62, -38], route: { base: 0xb9764a, grain: 0xf0c08a, tache: 0xe9a35c }, flanc: 0xb5532f, dessous: -34, expo: 1.0, banniere: '#e5322d', poussiere: 0xf0c08a },
  docks: { haut: 0x1b2468, bas: 0xb0688f, brume: 0x3f3272, loin: [100, 330], soleil: 0xc4ccff, force: 3.6, ciel: 1.45, pos: [48, 66, 30], route: { base: 0x5d6088, grain: 0xb4b9e0, tache: 0x4b4f78 }, metal: true, flanc: 0x3b3f63, dessous: -17, expo: 1.15, banniere: '#ff2f9a', poussiere: 0xb9b4e8 },
  volcan: { haut: 0x2a1238, bas: 0xff7a30, brume: 0x6a2a2c, loin: [100, 320], soleil: 0xffd0b0, force: 3.6, ciel: 2.1, pos: [-46, 58, 40], route: { base: 0x7d6a68, grain: 0xc9b0a4, tache: 0x54464a }, flanc: 0x33262a, dessous: -34, expo: 1.05, banniere: '#ff5a12', poussiere: 0xb8a5a0, murs: [0x3a2c30, 0x4d3a3c, 0x2b2125] },
  jungle: { haut: 0x3aa6d8, bas: 0xfff2c0, brume: 0xbfe0b0, loin: [110, 320], soleil: 0xfff0b8, force: 3.2, ciel: 0.8, pos: [40, 62, -36], route: { base: 0xa8683e, grain: 0xe6b482, tache: 0x7c8f3a }, flanc: 0x8a7a52, dessous: -32, expo: 0.98, banniere: '#1f8a4c', poussiere: 0xd8c890, murs: [0x8f9a72, 0xa8a27c, 0x77885a] },
  orbite: { haut: 0x05030f, bas: 0x1a1038, brume: 0x0c0820, loin: [170, 460], soleil: 0xffffff, force: 3.6, ciel: 1.9, pos: [44, 60, 34], route: { base: 0x9aa3b8, grain: 0xe8ecf6, tache: 0x7d869e }, metal: true, flanc: 0x4a5068, dessous: -15, expo: 1.05, banniere: '#5b3df0', poussiere: 0xd4dcff, murs: [0xe8ecf6, 0xc8cede, 0xb0b8cc] },
  glacier: { haut: 0x3d8fe0, bas: 0xffd3dc, brume: 0xd6e6fa, loin: [110, 320], soleil: 0xfff0dc, force: 2.7, ciel: 0.8, pos: [44, 56, -46], route: { base: 0xb4d4ea, grain: 0xffffff, tache: 0xf6fbff, glace: true }, flanc: 0x5fb6dc, dessous: -30, expo: 0.88, banniere: '#0f6fb8', poussiere: 0xffffff },
};
const melange = (a, b, t) => new T.Color(a).lerp(new T.Color(b), Math.max(0, Math.min(1, t)));
const lisse = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function creerDecor(p, a) {
  const g = new T.Group(), h = alea(p.id.length * 977 + 13), animes = [];
  const proches = [...p.pts, ...p.raccourcis.flatMap((c) => c.pts)].filter((_, i) => i % 3 === 0);
  const dist = (x, z) => { let m = 1e9; for (const q of proches) { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  const xs = p.pts.map((q) => q.x), zs = p.pts.map((q) => q.z);
  const B = { x0: Math.min(...xs) - 95, x1: Math.max(...xs) + 95, z0: Math.min(...zs) - 95, z1: Math.max(...zs) + 95 };
  const serie = (geo, mat, liste, { ombre = true } = {}) => {
    if (!liste.length) return;
    const m = new T.InstancedMesh(geo, mat, liste.length), o = new T.Object3D(), c = new T.Color();
    liste.forEach((l, i) => { o.position.set(...l.p); o.rotation.set(...(l.r ?? [0, 0, 0])); Array.isArray(l.e) ? o.scale.set(...l.e) : o.scale.setScalar(l.e ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (l.c !== undefined) m.setColorAt(i, c.set(l.c)); });
    m.castShadow = ombre; m.receiveShadow = true; g.add(m);
    return m;
  };
  const teinte = (o = {}) => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...o });
  const semer = (n, min, max) => { const l = []; for (let k = 0; k < n * 12 + 400 && l.length < n; k++) { const x = B.x0 + h() * (B.x1 - B.x0), z = B.z0 + h() * (B.z1 - B.z0), d = dist(x, z); if (d > min && d < max) l.push([x, z, d, h()]); } return l; };

  function terrain(hauteur, couleur, { pas = 2, strates } = {}) {
    const nx = Math.round((B.x1 - B.x0) / pas), nz = Math.round((B.z1 - B.z0) / pas);
    let geo = new T.PlaneGeometry(B.x1 - B.x0, B.z1 - B.z0, nx, nz); geo.rotateX(-Math.PI / 2); geo.translate((B.x0 + B.x1) / 2, 0, (B.z0 + B.z1) / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + (bruit(i, 3) - 0.5) * pas * 0.5, z = pos.getZ(i) + (bruit(i, 9) - 0.5) * pas * 0.5; pos.setXYZ(i, x, hauteur(x, z, dist(x, z)), z); }
    geo = geo.toNonIndexed(); geo.computeVertexNormals();
    const q = geo.attributes.position, n = geo.attributes.normal, col = new Float32Array(q.count * 3);
    for (let i = 0; i < q.count; i += 3) { const y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3, c = couleur(q.getX(i), y, q.getZ(i), n.getY(i)); for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3); }
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    const mat = teinte({ roughness: 0.95 });
    if (strates) {
      const plat = new Float32Array(q.count); for (let i = 0; i < q.count; i++) plat[i] = lisse(0.7, 0.88, n.getY(i));
      geo.setAttribute('plat', new T.BufferAttribute(plat, 1));
      const larg = 256, px = new Uint8Array(larg * 4), r = alea(21); let k = 0;
      while (k < larg) { const c = new T.Color(strates[Math.floor(r() * strates.length)]).convertLinearToSRGB(), e = 5 + Math.floor(r() * 26); for (let j = 0; j < e && k < larg; j++, k++) { const f = j < 2 ? 0.78 : 1; px.set([c.r * 255 * f, c.g * 255 * f, c.b * 255 * f, 255], k * 4); } }
      const rampe = new T.DataTexture(px, larg, 1); rampe.colorSpace = T.SRGBColorSpace; rampe.wrapS = T.RepeatWrapping; rampe.magFilter = T.LinearFilter; rampe.needsUpdate = true;
      mat.onBeforeCompile = (s) => {
        s.uniforms.rampe = { value: rampe };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float plat;varying float vPlat;varying vec3 vMonde;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlat=plat;vMonde=(modelMatrix*vec4(position,1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D rampe;varying float vPlat;varying vec3 vMonde;').replace('#include <color_fragment>', 'float onde=sin(vMonde.x*.07)*1.1+sin(vMonde.z*.09+1.)*.9;vec3 str=texture2D(rampe,vec2((vMonde.y+onde)/34.,.5)).rgb;diffuseColor.rgb*=mix(str,vColor.rgb,vPlat);');
      };
    }
    const m = new T.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = true; g.add(m);
  }
  function eau(y, couleur, o = {}) {
    const t = vagues(); t.repeat.set(26, 26);
    const m = new T.Mesh(new T.PlaneGeometry(900, 900), new T.MeshStandardMaterial({ color: couleur, roughness: 0.16, metalness: 0.25, bumpMap: t, bumpScale: 2.4, ...o }));
    m.rotation.x = -Math.PI / 2; m.position.set((B.x0 + B.x1) / 2, y, (B.z0 + B.z1) / 2); m.receiveShadow = true; g.add(m);
    animes.push((s) => t.offset.set(s * 0.012, s * 0.02));
  }

  /** Braises ou lucioles qui montent autour de la caméra. */
  function braises(couleur, n, vitesse) {
    const pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = h() * 70;
    const m = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ map: halo(), color: couleur, size: 0.7, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); m.geometry.setAttribute('position', new T.BufferAttribute(pos, 3)); m.frustumCulled = false; g.add(m);
    animes.push((s, dt, cam) => { for (let i = 0; i < n; i++) { pos[i * 3 + 1] += dt * vitesse * (1 + (i % 4)); pos[i * 3] += Math.sin(s + i) * dt * 2; for (const [k, c] of [[0, cam.x], [1, cam.y - 42], [2, cam.z]]) { const j = i * 3 + k; pos[j] = c + ((((pos[j] - c + 35) % 70) + 70) % 70) - 35; } } m.geometry.attributes.position.needsUpdate = true; });
  }

  if (p.id === 'carriere') {
    const bandes = [0x8e3a2a, 0xc95c34, 0xe8874a, 0xb04a30, 0xf0a868, 0xd4693c, 0xf6c58a];
    const H = (x, z, d) => {
      const n = relief(x * 0.022, z * 0.022), brut = -34 + lisse(9, 46, d + (n - 0.5) * 30) * (24 + n * 24);
      const e = 3.6, k = Math.floor(brut / e), f = brut / e - k; // terrasses : falaises puis replats
      return Math.min((k + lisse(0.55, 1, f)) * e + relief(x * 0.2, z * 0.2) * 1.1, d < 34 ? -5 : 13);
    };
    terrain(H, (x, y, z) => { const v = relief(x * 0.05 + 9, z * 0.05); return y < -27 ? new T.Color(0xf7d9a0) : v > 0.55 ? melange(0x6f9f35, 0x9cc24a, bruit(x * 0.4, z * 0.4)) : melange(0xe9a35c, 0xf6c98a, bruit(x * 0.15, z * 0.15)); }, { strates: bandes });
    eau(-29.5, 0x12b5b0);
    const sol = (n, a1, b1) => semer(n, a1, b1).map(([x, z, d, r]) => ({ x, z, r, y: H(x, z, d) })).filter((o) => o.y > -27);
    const pierre = [1, 2, 3].map((s) => rocher(s, 2));
    pierre.forEach((geo, s) => serie(geo, new T.MeshStandardMaterial({ roughness: 0.95 }), sol(90, 10, 80).map((o) => ({ p: [o.x, o.y, o.z], r: [o.r * 6, o.r * 9, 0], e: [1 + o.r * 2.6, 0.9 + o.r * 1.9, 1 + o.r * 2.2], c: bandes[(s * 2 + Math.floor(o.r * 5)) % 7] }))));
    // Cactus, buissons, palmiers au bord de l'eau.
    const V = 0x3f8f3a, bras = (s, y) => [[new T.CapsuleGeometry(0.24, 0.8, 4, 8), [s * 0.62, y, 0], [0, 0, Math.PI / 2], 1, V], [new T.CapsuleGeometry(0.24, 1.2, 4, 8), [s * 1.05, y + 0.7, 0], [0, 0, 0], 1, 0x4fa545]];
    serie(assembler([[new T.CapsuleGeometry(0.38, 3.6, 5, 10), [0, 2, 0], [0, 0, 0], 1, V], ...bras(1, 2), ...bras(-1, 2.7), [new T.SphereGeometry(0.2, 6, 5), [0, 4.3, 0], [0, 0, 0], 1, 0xff5f8f]]), teinte(), sol(190, 10.5, 70).map((o) => ({ p: [o.x, o.y - 0.2, o.z], r: [0, o.r * 9, 0], e: 0.8 + o.r * 0.9 })));
    serie(assembler([0, 1, 2, 3, 4].map((i) => [rocher(i + 4, 0, 0.4), [Math.cos(i * 1.3) * 0.7, 0.4 + (i % 2) * 0.4, Math.sin(i * 1.3) * 0.7], [0, i, 0], 0.7, [0x6d9a2f, 0x8cb63e, 0x567f2a][i % 3]])), teinte(), sol(520, 9.5, 80).map((o) => ({ p: [o.x, o.y, o.z], r: [0, o.r * 9, 0], e: 0.6 + o.r })));
    const palme = Array.from({ length: 8 }, (_, i) => [new T.ConeGeometry(0.5, 3.4, 4), [Math.cos(i * 0.785) * 1.5, 6.1, Math.sin(i * 0.785) * 1.5], [Math.sin(i * 0.785) * 1.95, 0, -Math.cos(i * 0.785) * 1.95], [1, 1, 0.3], i % 2 ? 0x3fa34a : 0x6cc24f]);
    serie(assembler([...[0, 1, 2, 3].map((i) => [new T.CylinderGeometry(0.2 - i * 0.02, 0.27 - i * 0.02, 1.7, 7), [Math.sin(i * 0.25) * 0.5, 0.8 + i * 1.6, 0], [0, 0, -0.08 * i], 1, i % 2 ? 0x8a5a34 : 0x9c6a40]), ...palme]), teinte(), semer(620, 9, 60).map(([x, z, d, r]) => ({ x, z, r, y: H(x, z, d) })).filter((o) => o.y > -30 && o.y < -20).slice(0, 150).map((o) => ({ p: [o.x, o.y - 0.3, o.z], r: [0, o.r * 9, 0], e: 1.1 + o.r * 0.7 })));
    // Montgolfières.
    const toileB = (c1, c2) => assembler([...Array.from({ length: 10 }, (_, i) => [new T.SphereGeometry(4, 3, 12, (i * Math.PI) / 5, Math.PI / 5), [0, 0, 0], [0, 0, 0], [1, 1.12, 1], i % 2 ? c1 : c2]), [new T.CylinderGeometry(0.75, 0.6, 1, 8), [0, -6.4, 0], [0, 0, 0], 1, 0x8a5a34]]);
    [[0xe5322d, 0xfff4dc], [0x14a7a0, 0xffd23e], [0x7b3fa0, 0xff8a3d]].forEach((c, i) => { const m = new T.Mesh(toileB(...c), teinte({ roughness: 0.6 })), [x, z] = semer(1, 26, 40)[0]; m.castShadow = true; g.add(m); animes.push((s) => m.position.set(x, -4 + Math.sin(s * 0.4 + i * 2) * 1.6, z)); });
  } else if (p.id === 'docks') {
    eau(-15, 0x1c5fa8, { roughness: 0.14, metalness: 0.4 });
    const ports = [0xe5402f, 0xffa51f, 0x1f9bd6, 0x18b58c, 0xf2ede0, 0x8a3fc0, 0xe8488a], boite = new T.BoxGeometry(2.6, 2.7, 6.6), t = tole();
    const quais = [], piles = [], grues = [], lampes = [];
    for (let x = B.x0; x < B.x1; x += 13) for (let z = B.z0; z < B.z1; z += 17) {
      const d = dist(x, z), r = h();
      if (d < 13 || d > 88 || r < 0.2) continue;
      quais.push({ p: [x, -14, z], e: [12.6, 4 + (d > 24 ? 2.6 : 0), 16.6], c: r > 0.6 ? 0x4b4f78 : 0x414469 });
      const y0 = -12 + (d > 24 ? 1.3 : 0);
      if (r > 0.9 && d > 24) grues.push({ p: [x, y0, z], r: [0, Math.floor(h() * 4) * (Math.PI / 2), 0] });
      else for (const dx of [-4, -1.2, 1.6, 4.4]) for (const dz of [-4, 3.6]) { const n = Math.floor(h() * (d > 22 ? 5 : 3)); for (let k = 0; k < n; k++) piles.push({ p: [x + dx, y0 + 1.36 + k * 2.72, z + dz], r: [0, (h() - 0.5) * 0.05, 0], c: ports[Math.floor(h() * 7)] }); }
      if (h() < 0.75) lampes.push([x + 6, y0, z]);
    }
    serie(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ roughness: 0.9, bumpMap: grain(), bumpScale: 1 }), quais);
    serie(boite, new T.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 2, roughness: 0.5, metalness: 0.25 }), piles);
    const J = 0xffc21f, P = (l, H2, q) => new T.BoxGeometry(l, H2, q), grue = [];
    for (const x of [-4, 4]) for (const z of [-3, 3]) grue.push([P(0.5, 15, 0.5), [x, 7.5, z], [0, 0, 0], 1, J]);
    for (const z of [-3, 3]) { grue.push([P(8.5, 0.5, 0.5), [0, 9, z], [0, 0, 0], 1, J], [P(0.3, 10, 0.3), [0, 4.6, z], [0, 0, 1.0], 1, J], [P(30, 0.7, 0.5), [4, 15.4, z * 0.45], [0, 0, 0], 1, J]); }
    for (let k = -10; k < 19; k += 2.4) grue.push([P(0.2, 0.2, 2.8), [k, 15.4, 0], [0, 0.6, 0], 1, 0xd89a10]);
    grue.push([P(2.6, 2, 2.6), [-5, 16.6, 0], [0, 0, 0], 1, 0xf2ede0], [P(1.6, 1.8, 1.8), [11, 14, 0], [0, 0, 0], 1, 0xe5402f], [P(0.08, 6, 0.08), [11, 10.4, 0], [0, 0, 0], 1, 0x14161d], [P(6, 2.4, 2.4), [11, 6.6, 0], [0, 0, 0], 1, 0x1f9bd6]);
    serie(assembler(grue), teinte({ roughness: 0.45, metalness: 0.3 }), grues.slice(0, 12));
    serie(assembler([[new T.CylinderGeometry(0.1, 0.16, 6, 7), [0, 3, 0], [0, 0, 0], 1, 0x8d94b0], [P(1.4, 0.14, 0.3), [0.5, 6, 0], [0, 0, 0], 1, 0x8d94b0]]), teinte({ metalness: 0.5 }), lampes.map(([x, y, z]) => ({ p: [x, y, z] })), { ombre: false });
    serie(new T.SphereGeometry(0.34, 8, 6), new T.MeshBasicMaterial({ color: 0xffe2a0 }), lampes.map(([x, y, z]) => ({ p: [x + 1, y + 5.8, z] })), { ombre: false });
    const pt = new T.CircleGeometry(6, 20); pt.rotateX(-Math.PI / 2);
    const lum = new T.MeshBasicMaterial({ color: 0xffa63a, transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false });
    serie(pt, lum, lampes.map(([x, y, z]) => ({ p: [x, y + 0.75, z] })), { ombre: false });
    const lu = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ map: halo(), color: 0xffc46a, size: 6, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    lu.geometry.setAttribute('position', new T.Float32BufferAttribute(lampes.flatMap(([x, y, z]) => [x + 1, y + 5.8, z]), 3)); g.add(lu);
    // Cargos amarrés et ville au loin.
    const navire = (c) => assembler([[P(9, 5, 40), [0, 0, 0], [0, 0, 0], 1, c], [new T.CylinderGeometry(0.1, 6.3, 5, 4), [0, 0, 22], [0, Math.PI / 4, 0], [1, 1, 1], c], [P(9.1, 0.8, 40.1), [0, -1.6, 0], [0, 0, 0], 1, 0xf2ede0], [P(7, 6, 6), [0, 5, -15], [0, 0, 0], 1, 0xf2ede0], [P(7.1, 0.9, 4), [0, 6.6, -13.9], [0, 0, 0], 1, 0x18f0d8], [new T.CylinderGeometry(1, 1.2, 4, 10), [0, 9.6, -16], [0, 0, 0], 1, 0xe5402f], ...Array.from({ length: 18 }, (_, i) => [P(2.5, 2.6, 6), [((i % 3) - 1) * 2.7, 3.8 + Math.floor(i / 9) * 2.7, -7 + (Math.floor(i / 3) % 3) * 6.6], [0, 0, 0], 1, ports[(i * 5) % 7]])]);
    for (const [x, z, r, c] of [[B.x0 + 40, 40, 0.1, 0xb8283a], [B.x1 - 38, 20, 3.0, 0x1b6f8f], [100, B.z1 - 34, 1.65, 0x2d8a57]]) { const m = new T.Mesh(navire(c), teinte({ roughness: 0.5 })); m.rotation.y = r; m.castShadow = true; g.add(m); animes.push((s) => m.position.set(x, -14 + Math.sin(s * 0.6 + x) * 0.25, z)); }
  } else if (p.id === 'volcan') {
    const H = (x, z, d) => { const n = relief(x * 0.024, z * 0.024), b = -35 + lisse(9, 46, d + (n - 0.5) * 34) * (24 + n * 26), e = 4.4, k = Math.floor(b / e), f = b / e - k; return Math.min((k + lisse(0.5, 1, f)) * e + relief(x * 0.24, z * 0.24) * 2, d < 34 ? -5 : 18); };
    terrain(H, (x, y, z) => { const v = bruit(x * 0.13, z * 0.13); return y < -27 ? new T.Color(0x8a2a12) : melange(0x6a5558, 0xa08480, v); }, { strates: [0x4a3538, 0x6e4c48, 0x3a2a30, 0x8a5a48, 0x553c40, 0xa06a50] });
    // Lave : croûte sombre et veines lumineuses qui coulent.
    const veines = toile(256, 256, (c, l, k) => { const d = c.createImageData(l, k), q = (2 * Math.PI) / l; for (let y = 0; y < k; y++) for (let x = 0; x < l; x++) { const v = Math.abs(Math.sin((x * 3 + y * 2) * q + 2.2 * Math.sin(y * 3 * q)) + Math.sin((x * -2 + y * 4) * q + 1.7 * Math.sin(x * 4 * q))) / 2, f = Math.max(0, 1 - v * 1.7) ** 1.6; d.data.set([255 * Math.min(1, 0.18 + f * 1.4), 255 * Math.min(1, 0.02 + f * 0.85), 255 * f * f * 0.45, 255], (y * l + x) * 4); } c.putImageData(d, 0, 0); });
    veines.repeat.set(20, 20);
    const lave = new T.Mesh(new T.PlaneGeometry(900, 900), new T.MeshBasicMaterial({ map: veines, color: 0xffc8a0 })); lave.rotation.x = -Math.PI / 2; lave.position.set((B.x0 + B.x1) / 2, -29, (B.z0 + B.z1) / 2); g.add(lave);
    animes.push((s) => veines.offset.set(s * 0.008, s * 0.014));
    const sol = (n, a1, b1) => semer(n, a1, b1).map(([x, z, d, r]) => ({ x, z, r, y: H(x, z, d) })).filter((o) => o.y > -27);
    [1, 2, 3].forEach((k) => serie(rocher(k + 10, 1, 0.7), new T.MeshStandardMaterial({ roughness: 0.6 }), sol(110, 10, 80).map((o) => ({ p: [o.x, o.y, o.z], r: [o.r * 6, o.r * 9, 0], e: [0.8 + o.r * 2, 0.9 + o.r * 2, 0.8 + o.r * 2], c: [0x4a3a40, 0x6b5254, 0x86685e][k - 1] }))));
    // Orgues basaltiques, cristaux brûlants, arbres calcinés, fumerolles.
    serie(assembler(Array.from({ length: 9 }, (_, i) => [new T.CylinderGeometry(0.62, 0.62, 3 + ((i * 7) % 5), 6), [((i % 3) - 1) * 1.1 + (Math.floor(i / 3) % 2) * 0.55, 1.5 + ((i * 7) % 5) / 2, (Math.floor(i / 3) - 1) * 0.95], [0, 0, 0], 1, [0x3a3036, 0x4c4046, 0x2c242a][i % 3]])), teinte(), sol(90, 11, 70).map((o) => ({ p: [o.x, o.y - 1, o.z], r: [0, o.r * 9, 0], e: 0.8 + o.r * 0.9 })));
    serie(assembler([[0, 0, 1], [0.7, 0.4, 0.7], [-0.6, 0.3, 0.6]].map(([x, z, e]) => [new T.CylinderGeometry(0, 0.5, 3, 5), [x, 1.4 * e, z], [z * 0.6, 0, -x * 0.5], e, 0xffa040])), new T.MeshStandardMaterial({ vertexColors: true, emissive: 0xff5a10, emissiveIntensity: 1.5, roughness: 0.3, flatShading: true }), sol(120, 9.5, 60).map((o) => ({ p: [o.x, o.y - 0.3, o.z], r: [0, o.r * 9, 0], e: 0.6 + o.r })), { ombre: false });
    serie(assembler([[new T.CylinderGeometry(0.1, 0.3, 4, 6), [0, 2, 0], [0, 0, 0.1], 1, 0x1a1416], ...[0, 1, 2, 3].map((i) => [new T.CylinderGeometry(0.04, 0.12, 1.9, 5), [Math.cos(i * 1.7) * 0.7, 2.4 + i * 0.5, Math.sin(i * 1.7) * 0.7], [Math.sin(i * 1.7) * 0.9, 0, -Math.cos(i * 1.7) * 0.9], 1, 0x1a1416])]), teinte(), sol(130, 10, 75).map((o) => ({ p: [o.x, o.y, o.z], r: [0, o.r * 9, 0], e: 0.8 + o.r * 0.9 })));
    braises(0xffa84a, 420, 3);
  } else if (p.id === 'jungle') {
    const H = (x, z, d) => { const n = relief(x * 0.024, z * 0.024), b = -33 + lisse(9, 44, d + (n - 0.5) * 34) * (23 + n * 25), e = 5, k = Math.floor(b / e), f = b / e - k; return Math.min((k + lisse(0.45, 1, f)) * e + relief(x * 0.2, z * 0.2) * 1.4, d < 34 ? -6 : 14); };
    terrain(H, (x, y, z) => (y < -27 ? new T.Color(0xe6d59a) : melange(0x3f8f2e, 0x8fc63f, relief(x * 0.12, z * 0.12))), { strates: [0x9a8f66, 0x7f8a50, 0xb5a878, 0x6c6a48, 0x8a9a5a, 0xc8bb8c] });
    eau(-28.5, 0x14a58c, { roughness: 0.1 });
    const sol = (n, a1, b1) => semer(n, a1, b1).map(([x, z, d, r]) => ({ x, z, r, y: H(x, z, d) })).filter((o) => o.y > -26);
    // Grands arbres en étages, palmes au sol, ruines et totems.
    const V = [0x2f7d2c, 0x4fa33a, 0x78bf45, 0x256b34];
    serie(assembler([[new T.CylinderGeometry(0.3, 0.6, 7, 7), [0, 3.2, 0], [0, 0, 0], 1, 0x7a5230], ...[[0, 7.4, 0, 2.4], [1.7, 6.2, 0.6, 1.6], [-1.5, 6, -0.9, 1.7], [0.2, 5.8, 1.8, 1.4], [0.3, 9, -0.2, 1.5]].map(([x, y, z, e], i) => [rocher(i + 20, 1, 0.45), [x, y, z], [0, i, 0], [e, e * 0.72, e], V[i % 4]])]), teinte(), sol(420, 10.5, 58).map((o) => ({ p: [o.x, o.y - 0.5, o.z], r: [0, o.r * 9, 0], e: 0.7 + o.r * 0.6 })));
    serie(assembler(Array.from({ length: 7 }, (_, i) => [new T.ConeGeometry(0.36, 2.5, 4), [Math.cos(i * 0.9) * 0.95, 0.7, Math.sin(i * 0.9) * 0.95], [Math.sin(i * 0.9) * 1.15, 0, -Math.cos(i * 0.9) * 1.15], [1, 1, 0.3], i % 2 ? 0x5cb83a : 0x3a9440])), teinte(), sol(620, 9.5, 80).map((o) => ({ p: [o.x, o.y, o.z], r: [0, o.r * 9, 0], e: 0.7 + o.r * 0.9 })));
    serie(assembler([[new T.CylinderGeometry(0.12, 0.16, 0.8, 6), [0, 0.4, 0], [0, 0, 0], 1, 0x3a9440], ...[0, 1, 2, 3, 4].map((i) => [new T.SphereGeometry(0.34, 7, 5), [Math.cos(i * 1.257) * 0.42, 0.95, Math.sin(i * 1.257) * 0.42], [0, 0, 0], [1, 0.5, 1], 0xffffff]), [new T.SphereGeometry(0.22, 7, 5), [0, 1.05, 0], [0, 0, 0], 1, 0xffd23e]]), teinte(), sol(240, 9.5, 60).map((o) => ({ p: [o.x, o.y, o.z], e: 0.8 + o.r * 0.8, c: [0xff4f8a, 0xffa03a, 0xc45cff, 0xff5a4a][Math.floor(o.r * 4) % 4] })));
    const P = (l, k, q) => new T.BoxGeometry(l, k, q), pierre = [0xb9b08a, 0x9fa078, 0xcfc6a0];
    serie(assembler([...[0, 1, 2, 3, 4].map((i) => [P(12 - i * 2.2, 1.7, 12 - i * 2.2), [0, 0.8 + i * 1.7, 0], [0, 0, 0], 1, pierre[i % 3]]), [P(2.6, 2, 2.6), [0, 10, 0], [0, 0, 0], 1, 0xcfc6a0], [P(3.4, 0.5, 3.4), [0, 11.2, 0], [0, 0, 0], 1, 0x8f9068], [P(2, 7.6, 2.4), [0, 3.6, 5], [-0.6, 0, 0], 1, 0xd8cfa8]]), teinte(), sol(9, 26, 60).map((o) => ({ p: [o.x, o.y - 1.5, o.z], r: [0, Math.floor(o.r * 4) * 0.8, 0], e: 0.9 + o.r * 0.4 })));
    serie(assembler([[P(1.4, 1.5, 1.3), [0, 0.7, 0], [0, 0, 0], 1, 0xb9b08a], [P(1.7, 1.5, 1.5), [0, 2.2, 0], [0, 0, 0], 1, 0xd0793a], [P(1.4, 1.4, 1.3), [0, 3.6, 0], [0, 0, 0], 1, 0x2f9a9a], [P(3, 0.6, 0.6), [0, 3.9, 0], [0, 0, 0], 1, 0xffd23e], ...[0.35, -0.35].map((x) => [P(0.36, 0.36, 0.2), [x, 2.45, 0.8], [0, 0, 0], 1, 0xffffff]), [P(0.9, 0.2, 0.2), [0, 1.8, 0.8], [0, 0, 0], 1, 0x3a1c10]]), teinte(), sol(50, 11, 40).map((o) => ({ p: [o.x, o.y, o.z], r: [0, o.r * 9, 0], e: 0.9 + o.r * 0.6 })));
    braises(0xfff6a0, 160, 0.4);
  } else if (p.id === 'orbite') {
    const cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2;
    // Planète en contrebas, étoiles, station autour de la piste.
    const planete = toile(1024, 512, (c, l, k) => { const d = c.createImageData(l, k), a1 = new T.Color(0x1f6fd0), a2 = new T.Color(0x49b86a), a3 = new T.Color(0xf4e6b0), q = new T.Color(); for (let y = 0; y < k; y++) for (let x = 0; x < l; x++) { const m = Math.min(x, l - x), n = relief(m * 0.018, y * 0.018), nu = relief(m * 0.03 + 50, y * 0.05); q.copy(n > 0.54 ? a2 : a1); if (n > 0.52 && n < 0.55) q.copy(a3); q.lerp(new T.Color(0xffffff), Math.max(0, nu - 0.52) * 3.2); d.data.set([q.r, q.g, q.b].map((v) => Math.min(255, 255 * Math.sqrt(v))).concat(255), (y * l + x) * 4); } c.putImageData(d, 0, 0); });
    const monde = new T.Mesh(new T.SphereGeometry(190, 64, 40), new T.MeshStandardMaterial({ map: planete, roughness: 0.8, fog: false })); monde.position.set(cx + 40, -290, cz + 30); g.add(monde); animes.push((s) => { monde.rotation.y = s * 0.012; monde.rotation.x = 1.45; });
    const n = 1500, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const t = h() * 6.283, u = h() * 2 - 1, q = Math.sqrt(1 - u * u); pos.set([cx + Math.cos(t) * q * 430, u * 430, cz + Math.sin(t) * q * 430], i * 3); }
    const et = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ map: halo(), color: 0xdfe6ff, size: 5, transparent: true, depthWrite: false, fog: false })); et.geometry.setAttribute('position', new T.BufferAttribute(pos, 3)); g.add(et);
    const C = (a1, b1, k, q = 14) => new T.CylinderGeometry(a1, b1, k, q), P = (l, k, q) => new T.BoxGeometry(l, k, q), Q = [Math.PI / 2, 0, 0], W = 0xeef2fa, G = 0x9aa3b8, O = 0xff7a2a;
    const lieux = (k, mi, ma) => semer(k, mi, ma).map(([x, z, , r]) => ({ x, z, r }));
    serie(assembler([[C(2.6, 2.6, 9), [0, 0, 0], Q, 1, W], ...[-3, 0, 3].map((z) => [C(2.75, 2.75, 0.5), [0, 0, z], Q, 1, G]), [new T.SphereGeometry(2.6, 14, 10), [0, 0, 4.5], [0, 0, 0], [1, 1, 0.5], O], [C(1.4, 2.6, 1.8), [0, 0, -5.3], [-Math.PI / 2, 0, 0], 1, G], ...[-2, 0, 2].map((z) => [P(1, 0.3, 0.8), [0, 2.6, z], [0, 0, 0], 1, 0x5fd8ff])]), teinte({ roughness: 0.35, metalness: 0.35 }), lieux(75, 14, 85).map((o) => ({ p: [o.x, -13 + o.r * 5, o.z], r: [0, Math.floor(o.r * 40) * (Math.PI / 4), 0], e: 0.9 + o.r * 0.9 })));
    serie(assembler([[C(0.25, 0.25, 26, 8), [0, 0, 0], [0, 0, Math.PI / 2], 1, G], ...[-10, -5.4, 5.4, 10].map((x) => [P(4.2, 0.14, 9), [x, 0, 0], [0, 0, 0], 1, 0x1d3f9e]), ...[-10, -5.4, 5.4, 10].flatMap((x) => [-3, 0, 3].map((z) => [P(4.3, 0.18, 0.14), [x, 0, z], [0, 0, 0], 1, 0x9fc0ff])), [P(2, 1.4, 2), [0, 0, 0], [0, 0, 0], 1, O]]), teinte({ roughness: 0.25, metalness: 0.5 }), lieux(42, 24, 90).map((o) => ({ p: [o.x, -11 + o.r * 4, o.z], r: [0.25, o.r * 9, 0], e: 0.8 + o.r * 0.6 })));
    // Serres sous dôme.
    const dome = lieux(22, 18, 70);
    serie(assembler([[C(5, 5.4, 1.6, 24), [0, 0, 0], [0, 0, 0], 1, W], [C(4.7, 4.7, 0.3, 24), [0, 0.95, 0], [0, 0, 0], 1, 0x57b04a], ...Array.from({ length: 11 }, (_, i) => [rocher(i + 40, 1, 0.4), [Math.cos(i * 2.4) * (1 + (i % 4)), 1.7, Math.sin(i * 2.4) * (1 + (i % 4))], [0, 0, 0], 0.8 + (i % 3) * 0.25, [0x2f8f3a, 0x6cc24f, 0xff7fb0][i % 3]])]), teinte(), dome.map((o) => ({ p: [o.x, -12, o.z], e: 1 + o.r * 0.4 })));
    serie(new T.SphereGeometry(5, 24, 12, 0, 6.3, 0, Math.PI / 2), new T.MeshPhysicalMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.24, roughness: 0.05, metalness: 0.1, clearcoat: 1 }), dome.map((o) => ({ p: [o.x, -11.2, o.z], e: 1 + o.r * 0.4 })), { ombre: false });
    serie(rocher(5, 2, 0.7), new T.MeshStandardMaterial({ roughness: 0.95 }), lieux(90, 16, 95).map((o) => ({ p: [o.x, -24 + o.r * 12, o.z], r: [o.r * 9, o.r * 5, 0], e: 1 + o.r * 3.4, c: o.r > 0.5 ? 0x8a7f92 : 0x6b6072 })));
    const feux = lieux(90, 12, 70), lu = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ map: halo(), color: 0xff5a6a, size: 5, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); lu.geometry.setAttribute('position', new T.Float32BufferAttribute(feux.flatMap((o) => [o.x, -8 + o.r * 4, o.z]), 3)); g.add(lu); animes.push((s) => { lu.material.opacity = Math.sin(s * 4) > 0 ? 1 : 0.15; });
  } else {
    const H = (x, z, d) => { const n = relief(x * 0.025, z * 0.025); const y = -31 + lisse(10, 44, d + (n - 0.5) * 34) * (22 + n * 28); return Math.min(y + Math.abs(bruit(x * 0.11, z * 0.11) - 0.5) * 5, d < 36 ? -5 : 24); };
    terrain(H, (x, y, z, n) => (n > 0.72 ? melange(0xffffff, 0xe3f0ff, bruit(x * 0.1, z * 0.1)) : melange(0x2f8fc4, 0xa9e2f5, bruit(x * 0.09, y * 0.35) + (y + 28) / 70)));
    eau(-28.5, 0x0f9cc0, { roughness: 0.1 });
    const sol = (n, a1, b1, s) => semer(n, a1, b1).map(([x, z, d, r]) => ({ x, z, r, y: H(x, z, d), pente: Math.abs(H(x + 1.5, z, dist(x + 1.5, z)) - H(x - 1.5, z, dist(x - 1.5, z))) })).filter((o) => o.y > -25 && o.pente < s);
    const etage = (y, r, ht) => [[new T.ConeGeometry(r, ht, 9), [0, y, 0], [0, 0, 0], 1, 0x1d6b52], [new T.ConeGeometry(r * 0.82, ht * 0.72, 9), [0, y + ht * 0.17, 0], [0, 0.3, 0], 1, 0xf6fbff]];
    serie(assembler([[new T.CylinderGeometry(0.28, 0.36, 1.6, 7), [0, 0.7, 0], [0, 0, 0], 1, 0x5b3a26], ...etage(2.3, 2.1, 2.4), ...etage(3.8, 1.7, 2.2), ...etage(5.2, 1.2, 2.1)]), teinte(), sol(620, 10.5, 80, 4).map((o) => ({ p: [o.x, o.y - 0.3, o.z], r: [0, o.r * 9, 0], e: 0.75 + o.r * 0.95 })));
    const cristal = assembler([[0, 0, 0, 1], [0.8, 0.2, 0.3, 0.7], [-0.7, -0.1, 0.4, 0.6], [0.2, -0.3, -0.6, 0.5]].map(([x, z, i, e], k) => [new T.CylinderGeometry(0, 0.6, 4, 6), [x, 2 * e, z], [z * 0.5, 0, -x * 0.35], e, [0x7fe6ff, 0xb5f3ff, 0x4cc9f0, 0xd8c4ff][k]]));
    serie(cristal, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, clearcoat: 1, emissive: 0x1a7fb0, emissiveIntensity: 0.35, flatShading: true }), sol(170, 9.5, 60, 12).map((o) => ({ p: [o.x, o.y - 0.4, o.z], r: [0, o.r * 9, 0], e: 0.8 + o.r * 1.5 })));
    serie(rocher(6, 2), new T.MeshStandardMaterial({ roughness: 0.9 }), sol(70, 11, 70, 9).map((o) => ({ p: [o.x, o.y, o.z], r: [0, o.r * 9, 0], e: [1 + o.r * 2, 0.8 + o.r * 1.5, 1 + o.r * 2], c: o.r > 0.5 ? 0x6d7f9c : 0xf0f7ff })));
    // Chalets éclairés.
    const chalet = assembler([[new T.BoxGeometry(4.4, 2.6, 5.4), [0, 1.3, 0], [0, 0, 0], 1, 0x9a5530], ...[-1, 1].map((s) => [new T.BoxGeometry(3.5, 0.4, 6.4), [s * 1.3, 3.55, 0], [0, 0, -s * 0.72], 1, 0xffffff]), [new T.CylinderGeometry(2.2, 2.2, 5.3, 3), [0, 2.6, 0], [Math.PI / 2, 0, 0], [1, 1, 0.8], 0x7f4526], [new T.BoxGeometry(0.7, 1.6, 0.7), [1.2, 4.7, -1.2], [0, 0, 0], 1, 0x5b626e], ...[-1.1, 1.1].flatMap((x) => [[new T.BoxGeometry(0.9, 0.9, 5.5), [x, 1.5, 0], [0, 0, 0], 1, 0xffd35c]])]);
    serie(chalet, teinte(), sol(34, 14, 60, 2).map((o) => ({ p: [o.x, o.y - 0.3, o.z], r: [0, o.r * 9, 0], e: 1.25 })));
    // Neige qui tombe autour de la caméra.
    const n = 700, pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = h() * 70;
    const flocons = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ map: halo(), color: 0xffffff, size: 0.42, transparent: true, opacity: 0.9, depthWrite: false })); flocons.geometry.setAttribute('position', new T.BufferAttribute(pos, 3)); flocons.frustumCulled = false; g.add(flocons);
    animes.push((s, dt, cam) => { for (let i = 0; i < n; i++) { pos[i * 3 + 1] -= dt * (5 + (i % 5)); pos[i * 3] += dt * 2; for (const [k, c] of [[0, cam.x], [1, cam.y - 40], [2, cam.z]]) { const j = i * 3 + k; pos[j] = c + ((((pos[j] - c + 35) % 70) + 70) % 70) - 35; } } flocons.geometry.attributes.position.needsUpdate = true; });
  }

  // Murs sans signalisation, faits de la matière du lieu.
  const blocs = [];
  for (const k of [0, 1]) for (let i = 0; i < p.N; i++) if (p.mur[k][i] && i % (a.metal ? 7 : 2) === 0) {
    const q = p.pts[i], c = (k ? 1 : -1) * (p.demi + (a.metal ? 1.5 : 1.1)), r = h(), cap = Math.atan2(q.tx, q.tz);
    for (let n = 0; n < (a.metal ? 1 + Math.round(r) : 1); n++) blocs.push({ r, n, x: q.x - q.tz * c, y: q.y, z: q.z + q.tx * c, cap });
  }
  if (a.metal) serie(new T.BoxGeometry(2.6, 2.7, 6.9), new T.MeshStandardMaterial({ map: tole(), roughness: 0.5, metalness: 0.25 }), blocs.map((o) => ({ p: [o.x, o.y + 1.35 + o.n * 2.72, o.z], r: [0, o.cap, 0], c: (a.murs ?? [0x4b5080, 0x5a4a86, 0x3f5a86])[Math.floor(o.r * 3) % 3] })));
  else serie(rocher(9, 2, 0.4), new T.MeshStandardMaterial({ roughness: p.id === 'glacier' ? 0.35 : 0.95 }), blocs.map((o) => ({ p: [o.x, o.y + 0.3, o.z], r: [o.r * 5, o.r * 9, 0], e: [1.7, 1.8 + o.r * 1.2, 1.7], c: p.id === 'glacier' ? 0xb7ddf2 : (a.murs ?? [0xc4683c, 0xd98a52, 0xb0532f])[Math.floor(o.r * 3) % 3] })));

  // Piliers qui portent la piste.
  const hauts = [];
  for (let i = 12; i < p.N; i += 22) { const q = p.pts[i], b = a.dessous; hauts.push({ p: [q.x, (q.y - 1.5 + b) / 2, q.z], r: [0, Math.atan2(q.tx, q.tz), 0], e: [1, q.y - 1.5 - b, 1] }); }
  const fut = a.metal ? assembler([-1, 1].map((s) => [new T.BoxGeometry(1.1, 1, 1.4), [s * p.demi * 0.55, 0, 0], [0, 0, 0], 1, 0x7a80a8])) : assembler([[new T.CylinderGeometry(2.7, 4.4, 1, 9), [0, 0, 0], [0, 0, 0], 1, p.id === 'glacier' ? 0x8fd2ee : a.flanc]]);
  serie(fut, teinte({ flatShading: true }), hauts);
  return { groupe: g, animer: (s, dt, cam) => { for (const f of animes) f(s, dt, cam); } };
}
