const WebSocket = require('ws');

function connect() {
  return new Promise((resolve) => {
    const ws = new WebSocket('ws://127.0.0.1:3000');
    ws.on('open', () => resolve(ws));
  });
}

function wait(ws, type, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${type}`)), timeout);
    const handler = (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch (e) { return; }
      if (msg.type === type) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(msg);
      }
    };
    ws.on('message', handler);
  });
}

(async () => {
  try {
    // Host creates a 3-player room.
    const host = await connect();
    host.send(JSON.stringify({ type: 'create_room', playerName: 'Host', maxPlayers: 3 }));
    const lobby0 = await wait(host, 'lobby_update');
    console.log('CREATE OK', 'maxPlayers=', lobby0.maxPlayers, 'code=', lobby0.roomCode);
    const code = lobby0.roomCode;

    // Two joiners.
    const j1 = await connect();
    j1.send(JSON.stringify({ type: 'join_room', roomCode: code, playerName: 'J1' }));
    await wait(j1, 'joined');
    const l1 = await wait(j1, 'lobby_update');
    console.log('J1 joined', 'players=', l1.players.length, 'max=', l1.maxPlayers);

    const j2 = await connect();
    j2.send(JSON.stringify({ type: 'join_room', roomCode: code, playerName: 'J2' }));
    await wait(j2, 'joined');
    await wait(j2, 'lobby_update');
    console.log('J2 joined');

    // Third join must fail: room full.
    const j3 = await connect();
    j3.send(JSON.stringify({ type: 'join_room', roomCode: code, playerName: 'J3' }));
    const err = await wait(j3, 'error');
    console.log('FULL CHECK OK:', err.message);

    // Host starts the game.
    host.send(JSON.stringify({ type: 'start_game' }));
    const started = await wait(host, 'game_started');
    console.log('START OK', 'players=', started.state.players.length);

    host.close(); j1.close(); j2.close(); j3.close();

    // AI room.
    const ai = await connect();
    ai.send(JSON.stringify({ type: 'create_ai_room', playerName: 'Human' }));
    const aiStarted = await wait(ai, 'game_started', 4000);
    console.log('AI START OK', 'players=', aiStarted.state.players.map((p) => p.name).join(' vs '));
    // Wait for at least one AI move or state update.
    await new Promise((r) => setTimeout(r, 2500));
    ai.close();

    console.log('ROOM TEST DONE');
    process.exit(0);
  } catch (e) {
    console.error('ROOM TEST FAILED:', e.message);
    process.exit(1);
  }
})();
