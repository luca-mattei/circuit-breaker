// Scène, lumière, piste, effets et caméra commune.
import * as T from 'three';
import { AMBIANCES, creerDecor } from './decors.js';
import { bruit, chaussee, grain, halo, pixels } from './matieres.js';
import { missile, objetBonus, portique, voiture } from './modeles.js';
import { construire } from './pistes.js';
import { OBJETS, voie, VOITURES } from './sim.js';

export const COULEURS = [0xff4a1c, 0x1677ff];

/** Balaye une coupe en travers de la piste. A et B rendent [côté, hauteur] à l'indice i ; v en mètres / vPas. */
function balayer(p, A, B, vPas = 16, ouvert = false) {
  const pos = [], uv = [], idx = [], n = p.N, tours = Math.max(1, Math.round(p.longueur / vPas));
  for (let i = 0; i <= n - (ouvert ? 1 : 0); i++) {
    const q = p.pts[i % n];
    for (const [k, f] of [A, B].entries()) { const [cote, y] = f(i % n); pos.push(q.x - q.tz * cote, q.y + y, q.z + q.tx * cote); uv.push((cote / p.demi + 1) / 2, (i / n) * tours); }
    if (i < n - (ouvert ? 1 : 0)) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const FEU = [0xffffff, 0xfff27a, 0xffb52e, 0xff6a1a, 0xd9280f, 0x5a1208, 0x120a0a];

export function creerRendu(canevas) {
  const r = new T.WebGLRenderer({ canvas: canevas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
  r.toneMapping = T.ACESFilmicToneMapping;
  const cam = new T.PerspectiveCamera(42, 1, 1, 700), lueur = halo(), gros = pixels();
  let scene, p, a, decor, soleil, autos, bonus, flaques, missiles, particules, debris, traces, env, mod;
  const foyer = new T.Vector3(), dir = new T.Vector2(0, 1), vise = new T.Vector3();
  let rare = false, compteur = 0;
  let zoom = 1, secousse = 0, neuf = true, horloge = 0, densite = Math.min(2, devicePixelRatio || 1), lent = 0;

  function taille() {
    const l = canevas.clientWidth || innerWidth, h = canevas.clientHeight || innerHeight;
    r.setPixelRatio(densite); r.setSize(l, h, false);
    cam.aspect = l / h; cam.fov = l / h < 1 ? 56 : 42; cam.updateProjectionMatrix();
  }
  addEventListener('resize', taille);

  function ciel() {
    return new T.Mesh(new T.SphereGeometry(500, 24, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, uniforms: { h: { value: new T.Color(a.haut) }, b: { value: new T.Color(a.bas) }, s: { value: new T.Vector3(...a.pos).normalize() }, l: { value: new T.Color(a.soleil) } },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 d;uniform vec3 h,b,s,l;void main(){vec3 n=normalize(d);vec3 c=mix(b,h,smoothstep(-.05,.6,n.y));float k=max(dot(n,s),0.);c+=l*(pow(k,260.)*6.+pow(k,9.)*.45);gl_FragColor=vec4(c,1.);}',
    }));
  }

  function charger(id, modeles = [0, 0]) {
    scene?.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { if (!m) continue; m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); } if (o.isInstancedMesh) o.dispose(); });
    soleil?.dispose(); env?.dispose();
    p = construire(id); a = AMBIANCES[id];
    scene = new T.Scene(); scene.fog = new T.Fog(a.brume, ...a.loin);
    const voute = ciel(), sc = new T.Scene(); sc.add(voute.clone());
    const pm = new T.PMREMGenerator(r); env = pm.fromScene(sc, 0, 1, 1000); pm.dispose();
    scene.environment = env.texture; scene.environmentIntensity = a.ciel; r.toneMappingExposure = a.expo;
    scene.add(voute);
    soleil = new T.DirectionalLight(a.soleil, a.force); soleil.castShadow = true;
    soleil.shadow.mapSize.set(2048, 2048); Object.assign(soleil.shadow.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 10, far: 240 }); soleil.shadow.bias = -0.0006; soleil.shadow.normalBias = 0.05;
    scene.add(soleil, soleil.target);

    // Piste : dalle épaisse au bord irrégulier, sans muret ni marquage. Elle s'élargit dans les culs-de-sac.
    const d = p.demi, S = (o) => new T.MeshStandardMaterial(o), pose = (g, m) => { const x = new T.Mesh(g, m); x.receiveShadow = x.castShadow = true; scene.add(x); return x; };
    const bosse = grain(); bosse.repeat.set(3, 3);
    const bord = (k, dep = 0, y = 0) => (i) => [(k ? 1 : -1) * (p.large[k][i] + 0.25 + (bruit(i * 0.45, k * 40) - 0.5) * 0.9 - dep), y];
    const dessus = S({ map: chaussee(a.route), bumpMap: bosse, bumpScale: a.route.glace ? 0.4 : 1.4, roughness: a.route.glace ? 0.3 : a.metal ? 0.5 : 0.95, side: T.DoubleSide });
    pose(balayer(p, bord(0), () => [0, 0]), dessus); pose(balayer(p, () => [0, 0], bord(1)), dessus);
    const f = S({ color: a.flanc, roughness: 0.9, side: T.DoubleSide, bumpMap: bosse, bumpScale: 1.5 });
    for (const k of [0, 1]) { pose(balayer(p, bord(k), bord(k, 0.3, -1.3)), f); pose(balayer(p, bord(k, 0.3, -1.3), bord(k, 2.6, -2.6)), f); }
    pose(balayer(p, bord(0, 2.6, -2.6), bord(1, 2.6, -2.6)), f);
    // Raccourcis : la même matière, en plus étroit, un cheveu sous la route là où ils se touchent.
    for (const c of p.raccourcis) {
      const voieC = { pts: c.pts.map((q) => ({ ...q, y: q.y - 0.05 })), N: c.N, demi: c.demi, longueur: c.long };
      const bc = (k, dep = 0, y = 0) => (i) => [(k ? 1 : -1) * (c.demi + 0.25 + (bruit(i * 0.6 + c.a, k * 40) - 0.5) * 0.8 - dep), y], o = [16, true];
      pose(balayer(voieC, bc(0), bc(1), ...o), dessus);
      for (const k of [0, 1]) { pose(balayer(voieC, bc(k), bc(k, 0.2, -0.8), ...o), f); pose(balayer(voieC, bc(k, 0.2, -0.8), bc(k, 1.5, -1.5), ...o), f); }
      pose(balayer(voieC, bc(0, 1.5, -1.5), bc(1, 1.5, -1.5), ...o), f);
    }
    // Ligne de départ en damier et portique.
    const q0 = p.pts[2], cap0 = Math.atan2(q0.tx, q0.tz), depart = new T.Group(); depart.position.set(q0.x, q0.y, q0.z); depart.rotation.y = cap0;
    const damier = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), S({ roughness: 0.7 }), 36), o = new T.Object3D(), l = (d - 0.8) / 6;
    for (let i = 0; i < 36; i++) { o.position.set(-d + 0.8 + l * ((i % 12) + 0.5), 0.03, Math.floor(i / 12) * l); o.scale.set(l, 1, l); o.updateMatrix(); damier.setMatrixAt(i, o.matrix); damier.setColorAt(i, new T.Color((i + Math.floor(i / 12)) % 2 ? 0xffffff : 0x111318)); }
    damier.receiveShadow = true; const arche = portique(d, a.banniere); arche.position.z = 9; depart.add(damier, arche); scene.add(depart);
    decor = creerDecor(p, a); scene.add(decor.groupe);

    autos = COULEURS.map((c, k) => { const g = voiture(c, k + 1, modeles[k]); scene.add(g); return g; });
    const tache = new T.Shape(); for (let i = 0; i <= 26; i++) { const t = (i / 26) * Math.PI * 2, e = 1.8 + Math.sin(t * 3) * 0.35 + Math.sin(t * 5 + 1) * 0.25; tache[i ? 'lineTo' : 'moveTo'](Math.cos(t) * e, Math.sin(t) * e); }
    mod = { missile: missile(), huile: new T.ShapeGeometry(tache).rotateX(-Math.PI / 2), noir: new T.MeshPhysicalMaterial({ color: 0x0a0512, roughness: 0.05, metalness: 0.5, clearcoat: 1, iridescence: 1 }), vert: new T.MeshPhysicalMaterial({ color: 0x52d62a, emissive: 0x1c6a08, emissiveIntensity: 0.5, roughness: 0.15, clearcoat: 1 }) };
    bonus = new Map(); flaques = new Map(); missiles = new Map();
    particules = Array.from({ length: 240 }, () => { const s = new T.Sprite(new T.SpriteMaterial({ map: lueur, transparent: true, depthWrite: false })); s.visible = false; s.vie = 0; scene.add(s); return s; });
    debris = Array.from({ length: 24 }, () => { const m = new T.Mesh(new T.BoxGeometry(0.5, 0.18, 0.7), new T.MeshStandardMaterial({ color: 0x0c0a0a, roughness: 0.8 })); m.visible = false; m.vie = 0; m.castShadow = true; scene.add(m); return m; });
    const N = 700, tg = new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 18), 3).setUsage(T.DynamicDrawUsage));
    const tm = new T.Mesh(tg, new T.MeshBasicMaterial({ color: a.route.glace ? 0x3f7fa8 : 0x08070a, transparent: true, opacity: a.route.glace ? 0.4 : 0.5, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })); tm.frustumCulled = false; scene.add(tm);
    traces = { N, i: 0, pos: tg.attributes.position, der: [[], []] };
    neuf = true; taille();
  }

  let libre = 0;
  function jet(x, y, z, o) {
    const s = particules[(libre = (libre + 1) % particules.length)], m = s.material;
    s.position.set(x, y, z); s.visible = true; s.vie = s.max = o.t ?? 0.6; s.e0 = o.e0 ?? 0.8; s.e1 = o.e1 ?? 2.6; s.op = o.op ?? 0.5;
    s.v = [(Math.random() - 0.5) * (o.v ?? 2) + (o.vx ?? 0), o.vy ?? 1.4, (Math.random() - 0.5) * (o.v ?? 2) + (o.vz ?? 0)]; s.g = o.g ?? 0;
    s.feu = !!o.pixel; m.map = o.pixel ? gros : lueur;
    m.color.set(o.c ?? 0xffffff); m.blending = o.feu ? T.AdditiveBlending : T.NormalBlending;
  }
  /** Projection de feu en gros pixels, qui refroidit du blanc au noir. */
  const feu = (x, y, z, o = {}) => jet(x, y, z, { pixel: true, t: 0.7, e0: 1.5, e1: 0.8, op: 1, v: 5, ...o });
  function eclat(x, y, z) {
    for (let i = 0; i < 70; i++) { const c = Math.random() * 6.28, f = 4 + Math.random() * 20; feu(x, y + 0.6, z, { t: 0.45 + Math.random() * 0.75, e0: 1 + Math.random() * 2.2, e1: 0.6, vx: Math.cos(c) * f, vz: Math.sin(c) * f, vy: 3 + Math.random() * 15, g: 24, v: 0 }); }
    for (let i = 0; i < 12; i++) jet(x, y + 1, z, { c: 0x1a1518, t: 1.5, e0: 2, e1: 7, op: 0.6, v: 7, vy: 5 });
    for (const m of debris) if (m.vie <= 0 && Math.random() < 0.7) { m.vie = 1.3; m.visible = true; m.position.set(x, y + 0.8, z); m.v = [(Math.random() - 0.5) * 24, 6 + Math.random() * 14, (Math.random() - 0.5) * 24]; }
  }
  function trace(k, v) {
    const cx = Math.cos(v.cap), sx = Math.sin(v.cap), pts = [-1, 1].map((s) => [v.x - sx * 1.15 + cx * s, v.y + 0.04, v.z - cx * 1.15 - sx * s]), der = traces.der[k];
    if (der.length) pts.forEach(([x, y, z], n) => {
      const [X, Y, Z] = der[n], w = 0.17, o = (traces.i = (traces.i + 1) % traces.N) * 18, A = [X - cx * w, Y, Z + sx * w], B = [X + cx * w, Y, Z - sx * w], C = [x - cx * w, y, z + sx * w], D = [x + cx * w, y, z - sx * w];
      traces.pos.array.set([...A, ...B, ...C, ...B, ...D, ...C], o); traces.pos.needsUpdate = true;
    });
    traces.der[k] = pts;
  }
  function synchroniser(carte, liste, creer, poser, fin) {
    const vus = new Set();
    for (const o of liste) { vus.add(o.id); if (!carte.has(o.id)) { const m = creer(o); carte.set(o.id, m); scene.add(m); } poser(carte.get(o.id), o); }
    for (const [id, m] of carte) if (!vus.has(id)) { fin?.(m); scene.remove(m); carte.delete(id); }
  }

  function dessiner(e, dt, aveugle = false) {
    horloge += dt;
    // Appareil trop lent : on baisse la définition plutôt que la fluidité.
    if (dt > 0.026 && dt < 0.2) lent++; else lent = Math.max(0, lent - 0.5);
    if (lent > 70 && densite > 0.8 && r.shadowMap.enabled) { densite = Math.max(0.75, densite * 0.8); lent = 0; taille(); }
    e.v.forEach((v, k) => {
      const g = autos[k], ech = v.mini ? 0.5 : v.geant ? 2 : 1, vit = Math.hypot(v.vx, v.vz), sx = Math.sin(v.cap), cx = Math.cos(v.cap);
      const px = (g.ech = (g.ech ?? 1) + (ech - (g.ech ?? 1)) * Math.min(1, dt * 9)), py = v.plat ? 0.13 : px, sy = g.scale.y + (py - g.scale.y) * Math.min(1, dt * 14);
      g.position.set(v.x, v.y, v.z); g.scale.set(px * (v.plat ? 1.25 : 1), sy, px * (v.plat ? 1.2 : 1));
      g.noircir(v.noir > 0);
      const vo = voie(p, v), s = vo.pt(3), q = vo.q, long = cx * q.tz + sx * q.tx, lat = v.vx * cx - v.vz * sx;
      g.rotation.set(0, v.cap, 0);
      if (v.chute) { g.rotateX(v.vire * 0.8); g.rotateZ(v.vire); } else if (v.bascule) g.rotateX(-0.75 * Math.min(1, v.bascule * 2)); // le nez en l'air, elle part à la renverse
      else g.rotateX(v.sol ? -Math.atan2(s.y - q.y, 3 * p.pas) * long : 0.1);
      g.visible = !(v.abri > 0 && Math.floor(horloge * 14) % 2);
      // Caisse qui prend du roulis et du tangage, roues qui tournent et braquent.
      g.caisse.rotation.z += (Math.max(-0.17, Math.min(0.17, lat * 0.02 + (v.dir ?? 0) * -0.05)) - g.caisse.rotation.z) * Math.min(1, dt * 10);
      g.caisse.position.y = Math.sin(horloge * 38 + k) * 0.012 * Math.min(1, vit / 20);
      g.roues.forEach((w, n) => { w.tourne.rotation.z -= vit * dt * 2; if (n < 2) w.rotation.y += ((v.dir ?? 0) * 0.45 - w.rotation.y) * Math.min(1, dt * 14); });
      for (const f of g.flammes) { f.visible = v.turbo > 0; f.scale.set(1, 0.7 + Math.random() * 0.8, 1); }
      const ar = (c, y = 0.35, r2 = 1.6 * px) => [v.x - sx * r2 + cx * c, v.y + y, v.z - cx * r2 - sx * c];
      if (v.sol && !v.chute && !v.mort && (v.derape > 0.3 || v.toupie || v.bascule)) {
        trace(k, v);
        for (const c of [-0.9, 0.9]) if (Math.random() < dt * 34) jet(...ar(c), { c: a.poussiere, t: 0.75, e0: 0.7, e1: 3.4, op: 0.42, vx: v.vx * 0.12, vz: v.vz * 0.12 });
      } else { traces.der[k] = []; if (v.sol && vit > 24 && Math.random() < dt * 9) jet(...ar(Math.random() - 0.5), { c: a.poussiere, t: 0.5, e0: 0.4, e1: 1.8, op: 0.22 }); }
      // Turbo : il crache du feu loin derrière.
      if (v.turbo) for (let n = 0; n < 3; n++) feu(...ar(Math.random() - 0.5, 0.6, 2.4 * px), { t: 0.42, e0: 1.5, e1: 0.5, v: 4, vy: 0.5, vx: v.vx * 0.15 - sx * 16, vz: v.vz * 0.15 - cx * 16 });
      if (v.noir && !v.chute && Math.random() < dt * (v.mort ? 60 : 16)) { feu(v.x, v.y + 1, v.z, { t: 0.5, e0: 1, vy: 4, v: 3 }); jet(v.x, v.y + 1.4, v.z, { c: 0x1a1518, t: 1.1, e0: 0.8, e1: 3.4, op: 0.5, vy: 3 }); }
      if (v.tazer) for (let n = 0; n < 2; n++) { const c = Math.random() * 6.28; jet(v.x + Math.cos(c) * 1.9, v.y + 0.4 + Math.random() * 1.4, v.z + Math.sin(c) * 1.9, { c: v.tazer < 1.4 && Math.floor(horloge * 12) % 2 ? 0xff3a2a : n ? 0x35e6ff : 0xffffff, t: 0.16, e0: 1.5, e1: 0.2, op: 1, v: 10, vy: 0, feu: true }); }
      if (v.vol && Math.random() < dt * 40) jet(v.x, v.y, v.z, { c: 0xdff4ff, t: 0.5, e0: 1, e1: 3, op: 0.35, vy: -4 });
      g.ailes.visible = v.vol > 0; g.ailes.rotation.z = 0; g.ailes.children.forEach((w, n) => { w.rotation.z = (n ? -1 : 1) * Math.sin(horloge * 22) * 0.5; });
      if (v.noir && !g.brulait && (v.chute || v.mort)) { eclat(v.x, v.y, v.z); secousse = Math.max(secousse, 1.4); }
      g.brulait = v.noir > 0 && (v.chute > 0 || v.mort > 0);
    });
    synchroniser(bonus, e.bonus, (o) => { const m = objetBonus(o.o), l = new T.Sprite(new T.SpriteMaterial({ map: lueur, color: 0xfff6d0, transparent: true, opacity: 0.5, depthWrite: false })); l.scale.setScalar(3.6); l.position.y = 0.2; m.add(l); m.scale.setScalar(0.1); return m; }, (m, o) => { m.position.set(o.x, o.y + 0.1 + Math.sin(horloge * 3 + o.id) * 0.1, o.z); m.rotation.y = horloge * 1.1 + o.id; m.scale.setScalar(Math.min(1.9, m.scale.x + dt * 7)); });
    synchroniser(flaques, e.flaques, (o) => { const m = new T.Mesh(mod.huile, o.o === 'colle' ? mod.vert : mod.noir); m.scale.setScalar(0.1); m.receiveShadow = true; return m; }, (m, o) => { m.position.set(o.x, o.y + 0.06, o.z); m.rotation.y = o.id; m.scale.setScalar(Math.min(1.25, m.scale.x + dt * 5)); });
    synchroniser(missiles, e.roquettes, () => { const m = new T.Mesh(mod.missile.geo, mod.missile.mat); m.castShadow = true; return m; }, (m, o) => {
      m.position.set(o.x, o.y + 1.1, o.z); m.rotation.set(0, o.cap, 0); m.rotateX(Math.PI / 2); m.rotateY(horloge * 9);
      const x = o.x - Math.sin(o.cap) * 1.3, z = o.z - Math.cos(o.cap) * 1.3; jet(x, o.y + 1.1, z, { pixel: true, t: 0.3, e0: 1.1, e1: 0.4, op: 1, v: 2, vy: 0 }); if (Math.random() < 0.6) jet(x, o.y + 1.1, z, { c: 0xe8e4ee, t: 0.7, e0: 0.6, e1: 2.2, op: 0.4, v: 1 });
    });
    for (const s of particules) if (s.vie > 0) {
      s.vie -= dt; const t = 1 - s.vie / s.max; s.v[1] -= s.g * dt; s.position.x += s.v[0] * dt; s.position.y += s.v[1] * dt; s.position.z += s.v[2] * dt;
      s.scale.setScalar(s.e0 + (s.e1 - s.e0) * t); s.material.opacity = s.feu ? 1 : Math.max(0, 1 - t) * s.op; if (s.feu) s.material.color.set(FEU[Math.min(6, Math.floor(t * 7))]); if (s.vie <= 0) s.visible = false;
    }

    for (const m of debris) if (m.vie > 0) { m.vie -= dt; m.v[1] -= 34 * dt; m.position.x += m.v[0] * dt; m.position.y += m.v[1] * dt; m.position.z += m.v[2] * dt; m.rotation.x += dt * 9; m.rotation.y += dt * 7; m.visible = m.vie > 0; }

    // Caméra unique, presque à la verticale, centrée entre les deux : celui de devant voit peu de
    // route, celui de derrière en voit davantage.
    const [A, B] = e.v, ecart = Math.min(40, Math.abs(A.d - B.d)), pos = (v) => (v.chute ? p.pts[v.i] : v), a1 = pos(A), b1 = pos(B);
    const tete = A.d >= B.d ? A : B, q = p.pts[(tete.i - Math.round((ecart * 0.5 - 4) / p.pas) + p.N) % p.N], loin = p.pts[(tete.i - Math.round(ecart * 0.3 / p.pas) + 3 + p.N) % p.N];
    const part = A.r >= 0 || B.r >= 0 ? 0.5 : 0.25; // sur un raccourci, la route n'est plus un bon centre
    const f = neuf ? 1 : 1 - Math.exp(-dt * 6), fd = neuf ? 1 : 1 - Math.exp(-dt * 2.4);
    foyer.lerp(vise.set((a1.x + b1.x) * part + q.x * (1 - 2 * part), (a1.y + b1.y) * part + q.y * (1 - 2 * part), (a1.z + b1.z) * part + q.z * (1 - 2 * part)), f);
    dir.lerp(new T.Vector2(loin.tx, loin.tz), fd).normalize();
    zoom += (1 + ecart / 150 - zoom) * f; neuf = false; secousse = Math.max(0, secousse - dt * 3);
    const o = cam.aspect < 1 ? 0.95 : 1, sc = () => (Math.random() - 0.5) * secousse;
    cam.position.set(foyer.x - dir.x * 13 * zoom * o + sc(), foyer.y + 42 * zoom * o + sc(), foyer.z - dir.y * 13 * zoom * o + sc());
    cam.lookAt(foyer);
    soleil.target.position.copy(foyer); soleil.position.copy(foyer).add(vise.set(...a.pos)); scene.children[0].position.copy(cam.position);
    decor.animer(horloge, dt, cam.position);
    if (!aveugle && (!rare || compteur++ % 60 === 0)) r.render(scene, cam);
  }
  // Tests du réseau sans carte graphique : toute la scène vit, une image dessinée sur 60.
  const leger = () => { densite = 0.2; r.shadowMap.enabled = false; rare = true; };
  /** Petites images des bonus pour les boutons, tirées des modèles. */
  function vignettes() {
    const sc = new T.Scene(), c = new T.PerspectiveCamera(30, 1, 0.1, 50), im = {}; c.position.set(3.2, 3.6, 4.6); c.lookAt(0, 0.6, 0);
    const l = new T.DirectionalLight(0xffffff, 3); l.position.set(3, 6, 4); sc.add(l, new T.HemisphereLight(0xffffff, 0x8888aa, 2.4));
    r.setPixelRatio(1); r.setSize(96, 96, false); r.toneMappingExposure = 1; r.setClearColor(0, 0);
    for (const o of OBJETS) { const m = objetBonus(o); m.rotation.y = 0.5; sc.add(m); r.render(sc, c); im[o] = canevas.toDataURL(); sc.remove(m); }
    r.setSize(300, 200, false); c.aspect = 1.5; c.fov = 24; c.position.set(6.4, 5, 8.4); c.lookAt(0, 0.75, 0); c.updateProjectionMatrix();
    sc.environment = env?.texture ?? null; sc.environmentIntensity = 0.7;
    im.voitures = VOITURES.map((_, i) => { const m = voiture(COULEURS[0], 1, i); m.rotation.y = 0.35; sc.add(m); r.render(sc, c); sc.remove(m); return canevas.toDataURL(); });
    taille(); return im;
  }
  /** Trois ondes au-dessus de la voiture qui klaxonne. */
  const klaxon = (k) => { const g = autos?.[k]; if (g) for (let i = 0; i < 3; i++) jet(g.position.x, g.position.y + 2.4, g.position.z, { c: 0xfff27a, t: 0.35 + i * 0.12, e0: 1.5, e1: 6 + i * 3, op: 0.55, v: 0, vy: 0, feu: true }); };
  return { charger, dessiner, leger, vignettes, klaxon, secouer: (n) => { secousse = Math.max(secousse, n); }, recentrer: () => { neuf = true; }, taille, mesure: () => r.info.render };
}
