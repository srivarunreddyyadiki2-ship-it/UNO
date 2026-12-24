const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const db = require('./db');
const { Game } = require('./gameLogic');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(cors());
app.use(express.json());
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

// WebSocket connections
const rooms = new Map(); // roomCode -> { game, clients: Map<ws, playerIndex> }

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);
      handleWsMessage(ws, msg);
    } catch (e) {
      ws.send(JSON.stringify({ type: 'error', message: e.message }));
    }
  });
  ws.on('close', () => {
    // Remove from rooms
    for (const [code, room] of rooms) {
      if (room.clients.has(ws)) {
        room.clients.delete(ws);
        broadcastRoom(code, { type: 'player_left', playerIndex: room.clients.size });
      }
    }
  });
});

function handleWsMessage(ws, msg) {
  switch (msg.type) {
    case 'create_room': {
      const roomCode = msg.roomCode || Math.random().toString(36).substring(2, 8).toUpperCase();
      const playerNames = (msg.playerNames && Array.isArray(msg.playerNames)) ? msg.playerNames : [];
      rooms.set(roomCode, { game: null, clients: new Map(), playerNames });
      ws.send(JSON.stringify({ type: 'room_created', roomCode }));
      break;
    }
    case 'join_room': {
      const room = rooms.get(msg.roomCode);
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', message: 'Room not found' }));
        return;
      }
      if (room.clients.size >= 4) {
        ws.send(JSON.stringify({ type: 'error', message: 'Room full' }));
        return;
      }
      const playerIndex = room.clients.size;
      room.clients.set(ws, playerIndex);
      if (room.playerNames.length <= playerIndex) {
        room.playerNames.push(msg.playerName || `Player ${playerIndex + 1}`);
      }
      ws.send(JSON.stringify({ type: 'joined', roomCode: msg.roomCode, playerIndex, playerCount: room.clients.size }));
      broadcastRoom(msg.roomCode, { type: 'player_joined', playerIndex, playerName: msg.playerName, playerCount: room.clients.size }, ws);
      break;
    }
    case 'start_game': {
      const room = rooms.get(msg.roomCode);
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', message: 'Room not found' }));
        return;
      }
      let players;
      if (msg.playerNames && Array.isArray(msg.playerNames) && msg.playerNames.length >= 2) {
        players = msg.playerNames.map((name, i) => ({ id: i, name, hand: [] }));
        room.playerNames = msg.playerNames;
      } else if (room.playerNames && room.playerNames.length >= 2) {
        players = room.playerNames.map((name, i) => ({ id: i, name, hand: [] }));
      } else {
        const playerCount = room.clients.size;
        if (playerCount < 2) {
          ws.send(JSON.stringify({ type: 'error', message: 'Need at least 2 players' }));
          return;
        }
        players = [];
        for (let i = 0; i < playerCount; i++) {
          players.push({ id: i, name: (room.playerNames && room.playerNames[i]) ? room.playerNames[i] : `Player ${i + 1}`, hand: [] });
        }
      }
      const game = new Game(players, (update) => broadcastRoom(msg.roomCode, update));
      room.game = game;
      broadcastRoom(msg.roomCode, { type: 'game_started', state: game.getGameState() });
      break;
    }
    case 'play_card': {
      const room = rooms.get(msg.roomCode);
      if (!room || !room.game) return;
      const result = room.game.playCard(msg.handIndex);
      if (result.error) {
        ws.send(JSON.stringify({ type: 'error', message: result.error }));
        return;
      }
      broadcastRoom(msg.roomCode, { type: 'card_played', result, state: room.game.getGameState() });
      break;
    }
    case 'choose_colour': {
      const room = rooms.get(msg.roomCode);
      if (!room || !room.game) return;
      const result = room.game.chooseColour(msg.colour);
      if (result.error) {
        ws.send(JSON.stringify({ type: 'error', message: result.error }));
        return;
      }
      broadcastRoom(msg.roomCode, { type: 'colour_chosen', result, state: room.game.getGameState() });
      break;
    }
    case 'draw_card': {
      const room = rooms.get(msg.roomCode);
      if (!room || !room.game) return;
      const result = room.game.drawCardForCurrent();
      if (result.error) {
        ws.send(JSON.stringify({ type: 'error', message: result.error }));
        return;
      }
      broadcastRoom(msg.roomCode, { type: 'card_drawn', result, state: room.game.getGameState() });
      break;
    }
    case 'play_drawn': {
      const room = rooms.get(msg.roomCode);
      if (!room || !room.game) return;
      const result = room.game.playDrawnCard();
      broadcastRoom(msg.roomCode, { type: 'drawn_played', result, state: room.game.getGameState() });
      break;
    }
    case 'keep_drawn': {
      const room = rooms.get(msg.roomCode);
      if (!room || !room.game) return;
      const result = room.game.keepDrawnCard();
      if (result.error) {
        ws.send(JSON.stringify({ type: 'error', message: result.error }));
        return;
      }
      broadcastRoom(msg.roomCode, { type: 'drawn_kept', result, state: room.game.getGameState() });
      break;
    }
    case 'declare_uno': {
      const room = rooms.get(msg.roomCode);
      if (!room || !room.game) return;
      const playerIndex = room.game.unoPendingIndex >= 0 ? room.game.unoPendingIndex : room.game.currentPlayerIndex;
      const result = room.game.declareUno(playerIndex);
      if (result.error) {
        ws.send(JSON.stringify({ type: 'uno_declared', playerIndex, result }));
        return;
      }
      broadcastRoom(msg.roomCode, { type: 'uno_declared', playerIndex, result, state: room.game.getGameState() });
      break;
    }
    case 'catch_uno': {
      const room = rooms.get(msg.roomCode);
      if (!room || !room.game) return;
      const game = room.game;
      const count = game.players.length;
      const step = game.direction === 'CW' ? 1 : -1;
      let targetIndex = (game.currentPlayerIndex - step + count) % count;
      if (typeof msg.targetIndex === 'number') targetIndex = msg.targetIndex;
      const result = game.catchUno(targetIndex);
      broadcastRoom(msg.roomCode, { type: 'uno_caught', result, state: game.getGameState() });
      break;
    }
  }
}

function broadcastRoom(roomCode, msg, excludeWs = null) {
  const room = rooms.get(roomCode);
  if (!room) return;
  const data = JSON.stringify(msg);
  for (const [client] of room.clients) {
    if (client !== excludeWs && client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  }
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`UNO server running on http://localhost:${PORT}`);
});