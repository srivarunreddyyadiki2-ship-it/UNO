const WebSocket = require('ws');
const http = require('http');

const URL = 'ws://localhost:3000';
const results = [];
function ok(name, cond) {
  if (!cond) throw new Error('FAIL: ' + name);
  results.push(name);
}

function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    ws.inbox = [];
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      try { ws.inbox.push(JSON.parse(data.toString())); } catch (e) { /* ignore */ }
    });
    ws.on('open', () => resolve(ws));
    ws.on('error', reject);
  });
}

function waitFor(ws, pred, ms = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout waiting for message')), ms);
    const check = () => {
      const idx = ws.inbox.findIndex(pred);
      if (idx >= 0) {
        const [m] = ws.inbox.splice(idx, 1);
        clearTimeout(timer);
        resolve(m);
        return true;
      }
      return false;
    };
    if (check()) return;
    const onMsg = () => { if (check()) ws.off('message', onMsg); };
    ws.on('message', onMsg);
  });
}

function send(ws, msg) { ws.send(JSON.stringify(msg)); }

function getHttp(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

(async () => {
  const [a, b, c, d] = await Promise.all([connect(), connect(), connect(), connect()]);

  // Room 1
  send(a, { type: 'create_room', playerName: 'Alice', maxPlayers: 2, roomCode: 'CHATR1' });
  await waitFor(a, (m) => m.type === 'room_created');
  send(b, { type: 'join_room', roomCode: 'CHATR1', playerName: 'Bob' });
  await waitFor(b, (m) => m.type === 'joined');
  await waitFor(a, (m) => m.type === 'lobby_update' && m.players.length === 2);
  send(a, { type: 'start_game', roomCode: 'CHATR1' });
  await waitFor(a, (m) => m.type === 'game_started');
  await waitFor(b, (m) => m.type === 'game_started');

  // Room 2
  send(c, { type: 'create_room', playerName: 'Cara', maxPlayers: 2, roomCode: 'CHATR2' });
  await waitFor(c, (m) => m.type === 'room_created');
  send(d, { type: 'join_room', roomCode: 'CHATR2', playerName: 'Dan' });
  await waitFor(d, (m) => m.type === 'joined');
  await waitFor(c, (m) => m.type === 'lobby_update' && m.players.length === 2);
  send(c, { type: 'start_game', roomCode: 'CHATR2' });
  await waitFor(c, (m) => m.type === 'game_started');
  await waitFor(d, (m) => m.type === 'game_started');

  // Text + emoji, sender spoofing attempt
  send(a, { type: 'chat_message', roomCode: 'CHATR1', playerName: 'FAKE', text: 'Hello Bob 😂' });
  console.log("STEP 1"); const ma = await waitFor(a, (m) => m.type === 'chat_message');
  const mb = await waitFor(b, (m) => m.type === 'chat_message');
  ok('sender gets own message', ma.message.text === 'Hello Bob 😂');
  ok('peer gets message', mb.message.text === 'Hello Bob 😂');
  ok('sender name from server', mb.message.name === 'Alice' && mb.message.from === 0);
  ok('message has id/time', !!mb.message.id && typeof mb.message.ts === 'number');
  await sleep(200);
  ok('other room gets no message', !c.inbox.some((m) => m.type === 'chat_message') && !d.inbox.some((m) => m.type === 'chat_message'));

  // Emoji quick reaction
  send(b, { type: 'chat_message', roomCode: 'CHATR1', text: '🔥' });
  console.log("STEP 2"); const mr = await waitFor(a, (m) => m.type === 'chat_message');
  ok('emoji reaction delivered', mr.message.text === '🔥' && mr.message.name === 'Bob');

  // Validation: empty and too long, and wrong room
  send(a, { type: 'chat_message', roomCode: 'CHATR1', text: '   ' });
  console.log("STEP 3"); const err1 = await waitFor(a, (m) => m.type === 'error');
  ok('empty message rejected', /empty/i.test(err1.message));
  send(a, { type: 'chat_message', roomCode: 'CHATR1', text: 'x'.repeat(501) });
  const err2 = await waitFor(a, (m) => m.type === 'error');
  ok('long message rejected', /long/i.test(err2.message));
  send(c, { type: 'chat_message', roomCode: 'CHATR1', text: 'intruder' });
  const err3 = await waitFor(c, (m) => m.type === 'error');
  ok('cross-room chat rejected', /not in this room/i.test(err3.message));

  // Voice from Bob
  const audio = Buffer.from('OggS-fake-audio-bytes-1234567890');
  send(b, { type: 'chat_voice_meta', roomCode: 'CHATR1', mime: 'audio/webm;codecs=opus', duration: 1500, size: audio.length });
  b.send(audio);
  console.log("STEP 4"); const va = await waitFor(a, (m) => m.type === 'chat_message' && m.message.kind === 'voice');
  const vb = await waitFor(b, (m) => m.type === 'chat_message' && m.message.kind === 'voice');
  ok('voice delivered to peer', va.message.kind === 'voice' && va.message.name === 'Bob');
  ok('voice sender gets echo', vb.message.url && vb.message.duration === 1500);
  ok('voice has url not raw data', typeof va.message.url === 'string' && !va.message.data && !va.message.buffer);
  await sleep(200);
  ok('other room gets no voice', !c.inbox.some((m) => m.type === 'chat_message' && m.message.kind === 'voice'));

  console.log("STEP 5"); const res = await getHttp('http://localhost:3000' + va.message.url);
  ok('voice audio fetch ok', res.status === 200 && res.body.equals(audio));
  ok('voice content type', /audio\/webm/.test(res.headers['content-type'] || ''));
  const range = await new Promise((resolve, reject) => {
    http.get({ host: 'localhost', port: 3000, path: va.message.url, headers: { Range: 'bytes=0-3' } }, (r) => {
      const ch = []; r.on('data', (c) => ch.push(c)); r.on('end', () => resolve({ status: r.statusCode, body: Buffer.concat(ch), headers: r.headers }));
    }).on('error', reject);
  });
  ok('voice range supported', range.status === 206 && range.body.toString() === 'OggS');

  // Oversize voice rejected
  send(a, { type: 'chat_voice_meta', roomCode: 'CHATR1', mime: 'audio/webm', duration: 1000, size: 5 * 1024 * 1024 });
  const err4 = await waitFor(a, (m) => m.type === 'error');
  ok('oversize voice rejected', /large/i.test(err4.message));

  // Disconnect Bob -> Alice still can chat with herself, no crash
  b.close();
  console.log("STEP 6"); const left = await waitFor(a, (m) => m.type === 'player_left');
  ok('player_left still broadcast', left.playerName === 'Bob');
  send(a, { type: 'chat_message', roomCode: 'CHATR1', text: 'still here' });
  const still = await waitFor(a, (m) => m.type === 'chat_message');
  ok('chat works after disconnect', still.message.text === 'still here');
  await sleep(100);

  // AI room chat
  const e = await connect();
  send(e, { type: 'create_ai_room', playerName: 'Solo' });
  const started = await waitFor(e, (m) => m.type === 'game_started');
  console.log("STEP 7"); const aiRoom = started.roomCode;
  send(e, { type: 'chat_message', roomCode: aiRoom, text: 'hi ai' });
  const aiMsg = await waitFor(e, (m) => m.type === 'chat_message');
  ok('ai room chat works', aiMsg.message.text === 'hi ai' && aiMsg.roomCode === aiRoom);

  [a, c, d, e].forEach((w) => { try { w.close(); } catch (err) { /* ignore */ } });
  console.log('CHAT TEST OK:', results.join(', '));
  process.exit(0);
})().catch((e) => {
  console.error('CHAT TEST FAIL:', e.message);
  process.exit(1);
});
