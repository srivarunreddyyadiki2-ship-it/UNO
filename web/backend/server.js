const express = require('express');
const http = require('http');
const os = require('os');
const WebSocket = require('ws');
const cors = require('cors');
const db = require('./db');
const { Game, COLORS } = require('./gameLogic');
const { decideAction } = require('./ai');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(cors());
app.use(express.json());
// Do not cache files in the browser, so devices always get the newest version.
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(express.static('../frontend'));

// REST API: Create user
app.post('/api/users', (req, res) => {
  const { username } = req.body;
  if (!username) return res.status(400).json({ error: 'Username required' });
  try {
    const stmt = db.prepare('INSERT INTO users (username) VALUES (?)');
    const result = stmt.run(username);
    res.json({ id: result.lastInsertRowid, username });
  } catch (e) {
    if (e.message.includes('UNIQUE')) {
      const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
      return res.json(user);
    }
    res.status(500).json({ error: e.message });
  }
});

// REST API: Create game room
app.post('/api/games', (req, res) => {
  const { roomCode, playerCount } = req.body;
  const code = roomCode || Math.random().toString(36).substring(2, 8).toUpperCase();
  try {
    const stmt = db.prepare('INSERT INTO games (room_code, player_count) VALUES (?, ?)');
    const result = stmt.run(code, playerCount || 0);
    res.json({ id: result.lastInsertRowid, roomCode: code });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// REST API: Join game
app.post('/api/games/:roomCode/join', (req, res) => {
  const { roomCode } = req.params;
  const { userId } = req.body;
  const game = db.prepare('SELECT * FROM games WHERE room_code = ?').get(roomCode);
  if (!game) return res.status(404).json({ error: 'Game not found' });
  const playerCount = db.prepare('SELECT COUNT(*) as c FROM game_players WHERE game_id = ?').get(game.id).c;
  if (playerCount >= 4) return res.status(400).json({ error: 'Room full' });
  const stmt = db.prepare('INSERT INTO game_players (game_id, user_id, player_index) VALUES (?, ?, ?)');
  const result = stmt.run(game.id, userId, playerCount);
  db.prepare('UPDATE games SET player_count = ? WHERE id = ?').run(playerCount + 1, game.id);
  res.json({ gameId: game.id, playerIndex: playerCount });
});

// Online rooms.
// room = { code, hostWs, players: [{ name, ws, isBot? }], clients: Map<ws, playerIndex>, game, isAI?, aiTimer? }
// Player index is the seat in room.players and is stable while a game runs.
const rooms = new Map();

// The AI sits at seat 1 in a 1 vs 1 game.
const AI_INDEX = 1;

function isAITurn(room) {
  if (!room || !room.isAI || !room.game) return false;
  const g = room.game;
  if (g.status === 'IN_PROGRESS') return g.currentPlayerIndex === AI_INDEX;
  if (g.status === 'AWAITING_COLOUR') return g.currentPlayerIndex === AI_INDEX;
  if (g.status === 'AWAITING_UNO') return g.unoPendingIndex === AI_INDEX;
  return false;
}

// Plan the next AI move after a short pause, so the human can see the turn change.
function scheduleAI(room) {
  if (room.aiTimer || !isAITurn(room)) return;
  const delay = room.game.status === 'AWAITING_UNO' ? 1800 : 1100;
  room.aiTimer = setTimeout(() => {
    room.aiTimer = null;
    if (!rooms.has(room.code) || !isAITurn(room)) return;
    runAIMove(room);
  }, delay);
}

function clearAITimer(room) {
  if (room.aiTimer) {
    clearTimeout(room.aiTimer);
    room.aiTimer = null;
  }
}

function runAIMove(room) {
  const game = room.game;
  const action = decideAction(game, AI_INDEX);
  if (!action) return;
  let result;
  let msgType = 'ai_move';
  if (action.type === 'declare_uno') {
    result = game.declareUno(AI_INDEX);
  } else if (action.type === 'choose_colour') {
    result = game.chooseColour(action.colour);
  } else if (action.type === 'play_card') {
    result = game.playCard(action.handIndex);
  } else if (action.type === 'draw_card') {
    result = game.drawCardForCurrent();
  } else if (action.type === 'keep_drawn') {
    result = game.keepDrawnCard();
  } else {
    return;
  }
  if (result && result.error) return;
  broadcastState(room, { type: msgType });
}

function newRoomCode() {
  let code;
  do {
    code = Math.random().toString(36).substring(2, 8).toUpperCase();
  } while (rooms.has(code));
  return code;
}

function cleanName(name, fallback) {
  const s = (typeof name === 'string' ? name : '').trim().slice(0, 20);
  return s || fallback;
}

function send(ws, msg) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function sendError(ws, message) {
  send(ws, { type: 'error', message });
}

// Track which room each websocket belongs to (set when joining/creating).
let wsRoomMap = new Map();

function getRoomByWs(ws) {
  // First try the tracked map.
  const code = wsRoomMap.get(ws);
  if (code) {
    const r = rooms.get(String(code).trim().toUpperCase());
    if (r) return r;
  }
  // Fall back to scanning all rooms.
  for (const [c, room] of rooms) {
    if (room.clients.has(ws)) return room;
  }
  return null;
}

function getRoom(roomCode) {
  if (!roomCode) return null;
  return rooms.get(String(roomCode).trim().toUpperCase()) || null;
}

// Find the room and seat of a socket for a game action.
function getContext(ws, roomCode) {
  const room = roomCode ? getRoom(roomCode) : getRoomByWs(ws);
  if (!room || !room.clients.has(ws)) {
    sendError(ws, 'You are not in this room.');
    return null;
  }
  return { room, playerIndex: room.clients.get(ws) };
}

function broadcastLobby(room) {
  const names = room.players.map((p) => p.name);
  room.players.forEach((p, i) => {
    if (!p.ws || p.ws.readyState !== WebSocket.OPEN) return;
    p.ws.send(JSON.stringify({
      type: 'lobby_update',
      roomCode: room.code,
      players: names,
      maxPlayers: room.maxPlayers || 4,
      yourIndex: i,
      isHost: p.ws === room.hostWs
    }));
  });
}

// Send the game state to every device. Each device gets only its own hand.
function broadcastState(room, extra = {}) {
  if (!room.game) return;
  for (const [ws, index] of room.clients) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    ws.send(JSON.stringify({
      ...extra,
      roomCode: room.code,
      isHost: ws === room.hostWs,
      state: room.game.getGameStateFor(index)
    }));
  }
  scheduleAI(room);
}

wss.on('connection', (ws, req) => {
  const remote = (req && req.socket && req.socket.remoteAddress) || 'unknown';
  console.log(`[ws] connected from ${remote}`);
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);
      handleWsMessage(ws, msg);
    } catch (e) {
      sendError(ws, e.message);
    }
  });
  ws.on('close', () => {
    console.log(`[ws] closed from ${remote}`);
    handleDisconnect(ws);
  });
});

