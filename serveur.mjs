// Serveur autonome (local, Docker, VPS) : le build statique et le relais. BASE=/game pour un sous-chemin.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { brancher } from './lib/relais.js';

const RACINE = join(import.meta.dirname, 'dist');
const BASE = (process.env.BASE ?? '').replace(/\/$/, '');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const serveur = createServer(async (req, res) => {
  let chemin;
  try { chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (BASE && chemin === BASE) { res.writeHead(308, { location: `${BASE}/` }).end(); return; }
  if (BASE && chemin.startsWith(`${BASE}/`)) chemin = chemin.slice(BASE.length);
  if (chemin.endsWith('/')) chemin += 'index.html';
  try {
    const corps = await readFile(join(RACINE, normalize(chemin)));
    res.writeHead(200, { 'content-type': TYPES[extname(chemin)] ?? 'application/octet-stream' }).end(corps);
  } catch {
    if (!extname(chemin)) res.writeHead(308, { location: `${BASE}${chemin}/` }).end();
    else res.writeHead(404).end('introuvable');
  }
});
brancher(serveur);
const port = Number(process.env.PORT ?? 3000);
serveur.listen(port, () => console.log(`arcade sur http://localhost:${port}${BASE}/`));
