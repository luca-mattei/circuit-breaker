// Relais des rooms : renvoie à l'autre joueur ce que l'un envoie, sans rien garder.
// Si les deux joueurs tombent sur deux instances différentes, Redis fait le lien (REDIS_URL ou KV_URL).
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';

const CODE = /^[A-Z]{4}$/;
const MAX_PAR_ROOM = 4; // deux joueurs, plus la marge d'une reconnexion en cours
const MAX_PAR_SECONDE = 90;
const url = process.env.REDIS_URL || process.env.KV_URL;
const instance = randomUUID();
const rooms = new Map(); // code -> Set de sockets
let redis;

async function connecterRedis() {
  if (!url) return null;
  const { Redis } = await import('ioredis');
  const emet = new Redis(url), ecoute = new Redis(url);
  for (const r of [emet, ecoute]) r.on('error', (e) => console.error('redis', e.message));
  ecoute.on('message', (canal, brut) => {
    const m = JSON.parse(brut);
    if (m.instance !== instance) diffuser(canal.slice(5), m.texte);
  });
  return { emet, ecoute };
}

function diffuser(code, texte, sauf) {
  for (const s of rooms.get(code) ?? []) if (s !== sauf && s.readyState === 1) s.send(texte);
}

export function brancher(serveur, chemin = /\/api\/ws$/) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });
  serveur.on('upgrade', (req, socket, tete) => {
    const u = new URL(req.url, 'http://x'), code = u.searchParams.get('room') ?? '';
    if (!chemin.test(u.pathname) || !CODE.test(code)) return socket.destroy();
    if ((rooms.get(code)?.size ?? 0) >= MAX_PAR_ROOM) return socket.destroy();
    wss.handleUpgrade(req, socket, tete, (ws) => accueillir(ws, code));
  });
  return wss;
}

async function accueillir(ws, code) {
  if (!rooms.has(code)) rooms.set(code, new Set());
  rooms.get(code).add(ws);
  let compte = 0, seconde = 0;
  ws.on('error', () => {});
  ws.on('message', async (brut) => {
    const s = Math.floor(Date.now() / 1000);
    if (s !== seconde) { seconde = s; compte = 0; }
    if (++compte > MAX_PAR_SECONDE) return;
    const texte = brut.toString();
    diffuser(code, texte, ws);
    // Les deux joueurs sont ici : inutile de passer par Redis.
    if (url && rooms.get(code)?.size < 2) {
      const r = await redis;
      r?.emet.publish(`room:${code}`, JSON.stringify({ instance, texte })).catch(() => {});
    }
  });
  ws.on('close', async () => {
    const r = rooms.get(code);
    r?.delete(ws);
    if (r?.size) return;
    rooms.delete(code);
    (await redis)?.ecoute.unsubscribe(`room:${code}`).catch(() => {});
  });
  if (url) {
    redis ??= connecterRedis();
    (await redis)?.ecoute.subscribe(`room:${code}`).catch((e) => console.error('redis', e.message));
  }
}
