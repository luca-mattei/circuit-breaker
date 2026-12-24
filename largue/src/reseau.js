// Connexion à une room, avec reconnexion automatique (Vercel coupe toute connexion au bout d'un moment).
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const nouveauCode = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => LETTRES[n % LETTRES.length]).join('');

export function rejoindre(code, recevoir) {
  let ws, ferme = false, essai = 0, minuteur;
  const u = new URL('../api/ws', location.href);
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  u.search = `?room=${code}`;
  u.hash = '';
  const ouvrir = () => {
    if (ferme) return;
    ws = new WebSocket(u);
    ws.onopen = () => { essai = 0; };
    ws.onmessage = (m) => { let d; try { d = JSON.parse(m.data); } catch { return; } recevoir(d); };
    ws.onclose = () => { if (!ferme) minuteur = setTimeout(ouvrir, Math.min(3000, 150 * 2 ** essai++)); };
  };
  ouvrir();
  return {
    envoyer(d) { if (ws.readyState === 1 && ws.bufferedAmount < 20000) ws.send(JSON.stringify(d)); },
    ouvert: () => ws.readyState === 1,
    couper: () => ws.close(), // pour les tests de reconnexion
    /** Repart tout de suite sur une autre connexion : sur Vercel, elle peut tomber sur l'instance de l'autre joueur. */
    changer() { if (ws.readyState !== 1) return; ws.onclose = null; ws.onmessage = null; ws.close(); ouvrir(); },
    fermer() { ferme = true; clearTimeout(minuteur); ws.close(); },
  };
}