function handleDisconnect(ws) {
  wsRoomMap.delete(ws);
  for (const [code, room] of rooms) {
    if (!room.clients.has(ws)) continue;
    const index = room.clients.get(ws);
    room.clients.delete(ws);
    if (room.players[index] && room.players[index].ws === ws) {
      room.players[index].ws = null;
    }
    if (room.hostWs === ws) {
      const next = room.players.find((p) => p.ws);
      room.hostWs = next ? next.ws : null;
    }

    if (room.game) {
      const player = room.game.players[index];
      room.game.handleDisconnect(index);
      broadcastState(room, {
        type: 'player_left',
        playerIndex: index,
        playerName: player ? player.name : ''
      });
      if (room.clients.size === 0) {
        clearAITimer(room);
        rooms.delete(code);
      }
    } else {
      // In the lobby: remove the player and fix seat indexes.
      room.players = room.players.filter((p) => p.ws);
      if (room.players.length === 0) {
        rooms.delete(code);
        continue;
      }
      if (!room.hostWs) room.hostWs = room.players[0].ws;
      room.clients = new Map(room.players.map((p, i) => [p.ws, i]));
      broadcastLobby(room);
    }
  }
}

function handleWsMessage(ws, msg) {
  switch (msg.type) {
    case 'create_room': {
      const roomCode = msg.roomCode ? String(msg.roomCode).trim().toUpperCase() : newRoomCode();
      if (rooms.has(roomCode)) {
        sendError(ws, 'That room code is already in use.');
        return;
      }
      const name = cleanName(msg.playerName, 'Player 1');
      // Optional room size chosen by the host (2 to 4 players).
      const requested = Number(msg.maxPlayers);
      const maxPlayers = Number.isInteger(requested) ? Math.min(4, Math.max(2, requested)) : 4;
      const room = {
        code: roomCode,
        hostWs: ws,
        players: [{ name, ws }],
        clients: new Map([[ws, 0]]),
        game: null,
        maxPlayers
      };
      rooms.set(roomCode, room);
      wsRoomMap.set(ws, roomCode);
      send(ws, { type: 'room_created', roomCode });
      broadcastLobby(room);
      break;
    }
    case 'create_ai_room': {
      // 1 vs 1 game: the human player against the computer. No lobby is shown.
      const name = cleanName(msg.playerName, 'Player');
      const code = newRoomCode();
      const room = {
        code,
        hostWs: ws,
        players: [
          { name, ws },
          { name: 'AI', ws: null, isBot: true }
        ],
        clients: new Map([[ws, 0]]),
        game: null,
        isAI: true,
        aiTimer: null,
        maxPlayers: 2
      };
      rooms.set(code, room);
      wsRoomMap.set(ws, code);
      const players = [
        { id: 0, name, hand: [], connected: true },
        { id: 1, name: 'AI', hand: [], connected: true }
      ];
      room.game = new Game(players, (update) => broadcastState(room, update));
      broadcastState(room, { type: 'game_started' });
      break;
    }
    case 'join_room': {
      const room = getRoom(msg.roomCode);
      if (!room) {
        sendError(ws, 'Room not found. Check the code.');
        return;
      }
      if (room.game) {
        sendError(ws, 'This game has already started.');
        return;
      }
      if (room.players.length >= (room.maxPlayers || 4)) {
        sendError(ws, 'This room is full.');
        return;
      }
      if (room.clients.has(ws)) {
        sendError(ws, 'You are already in this room.');
        return;
      }
      const name = cleanName(msg.playerName, `Player ${room.players.length + 1}`);
      room.players.push({ name, ws });
      const playerIndex = room.players.length - 1;
      room.clients.set(ws, playerIndex);
      wsRoomMap.set(ws, room.code);
      send(ws, { type: 'joined', roomCode: room.code, playerIndex });
      broadcastLobby(room);
      break;
    }
    case 'start_game': {
      console.log('[start_game] msg.roomCode=', msg.roomCode, 'wsRoomMap has ws=', wsRoomMap.has(ws), 'getRoomByWs=', !!getRoomByWs(ws));
      const room = getRoom(msg.roomCode) || getRoomByWs(ws);
      if (!room || !room.clients.has(ws)) {
        sendError(ws, 'You are not in this room.');
        return;
      }
      if (room.hostWs !== ws) {
        sendError(ws, 'Only the room host can start the game.');
        return;
      }
      if (room.game && room.game.status !== 'ROUND_OVER') {
        sendError(ws, 'The game is already running.');
        return;
      }
      // In an AI room the computer player stays at seat 1. Other rooms keep connected players only.
      const active = room.isAI
        ? room.players.slice(0, 2)
        : room.players.filter((p) => p.ws);
      if (active.length < 2) {
        sendError(ws, 'Need at least 2 players.');
        return;
      }
      clearAITimer(room);
      room.players = active;
      room.clients = new Map(active.map((p, i) => [p.ws, i]).filter(([sock]) => sock));
      const players = active.map((p, i) => ({ id: i, name: p.name, hand: [], connected: true }));
      const game = new Game(players, (update) => broadcastState(room, update));
      room.game = game;
      broadcastState(room, { type: 'game_started' });
      break;
    }
    case 'play_card': {
      const ctx = getContext(ws, msg.roomCode);
      if (!ctx) return;
      const { room, playerIndex } = ctx;
      if (!room.game) return;
      if (room.game.status !== 'IN_PROGRESS') {
        sendError(ws, 'Wait for the current action to finish.');
        return;
      }
      if (room.game.currentPlayerIndex !== playerIndex) {
        sendError(ws, 'It is not your turn.');
        return;
      }
      const result = room.game.playCard(msg.handIndex);
      if (result.error) {
        sendError(ws, result.error);
        return;
      }
      broadcastState(room, { type: 'card_played' });
      break;
    }
    case 'choose_colour': {
      const ctx = getContext(ws, msg.roomCode);
      if (!ctx) return;
      const { room, playerIndex } = ctx;
      if (!room.game) return;
      if (room.game.status !== 'AWAITING_COLOUR' || room.game.currentPlayerIndex !== playerIndex) {
        sendError(ws, 'You cannot choose a colour now.');
        return;
      }
      if (!COLORS.includes(msg.colour)) {
        sendError(ws, 'Invalid colour.');
        return;
      }
      const result = room.game.chooseColour(msg.colour);
      if (result.error) {
        sendError(ws, result.error);
        return;
      }
      broadcastState(room, { type: 'colour_chosen' });
      break;
    }
    case 'draw_card': {
      const ctx = getContext(ws, msg.roomCode);
      if (!ctx) return;
      const { room, playerIndex } = ctx;
      if (!room.game) return;
      if (room.game.currentPlayerIndex !== playerIndex) {
        sendError(ws, 'It is not your turn.');
        return;
      }
      const result = room.game.drawCardForCurrent();
      if (result.error) {
        sendError(ws, result.error);
        return;
      }
      // Do not send the drawn card to other devices.
      broadcastState(room, { type: 'card_drawn' });
      break;
    }
    case 'play_drawn': {
      const ctx = getContext(ws, msg.roomCode);
      if (!ctx) return;
      const { room, playerIndex } = ctx;
      if (!room.game) return;
      if (room.game.currentPlayerIndex !== playerIndex) {
        sendError(ws, 'It is not your turn.');
        return;
      }
      const result = room.game.playDrawnCard();
      if (result.error) {
        sendError(ws, result.error);
        return;
      }
      broadcastState(room, { type: 'drawn_played' });
      break;
    }
    case 'keep_drawn': {
      const ctx = getContext(ws, msg.roomCode);
      if (!ctx) return;
      const { room, playerIndex } = ctx;
      if (!room.game) return;
      if (room.game.currentPlayerIndex !== playerIndex) {
        sendError(ws, 'It is not your turn.');
        return;
      }
      const result = room.game.keepDrawnCard();
      if (result.error) {
        sendError(ws, result.error);
        return;
      }
      broadcastState(room, { type: 'drawn_kept' });
      break;
    }
    case 'declare_uno': {
      const ctx = getContext(ws, msg.roomCode);
      if (!ctx) return;
      const { room, playerIndex } = ctx;
      if (!room.game) return;
      if (room.game.unoPendingIndex !== playerIndex) {
        sendError(ws, 'There is no UNO declaration pending for you.');
        return;
      }
      const result = room.game.declareUno(playerIndex);
      if (result.error) {
        send(ws, { type: 'uno_declared', result });
        return;
      }
      broadcastState(room, { type: 'uno_declared', playerIndex });
      break;
    }
    case 'catch_uno': {
      const ctx = getContext(ws, msg.roomCode);
      if (!ctx) return;
      const { room, playerIndex } = ctx;
      if (!room.game) return;
      const game = room.game;
      const count = game.players.length;
      const step = game.direction === 'CW' ? 1 : -1;
      let targetIndex = (game.currentPlayerIndex - step + count) % count;
      if (typeof msg.targetIndex === 'number') targetIndex = msg.targetIndex;
      if (targetIndex === playerIndex) {
        sendError(ws, 'You cannot catch yourself.');
        return;
      }
      if (!game.players[targetIndex]) {
        sendError(ws, 'Invalid player.');
        return;
      }
      const result = game.catchUno(targetIndex);
      if (result.error) {
        sendError(ws, result.error);
        return;
      }
      broadcastState(room, { type: 'uno_caught' });
      break;
    }
  }
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`UNO server running on:`);
  console.log(`  http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`  http://${net.address}:${PORT}  (same Wi-Fi / network)`);
      }
    }
  }
});
