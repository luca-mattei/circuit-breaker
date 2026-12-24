// Chez l'invité : les deux voitures sont calculées au présent, chocs compris. À chaque état reçu de
// l'hôte, on repart de cet état et on rejoue les pas manquants ; l'écart se résorbe en douceur.
import { contact, rouler } from './sim.js';

const AXES = ['x', 'y', 'z', 'cap'];
const nul = () => ({ x: 0, y: 0, z: 0, cap: 0 });
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Prediction {
  v = null;
  ecarts = [nul(), nul()];
  commandes = new Map();

  /** `ack` : le pas de l'invité auquel correspond l'état reçu ; `tic` : son pas actuel. */
  recevoir(piste, v, course, ack, tic, saut) {
    const avant = this.v && !saut ? this.places() : null;
    this.piste = piste;
    this.v = v;
    if (course) for (let t = Math.max(ack + 1, tic - 45); t <= tic; t++) this.#pas(this.commandes.get(t) ?? { dir: 0 });
    this.ecarts = v.map((x, k) => {
      if (!avant) return nul();
      const e = Object.fromEntries(AXES.map((a) => [a, avant[k][a] - x[a]]));
      e.cap = angle(e.cap);
      return Math.hypot(e.x, e.z) > 9 ? nul() : e;
    });
  }
  avancer(tic, commande, course) {
    this.commandes.set(tic, commande);
    this.commandes.delete(tic - 120);
    if (course && this.v) this.#pas(commande);
  }
  #pas(c) { rouler(this.piste, this.v, [this.v[0], c]); } // l'autre garde sa dernière commande connue
  amortir(dt) {
    const f = Math.exp(-dt * 11);
    for (const e of this.ecarts) for (const a of AXES) e[a] *= f;
  }
  places() { return this.v.map((x, k) => ({ ...x, ...Object.fromEntries(AXES.map((a) => [a, x[a] + this.ecarts[k][a]])) })); }
  /** Ce qu'on dessine : jamais deux carrosseries l'une dans l'autre, même pendant une correction. */
  vue() {
    const [a, b] = this.places(), n = { vx: 0, vz: 0, w: 0 }, A = { ...a, ...n }, B = { ...b, ...n };
    for (let i = 0; i < 3; i++) contact(A, B);
    return [{ ...a, x: A.x, z: A.z }, { ...b, x: B.x, z: B.z }];
  }
}
