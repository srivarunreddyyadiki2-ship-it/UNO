const WebSocket = require('./node_modules/ws');
const url = 'ws://10.50.64.102:3000';
const a = new WebSocket(url);
let code = null;
let started = false;

function send(ws, obj) { ws.send(JSON.stringify(obj)); }

a.on('open', () => send(a, { type: 'create_room', playerName: 'A' }));
a.on('message', (raw) => {
  const m = JSON.parse(raw);
  console.log('A got', m.type, m.type === 'lobby_update' ? JSON.stringify({ isHost: m.isHost, players: m.players }) : '');
  if (m.type === 'room_created') {
    code = m.roomCode;
    const b = new WebSocket(url);
    b.on('open', () => send(b, { type: 'join_room', roomCode: code, playerName: 'B' }));
    b.on('message', (r2) => {
      const m2 = JSON.parse(r2);
      console.log('B got', m2.type);
      if (m2.type === 'turn_timeout') {
        console.log('turn_timeout for player', m2.playerIndex,
          'current now:', m2.state.currentPlayerIndex,
          'cards:', m2.state.players.map((p) => p.cardCount).join(','),
          'secs left:', m2.state.turnSecondsLeft);
        process.exit(0);
      }
    });
    b.on('error', (e) => console.log('B error', e.message));
  }
  if (m.type === 'lobby_update' && m.isHost && m.players.length >= 2 && !started) {
    started = true;
    send(a, { type: 'start_game', roomCode: code });
  }
  if (m.type === 'game_started') {
    console.log('game_started. status:', m.state.status, 'turnSecondsLeft:', m.state.turnSecondsLeft,
      'has challenge fields:', 'challengeTargetIndex' in m.state);
  }
  if (m.type === 'error') console.log('A error:', m.message);
});
setTimeout(() => { console.log('timeout: no turn_timeout message'); process.exit(1); }, 14000);
