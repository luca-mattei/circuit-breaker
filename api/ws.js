// Fonction Vercel : un serveur HTTP Node dont Vercel transmet les WebSockets.
import { createServer } from 'node:http';
import { brancher } from '../lib/relais.js';

const serveur = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('relais en marche');
});
brancher(serveur);
export default serveur;
