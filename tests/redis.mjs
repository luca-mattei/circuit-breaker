// Deux instances du relais reliées par Redis : REDIS_URL=redis://… node tests/redis.mjs
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
const ports = [3201, 3202];
const srv = ports.map((p) => spawn('node', ['serveur.mjs'], { env: { ...process.env, PORT: p }, stdio: 'inherit' }));
await new Promise((r) => setTimeout(r, 900));
const [a, b] = ports.map((p) => new WebSocket(`ws://localhost:${p}/api/ws?room=TEST`));
await Promise.all([a, b].map((s) => new Promise((r, x) => { s.on('open', r); s.on('error', x); })));
await new Promise((r) => setTimeout(r, 400));
const recu = (s) => new Promise((r, x) => { s.once('message', (m) => r(m.toString())); setTimeout(() => x(new Error('rien reçu')), 3000); });
const vb = recu(b); a.send('{"k":"aller"}'); console.log(await vb);
const va = recu(a); b.send('{"k":"retour"}'); console.log(await va);
srv.forEach((s) => s.kill()); process.exit(0);
