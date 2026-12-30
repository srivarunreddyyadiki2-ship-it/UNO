const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:3000');
const timer = setTimeout(() => { console.log('PODMAN TEST FAIL: timeout'); process.exit(1); }, 8000);
ws.on('open', () => ws.send(JSON.stringify({ type: 'create_ai_room', playerName: 'PodTester' })));
ws.on('message', (raw) => {
  const m = JSON.parse(raw);
  if (m.type === 'game_started' && m.state) {
    console.log(`PODMAN TEST OK room=${m.roomCode} players=${m.state.players.map((p) => p.name).join(' vs ')}`);
    clearTimeout(timer);
    ws.close();
    process.exit(0);
  }
  if (m.type === 'error') { console.log('PODMAN TEST FAIL:', m.message); process.exit(1); }
});
