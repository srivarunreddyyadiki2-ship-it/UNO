const WebSocket = require('ws');

const ws = new WebSocket('ws://localhost:3000');
let actions = 0;
let aiStates = 0;
let lastKey = '';
let startedRound = 0;
let finished = false;
let roomCode = '';

function isPlayable(card, activeColor, top) {
  if (!card) return false;
  if (card.type === 'WILD' || card.type === 'WILD_DRAW_FOUR') return true;
  if (card.color && card.color === activeColor) return true;
  if (card.type === 'NUMBER' && top.type === 'NUMBER') return card.value === top.value;
  if (card.type === top.type && card.type !== 'NUMBER') return true;
  return false;
}

function send(msg) {
  if (!msg.roomCode) msg.roomCode = roomCode;
  ws.send(JSON.stringify(msg));
}

ws.on('open', () => {
  send({ type: 'create_ai_room', playerName: 'Tester' });
});

ws.on('message', (raw) => {
  const msg = JSON.parse(raw);
  if (typeof msg.roomCode === 'string') roomCode = msg.roomCode;
  if (msg.type === 'error') {
    console.log('ERROR:', msg.message);
    process.exit(1);
  }
  const s = msg.state;
  if (!s) return;
  if (msg.type === 'game_started') {
    startedRound++;
    console.log(`game_started round ${startedRound}, room=${roomCode}, players:`, s.players.map((p) => `${p.name}(${p.cardCount})`).join(', '));
  }
  if (s.currentPlayerIndex === 1) aiStates++;
  const key = `${msg.type}:${startedRound}:${s.currentPlayerIndex}:${s.status}:${s.players.map((p) => p.cardCount).join(',')}:${s.topDiscard && s.topDiscard.color}:${s.topDiscard && s.topDiscard.type}:${s.pendingDrawCount}`;
  if (key === lastKey) return;
  lastKey = key;
  if (msg.type !== 'game_started') {
    console.log(`${msg.type} -> status=${s.status} current=${s.currentPlayerIndex} counts=${s.players.map((p) => p.cardCount).join(',')} pending=${s.pendingDrawCount}`);
  }

  if (s.status === 'ROUND_OVER' && s.winner) {
    console.log(`Round ${startedRound} winner:`, s.winner.name);
    if (startedRound === 1) {
      send({ type: 'start_game' });
    } else {
      finished = true;
      console.log(`OK actions=${actions} aiStates=${aiStates}`);
      ws.close();
      process.exit(0);
    }
    return;
  }

  const me = s.yourIndex;
  if (s.status === 'AWAITING_UNO' && s.unoPendingIndex === me) {
    send({ type: 'declare_uno' });
    actions++;
  } else if (s.status === 'AWAITING_COLOUR' && s.currentPlayerIndex === me) {
    send({ type: 'choose_colour', colour: 'RED' });
    actions++;
  } else if (s.status === 'IN_PROGRESS' && s.currentPlayerIndex === me) {
    const hand = s.hand;
    let idx = -1;
    for (let i = 0; i < hand.length; i++) {
      const c = hand[i];
      if (s.pendingDrawCount > 0 && c.type !== 'WILD_DRAW_FOUR') continue;
      if (isPlayable(c, s.activeColor, s.topDiscard)) { idx = i; break; }
    }
    if (idx >= 0) {
      send({ type: 'play_card', handIndex: idx });
      actions++;
    } else if (s.pendingDrawCount > 0) {
      send({ type: 'draw_card' });
      actions++;
    } else if (!s.hasDrawn) {
      send({ type: 'draw_card' });
      actions++;
    } else {
      send({ type: 'keep_drawn' });
      actions++;
    }
  }
});

setTimeout(() => {
  if (!finished) {
    console.log(`TIMEOUT actions=${actions} aiStates=${aiStates}`);
    process.exit(1);
  }
}, 90000);
