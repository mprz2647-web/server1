const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const wss = new WebSocketServer({ port: PORT });

let nextId = 1;
const players = new Map(); // id -> { id, name, x, y, z, ry, ws }

const pub = (p) => ({ id: p.id, name: p.name, x: p.x, y: p.y, z: p.z, ry: p.ry });

function send(ws, obj) {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function broadcast(obj, exceptId) {
  for (const p of players.values()) {
    if (p.id !== exceptId) send(p.ws, obj);
  }
}

wss.on('connection', (ws) => {
  let me = null;

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch { return; }
    if (!m || typeof m.t !== 'string') return;

    if (m.t === 'join') {
      if (me) return;
      const name = String(m.name || 'Player').trim().slice(0, 16) || 'Player';
      me = { id: nextId++, name, x: 0, y: 0, z: 0, ry: 0, ws };
      players.set(me.id, me);
      send(ws, {
        t: 'welcome',
        id: me.id,
        players: [...players.values()].filter((p) => p.id !== me.id).map(pub),
      });
      broadcast({ t: 'joined', player: pub(me) }, me.id);
      console.log(`+ ${me.name} (#${me.id}) | online: ${players.size}`);
      return;
    }

    if (!me) return;

    if (m.t === 'move') {
      me.x = Number(m.x) || 0;
      me.y = Number(m.y) || 0;
      me.z = Number(m.z) || 0;
      me.ry = Number(m.ry) || 0;
    } else if (m.t === 'friend_req') {
      const to = players.get(Number(m.to));
      if (to && to.id !== me.id) {
        send(to.ws, { t: 'friend_req', from: me.id, name: me.name });
      }
    }
  });

  ws.on('close', () => {
    if (!me) return;
    players.delete(me.id);
    broadcast({ t: 'left', id: me.id });
    console.log(`- ${me.name} (#${me.id}) | online: ${players.size}`);
  });

  ws.on('error', () => {});
});

// שולח מיקומים של כולם 15 פעמים בשנייה
setInterval(() => {
  if (players.size < 2) return;
  const state = { t: 'state', players: [...players.values()].map(pub) };
  for (const p of players.values()) send(p.ws, state);
}, 66);

console.log(`Server running on port ${PORT}`);
