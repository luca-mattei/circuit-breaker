# Arcade

Des jeux à deux, avec un code de partie. Premier jeu : **Largué**, une course où il faut semer l'autre.

- `largue/src/sim.js` : règles et conduite, sans affichage. Les réglages de sensation sont dans `DEFAUT`.
- `largue/src/pistes.js` : tracés. `decors.js`, `modeles.js`, `matieres.js`, `rendu.js` : la 3D, sans fichier image.
- `largue/src/main.js` : écrans, commandes et réseau. L'hôte calcule la partie, l'invité prédit sa voiture.
- `lib/relais.js` : relais des rooms. `api/ws.js` pour Vercel, `serveur.mjs` ou `Dockerfile` ailleurs (`BASE=/game` pour un sous-chemin).

`npm install`, `npm run dev`, puis http://localhost:3000. Tests : `npm test` (moteur), `node tests/deux.mjs` (deux navigateurs, Playwright requis), `node tests/captures.mjs dossier`.

Sur Vercel, `REDIS_URL` (ou `KV_URL`) relie deux joueurs placés sur des instances différentes. Sans elle, l'invité change de connexion jusqu'à tomber sur la même que l'hôte (trois essais au plus lors de la mesure).

Ajouter un jeu : un dossier avec son `index.html`, une entrée dans `vite.config.js` et une ligne dans `index.html`.
