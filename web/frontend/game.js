const AVATARS = ['🦊', '🐼', '🐯', '🐸', '🦁', '🐺', '🐙', '🦄', '🐲', '🐨', '🦉', '🐻'];
const AVATAR_TONES = ['tone-red', 'tone-yellow', 'tone-green', 'tone-blue', 'tone-purple', 'tone-cyan'];

function avatarInfo(name) {
  let hash = 0;
  const text = String(name || 'Player');
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return {
    emoji: AVATARS[hash % AVATARS.length],
    tone: AVATAR_TONES[(hash >>> 3) % AVATAR_TONES.length]
  };
}

function cardKey(card) {
  if (!card) return '';
  return `${card.color}-${card.type}-${card.value}-${card.symbol}`;
}

// Small sound effects made with the Web Audio API. No audio files are needed.
class SoundFX {
  constructor() {
    this.enabled = true;
    try {
      this.enabled = localStorage.getItem('uno_sound') !== 'off';
    } catch (e) { /* ignore storage errors */ }
    this.ctx = null;
  }

  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      try { this.ctx = new Ctx(); } catch (e) { return; }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    try { localStorage.setItem('uno_sound', this.enabled ? 'on' : 'off'); } catch (e) { /* ignore */ }
    if (typeof saveSettings === 'function') {
      try { const s = getSettings(); s.sfxEnabled = this.enabled; saveSettings(s); } catch (e) { /* ignore */ }
    }
    if (this.enabled) this.unlock();
    return this.enabled;
  }

  tone(freq, duration, opts = {}) {
    if (!this.enabled) return;
    const settingsVolume = (typeof effectiveVolume === 'function') ? effectiveVolume((typeof getSettings === 'function' ? getSettings() : null), 'sfx') : 1;
    if (settingsVolume <= 0) return;
    this.unlock();
    if (!this.ctx) return;
    const { type = 'sine', volume = 0.08, slideTo = null, delay = 0 } = opts;
    const scaledVolume = volume * settingsVolume;
    const start = this.ctx.currentTime + delay;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(scaledVolume, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.03);
    } catch (e) { /* audio is optional */ }
  }

  play(name) {
    if (!this.enabled) return;
    // Honor the notification sounds setting for alert-type cues.
    try {
      const s = (typeof getSettings === 'function') ? getSettings() : null;
      if (s && s.notificationSounds === false && (name === 'turn' || name === 'uno' || name === 'win' || name === 'penalty')) return;
    } catch (e) { /* ignore */ }
    switch (name) {
      case 'deal':
        this.tone(520, 0.05, { type: 'triangle', volume: 0.05 });
        this.tone(580, 0.05, { type: 'triangle', volume: 0.05, delay: 0.07 });
        this.tone(640, 0.05, { type: 'triangle', volume: 0.05, delay: 0.14 });
        break;
      case 'select':
        this.tone(660, 0.07, { type: 'triangle', volume: 0.04, slideTo: 880 });
        break;
      case 'play':
        this.tone(320, 0.14, { type: 'triangle', volume: 0.08, slideTo: 150 });
        break;
      case 'draw':
        this.tone(480, 0.12, { type: 'sine', volume: 0.06, slideTo: 760 });
        break;
      case 'special':
        this.tone(520, 0.08, { type: 'triangle', volume: 0.07 });
        this.tone(660, 0.08, { type: 'triangle', volume: 0.07, delay: 0.08 });
        this.tone(820, 0.1, { type: 'triangle', volume: 0.07, delay: 0.16 });
        break;
      case 'skip':
        this.tone(260, 0.14, { type: 'square', volume: 0.045, slideTo: 150 });
        break;
      case 'penalty':
        this.tone(240, 0.28, { type: 'sawtooth', volume: 0.06, slideTo: 110 });
        this.tone(190, 0.2, { type: 'triangle', volume: 0.06, delay: 0.12 });
        break;
      case 'uno':
        this.tone(660, 0.1, { type: 'sine', volume: 0.08 });
        this.tone(880, 0.1, { type: 'sine', volume: 0.08, delay: 0.1 });
        this.tone(1100, 0.18, { type: 'sine', volume: 0.08, delay: 0.2 });
        break;
      case 'turn':
        this.tone(440, 0.06, { type: 'sine', volume: 0.035 });
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach((f, i) => {
          this.tone(f, 0.22, { type: 'triangle', volume: 0.09, delay: i * 0.12 });
        });
        break;
      default:
        break;
    }
  }
}

class UNOGame {
  constructor() {
    this.socket = null;
    this.mode = '';
    this.playerName = '';
    this.roomCode = '';
    this.playerIndex = -1;
    this.isHost = false;
    this.inLobby = false;
    this.lobbyNames = [];
    this.lobbyMaxPlayers = 4;
    this.maxPlayers = 4;
    this.state = null;
    this.gameOverShown = false;

    // DOM Elements
    this.welcomeScreen = document.getElementById('welcomeScreen');
    this.lobbyScreen = document.getElementById('lobbyScreen');
    this.roomCodeDisplay = document.getElementById('roomCodeDisplay');
    this.lobbyPlayersEl = document.getElementById('lobbyPlayers');
    this.lobbyStatus = document.getElementById('lobbyStatus');
    this.lobbyCount = document.getElementById('lobbyCount');
    this.btnStartOnline = document.getElementById('btnStartOnline');
    this.btnLeaveLobby = document.getElementById('btnLeaveLobby');
    this.btnCopyCode = document.getElementById('btnCopyCode');
    this.btnCopyLink = document.getElementById('btnCopyLink');
    this.shareLinkInput = document.getElementById('shareLinkInput');
    this.gameScreen = document.getElementById('gameScreen');
    this.gameOverScreen = document.getElementById('gameOverScreen');
    this.tableBoard = document.getElementById('tableBoard');
    this.seatTop = document.getElementById('seatTop');
    this.seatLeft = document.getElementById('seatLeft');
    this.seatRight = document.getElementById('seatRight');
    this.topCardPanel = document.getElementById('topCardPanel');
    this.turnLabel = document.getElementById('turnLabel');
    this.activeColorLabel = document.getElementById('activeColorLabel');
    this.activeColorChip = document.getElementById('activeColorChip');
    this.directionLabel = document.getElementById('directionLabel');
    this.chainLabel = document.getElementById('chainLabel');
    this.roomChip = document.getElementById('roomChip');
    this.drawPileCount = document.getElementById('drawPileCount');
    this.yourProfile = document.getElementById('yourProfile');
    this.handHint = document.getElementById('handHint');
    this.handPanel = document.getElementById('handPanel');
    this.actionButtons = document.getElementById('actionButtons');
    this.drawPilePanel = document.getElementById('drawPilePanel');
    this.btnNext = document.getElementById('btnNext');
    this.btnUno = document.getElementById('btnUno');
    this.btnCatchUno = document.getElementById('btnCatchUno');
    this.btnMainMenu = document.getElementById('btnMainMenu');
    this.btnPlayAgain = document.getElementById('btnPlayAgain');
    this.btnChangePlayers = document.getElementById('btnChangePlayers');
    this.btnMainMenu2 = document.getElementById('btnMainMenu2');
    this.gameOverWinner = document.getElementById('gameOverWinner');
    this.winnerAvatar = document.getElementById('winnerAvatar');
    this.winnerStats = document.getElementById('winnerStats');
    this.rematchHint = document.getElementById('rematchHint');
    this.colourPicker = document.getElementById('colourPicker');
    this.colourButtons = document.querySelectorAll('.colour-btn');
    this.shuffleOverlay = document.getElementById('shuffleOverlay');
    this.confettiLayer = document.getElementById('confettiLayer');
    this.fxBanner = document.getElementById('fxBanner');
    this.howToModal = document.getElementById('howToModal');
    this.floatingCardsEl = document.getElementById('floatingCards');

    this.dealNextRender = false;
    this.lastTopCardKey = '';
    this.turnInterval = null;
    this.turnEndsAt = 0;
    this.actionLocked = false;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.sound = new SoundFX();
    this.bannerTimer = null;
    this.floatingTimer = null;
    this.lastDirection = 'CW';
    this.previousStatus = null;
    this.wasMyTurn = false;

    this.chat = new UNOChat(this);

    this.populateFloatingCards();
    this.init();
    window.addEventListener('resize', () => {
      if (this.state && Array.isArray(this.state.hand)) this.renderHand(this.state);
      if (this.chat) this.chat.onResize();
    });
  }

  /* ============================== SETUP ============================== */

  init() {
    // Landing buttons
    document.getElementById('btnNewGame').addEventListener('click', () => {
      this.sound.play('select');
      window.location.href = '/setup.html?v=6';
    });
    document.getElementById('btnHowTo').addEventListener('click', () => this.openHowTo());
    document.getElementById('btnExit').addEventListener('click', () => window.close());
    const btnShareLink = document.getElementById('btnShareLink');
    if (btnShareLink) btnShareLink.addEventListener('click', () => this.copyHomeLink());
    document.getElementById('btnCloseHowTo').addEventListener('click', () => this.closeHowTo());
    document.getElementById('btnHowToPlay').addEventListener('click', () => {
      this.closeHowTo();
      window.location.href = '/setup.html?v=6';
    });
    if (this.howToModal) {
      this.howToModal.addEventListener('click', (e) => {
        if (e.target === this.howToModal) this.closeHowTo();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeHowTo();
    });

    // Sound switches and sound unlock on the first user action
    this.soundToggles = document.querySelectorAll('.sound-toggle');
    // Sync saved sound settings from storage.js at startup
    if (typeof getSettings === 'function') {
      try { this.sound.enabled = !!getSettings().sfxEnabled; } catch (e) { /* ignore */ }
      this.updateSoundButtons();
    }
    this.soundToggles.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.toggle();
        this.updateSoundButtons();
      });
    });
    this.updateSoundButtons();
    const unlock = () => this.sound.unlock();
    document.addEventListener('pointerdown', unlock, { once: true });
    document.addEventListener('keydown', unlock, { once: true });

    // Lobby buttons
    this.btnStartOnline.addEventListener('click', () => {
      if (this.btnStartOnline.disabled) return;
      this.send({ type: 'start_game' });
    });
    this.btnLeaveLobby.addEventListener('click', () => this.goToMainMenu());
    if (this.btnCopyCode) this.btnCopyCode.addEventListener('click', () => this.copyRoomCode());
    if (this.btnCopyLink) this.btnCopyLink.addEventListener('click', () => this.copyShareLink());

    // Game buttons
    this.btnUno.addEventListener('click', () => this.declareUno());
    this.btnCatchUno.addEventListener('click', () => this.catchUnoOpponent());
    this.btnMainMenu.addEventListener('click', () => this.goToMainMenu());
    this.btnPlayAgain.addEventListener('click', () => this.playAgain());
    this.btnChangePlayers.addEventListener('click', () => this.changePlayers());
    this.btnMainMenu2.addEventListener('click', () => this.goToMainMenu());
    this.btnNext.addEventListener('click', () => this.keepDrawnCard());
    this.colourButtons.forEach((btn) => {
      btn.addEventListener('click', () => this.chooseColour(btn.dataset.colour));
    });
    this.drawPilePanel.addEventListener('click', () => this.drawCard());
    this.drawPilePanel.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.drawCard();
      }
    });

    // Read the mode: create a room, join one with a code, or play against the AI.
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    if (mode === 'create' || mode === 'join' || mode === 'ai') {
      this.mode = mode;
      // Use saved profile name if no name in URL
      this.playerName = (params.get('name') || '').trim().slice(0, 20);
      if (!this.playerName) {
        const savedProfile = getProfile();
        this.playerName = savedProfile.name || 'Player';
      }
      this.playerName = this.playerName.slice(0, 20) || 'Player';
      this.roomCode = (params.get('room') || '').trim().toUpperCase();
      if (mode === 'create') {
        const requested = Number(params.get('players'));
        this.maxPlayers = Number.isInteger(requested) ? Math.min(4, Math.max(2, requested)) : 4;
      }
      if (mode === 'join' && !this.roomCode) {
        this.showNotification('Room code is missing.');
        return;
      }
      this.connectToServer();
    }
  }

  updateSoundButtons() {
    this.soundToggles.forEach((btn) => {
      btn.textContent = this.sound.enabled ? '🔊' : '🔇';
      btn.classList.toggle('muted', !this.sound.enabled);
      btn.setAttribute('aria-pressed', String(this.sound.enabled));
    });
  }

  openHowTo() {
    if (this.howToModal) this.howToModal.classList.add('active');
  }

  closeHowTo() {
    if (this.howToModal) this.howToModal.classList.remove('active');
  }

  /* ============================== LANDING DECOR ============================== */

  populateFloatingCards() {
    if (!this.floatingCardsEl) return;
    const cards = [
      { color: 'RED', type: 'NUMBER', value: 7 },
      { color: 'BLUE', type: 'SKIP', value: null },
      { color: 'GREEN', type: 'REVERSE', value: null },
      { color: 'YELLOW', type: 'DRAW_TWO', value: null },
      { color: null, type: 'WILD', value: null },
      { color: null, type: 'WILD_DRAW_FOUR', value: null }
    ];
    cards.forEach((card, i) => {
      const el = this.createCardEl(card);
      el.classList.add('float-card', `float-${i + 1}`);
      this.floatingCardsEl.appendChild(el);
    });
  }

  /* ============================== SOCKET ============================== */

  connectToServer(attempt = 1) {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${proto}://${window.location.host}`;
    this.socket = new WebSocket(url);
    let opened = false;
    this.socket.addEventListener('open', () => {
      opened = true;
      if (this.mode === 'create') {
        this.send({ type: 'create_room', playerName: this.playerName, maxPlayers: this.maxPlayers });
      } else if (this.mode === 'ai') {
        this.send({ type: 'create_ai_room', playerName: this.playerName });
      } else {
        this.send({ type: 'join_room', roomCode: this.roomCode, playerName: this.playerName });
      }
    });
    this.socket.addEventListener('message', (e) => this.handleMessage(e.data));
    this.socket.addEventListener('close', () => {
      if (opened) {
        if (this.inLobby || this.state) {
          this.showNotification('Connection to the server closed.');
        }
        return;
      }
      if (attempt < 3) {
        setTimeout(() => this.connectToServer(attempt + 1), 800);
        return;
      }
      this.showNotification(`Cannot reach the server (${url}). Check that the server is running and the device is on the same Wi-Fi.`);
    });
  }

  send(payload) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    const msg = { ...payload };
    if (this.roomCode && !msg.roomCode) msg.roomCode = this.roomCode;
    this.socket.send(JSON.stringify(msg));
  }

  handleMessage(rawData) {
    let msg;
    try {
      msg = JSON.parse(rawData);
    } catch (e) {
      return;
    }
    if (typeof msg.isHost === 'boolean') this.isHost = msg.isHost;
    if (typeof msg.roomCode === 'string') this.roomCode = msg.roomCode;

    switch (msg.type) {
      case 'room_created':
        this.roomCode = msg.roomCode;
        this.showLobby();
        break;
      case 'joined':
        this.roomCode = msg.roomCode;
        this.playerIndex = msg.playerIndex;
        this.showLobby();
        break;
      case 'lobby_update':
        this.playerIndex = msg.yourIndex;
        this.lobbyNames = msg.players || [];
        this.lobbyMaxPlayers = msg.maxPlayers || this.lobbyMaxPlayers || 4;
        this.inLobby = true;
        this.showLobby();
        break;
      case 'game_started':
        this.inLobby = false;
        this.gameOverShown = false;
        this.showGameScreen();
        this.startShuffleThenGame(msg.state);
        break;
      case 'ai_move':
        this.applyState(msg.state, 'ai_move');
        break;
      case 'card_played': {
        const prev = this.state;
        if (prev && msg.state) {
          const actor = prev.currentPlayerIndex;
          if (actor !== msg.state.yourIndex) {
            const seat = this.getSeatEl(actor);
            if (seat) {
              const target = seat.querySelector('.avatar') || seat;
              this.flyFromRectTo(target.getBoundingClientRect(), this.topCardPanel, null, 320);
            }
          }
        }
        this.sound.play('play');
        this.applyState(msg.state, 'card_played');
        break;
      }
      case 'card_drawn': {
        const prev = this.state;
        if (msg.state) {
          if (prev) {
            for (let i = 0; i < msg.state.players.length; i++) {
              const before = prev.players[i] ? prev.players[i].cardCount : 0;
              const after = msg.state.players[i] ? msg.state.players[i].cardCount : 0;
              if (after > before) {
                const target = i === msg.state.yourIndex ? this.handPanel : this.getSeatEl(i);
                if (target) {
                  const from = this.drawPilePanel.getBoundingClientRect();
                  this.flyFromRectTo(from, target, null, 300);
                }
                this.floatText('+1', this.drawPilePanel, 'float-blue');
              }
            }
          }
          this.sound.play('draw');
        }
        this.applyState(msg.state, 'card_drawn');
        break;
      }
      case 'colour_chosen':
        this.applyState(msg.state, 'colour_chosen');
        break;
      case 'turn_timeout':
        if (msg.state && msg.state.players[msg.playerIndex]) {
          this.showBanner(`${msg.state.players[msg.playerIndex].name} timed out`, 'banner-timeout');
        }
        this.applyState(msg.state, 'turn_timeout');
        break;
      case 'drawn_played':
        this.applyState(msg.state, 'drawn_played');
        break;
      case 'drawn_kept':
        this.applyState(msg.state, 'drawn_kept');
        break;
      case 'uno_caught':
        this.showBanner('CAUGHT! +2 cards', 'banner-penalty');
        this.sound.play('penalty');
        this.applyState(msg.state, 'uno_caught');
        break;
      case 'uno_declared':
        if (msg.result && msg.result.error) {
          this.showNotification(msg.result.error);
          this.actionLocked = false;
        } else if (msg.state) {
          this.showBanner('UNO!', 'banner-uno');
          this.sound.play('uno');
          this.applyState(msg.state, 'uno_declared');
        }
        break;
      case 'uno_penalty':
        if (msg.state && msg.state.players[msg.playerIndex]) {
          this.showBanner(`${msg.state.players[msg.playerIndex].name} forgot UNO! +2 cards`, 'banner-penalty');
        }
        this.sound.play('penalty');
        this.applyState(msg.state, 'uno_penalty');
        break;
      case 'player_left':
        if (msg.playerName) this.showNotification(`${msg.playerName} left the game.`);
        if (msg.playerName && this.chat) this.chat.onPlayerLeft(msg.playerName);
        if (msg.state) this.applyState(msg.state, 'player_left');
        break;
      case 'chat_message':
        if (this.chat) this.chat.onMessage(msg.message);
        break;
      case 'error':
        this.showNotification(msg.message || 'Server error');
        this.actionLocked = false;
        break;
      default:
        break;
    }
  }

  /* ============================== STATE UPDATE ============================== */

  applyState(state, type) {
    if (!state) return;
    const prev = this.state;
    this.state = state;
    this.lastStateType = type;
    this.renderState(state, prev);
    this.handleFx(type, prev, state);
  }

  handleFx(type, prev, state) {
    if (!prev || !state) return;
    const top = state.topDiscard;
    const prevTopKey = cardKey(prev.topDiscard);
    const newTopKey = cardKey(top);
    const topChanged = newTopKey && newTopKey !== prevTopKey;

    if (topChanged && top) {
      if (top.type === 'DRAW_TWO') {
        this.showBanner('+2', 'banner-yellow');
        this.floatText('+2', this.topCardPanel, 'float-yellow');
        this.sound.play('special');
      } else if (top.type === 'SKIP') {
        this.showBanner('SKIPPED', 'banner-skip');
        this.sound.play('skip');
      } else if (top.type === 'REVERSE') {
        this.showBanner('REVERSE', 'banner-blue');
        this.sound.play('special');
      }
    }

    const prevCount = prev.pendingDrawCount || 0;
    const nextCount = state.pendingDrawCount || 0;

    if (nextCount > prevCount) {
      this.showBanner(`+4 CHAIN × ${nextCount}`, 'banner-chain');
      this.floatText('+4', this.topCardPanel, 'float-wild');
      this.sound.play('special');
    } else if (prevCount > 0 && nextCount === 0) {
      let victim = 'Player';
      for (let i = 0; i < state.players.length; i++) {
        const before = prev.players[i] ? prev.players[i].cardCount : 0;
        const after = state.players[i] ? state.players[i].cardCount : 0;
        if (after - before >= prevCount) {
          victim = state.players[i].name;
          break;
        }
      }
      this.showBanner(`${victim} takes ${prevCount} cards`, 'banner-penalty');
      this.sound.play('penalty');
    }

    // UNO prompt started
    if (prev.status !== 'AWAITING_UNO' && state.status === 'AWAITING_UNO' && state.unoPendingIndex >= 0) {
      const p = state.players[state.unoPendingIndex];
      this.showBanner(`${p ? p.name : 'Player'}: one card left!`, 'banner-uno');
      this.sound.play('special');
    }

    // A new round of cards dealt
    if (type === 'drawn_played' || type === 'ai_move') {
      if (top && (top.type === 'DRAW_TWO' || top.type === 'SKIP' || top.type === 'REVERSE')) {
        // handled above by the top-card change check
      }
    }
  }

  /* ============================== LOBBY ============================== */

  showLobby() {
    this.welcomeScreen.classList.remove('active');
    this.gameOverScreen.classList.remove('active');
    this.gameScreen.classList.remove('active');
    this.lobbyScreen.classList.add('active');
    this.renderLobby();
  }

  renderLobby() {
    this.roomCodeDisplay.textContent = this.roomCode || '------';
    if (this.shareLinkInput) {
      const code = this.roomCode || this.roomCodeDisplay.textContent;
      if (code && code !== '------') {
        this.shareLinkInput.value = `${window.location.origin}/index.html?mode=join&room=${code}`;
      } else {
        this.shareLinkInput.value = '';
      }
    }
    const max = this.lobbyMaxPlayers || this.maxPlayers || 4;
    if (this.lobbyCount) this.lobbyCount.textContent = `${this.lobbyNames.length} / ${max} players`;
    this.lobbyPlayersEl.innerHTML = '';
    this.lobbyNames.forEach((name, i) => {
      const li = document.createElement('li');
      li.className = 'profile-card' + (i === this.playerIndex ? ' is-you' : '');
      const info = avatarInfo(name);
      const avatar = document.createElement('div');
      avatar.className = `avatar ${info.tone}`;
      avatar.textContent = info.emoji;
      const meta = document.createElement('div');
      meta.className = 'profile-meta';
      const nameEl = document.createElement('span');
      nameEl.className = 'profile-name';
      nameEl.textContent = name;
      const tags = document.createElement('span');
      tags.className = 'profile-tags';
      if (i === 0) tags.innerHTML += '<span class="tag tag-host">HOST</span>';
      if (i === this.playerIndex) tags.innerHTML += '<span class="tag tag-you">YOU</span>';
      meta.appendChild(nameEl);
      meta.appendChild(tags);
      const ready = document.createElement('span');
      ready.className = 'ready-chip';
      ready.innerHTML = '<i></i> Ready';
      li.appendChild(avatar);
      li.appendChild(meta);
      li.appendChild(ready);
      this.lobbyPlayersEl.appendChild(li);
    });

    const canStart = this.isHost && this.lobbyNames.length >= 2;
    this.btnStartOnline.disabled = !canStart;
    if (this.isHost) {
      if (this.lobbyNames.length < 2) {
        this.lobbyStatus.textContent = 'Waiting for at least one more player.';
      } else if (this.lobbyNames.length < max) {
        this.lobbyStatus.textContent = 'Ready to start. Share the code for more players, or start now.';
      } else {
        this.lobbyStatus.textContent = 'Room is full. Ready to start!';
      }
    } else {
      this.lobbyStatus.textContent = 'Waiting for the host to start the game.';
    }
  }

  async copyHomeLink() {
    const link = window.location.origin;
    try {
      await navigator.clipboard.writeText(link);
      this.showNotification('Link copied. Share it with friends.');
    } catch (e) {
      const input = document.createElement('textarea');
      input.value = link;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      try { document.execCommand('copy'); this.showNotification('Link copied. Share it with friends.'); } catch (err) { this.showNotification(`Link: ${link}`); }
      input.remove();
    }
  }

  async copyRoomCode() {
    const code = this.roomCode || this.roomCodeDisplay.textContent;
    if (!code || code === '------') return;
    try {
      await navigator.clipboard.writeText(code);
      this.showNotification('Room code copied.');
    } catch (e) {
      const input = document.createElement('textarea');
      input.value = code;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      try { document.execCommand('copy'); this.showNotification('Room code copied.'); } catch (err) { this.showNotification(`Room code: ${code}`); }
      input.remove();
    }
  }

  async copyShareLink() {
    const code = this.roomCode || this.roomCodeDisplay.textContent;
    if (!code || code === '------') return;
    const link = `${window.location.origin}/index.html?mode=join&room=${code}`;
    try {
      await navigator.clipboard.writeText(link);
      this.showNotification('Share link copied.');
    } catch (e) {
      const input = document.createElement('textarea');
      input.value = link;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      try { document.execCommand('copy'); this.showNotification('Share link copied.'); } catch (err) { this.showNotification(`Link: ${link}`); }
      input.remove();
    }
    if (this.shareLinkInput) this.shareLinkInput.value = link;
  }

  showGameScreen() {
    this.welcomeScreen.classList.remove('active');
    this.lobbyScreen.classList.remove('active');
    this.gameOverScreen.classList.remove('active');
    this.gameScreen.classList.add('active');
    if (this.roomChip) this.roomChip.textContent = this.roomCode || '------';
    if (this.chat) {
      this.chat.updateHeader();
      if (this.chat.isOpen) this.chat.positionPanel();
    }
  }

  goToMainMenu() {
    this.stopTimers();
    if (this.chat) this.chat.shutdown();
    if (this.socket) {
      try { this.socket.close(); } catch (e) { /* ignore */ }
    }
    window.location.href = '/index.html';
  }

  changePlayers() {
    this.stopTimers();
    if (this.chat) this.chat.shutdown();
    if (this.socket) {
      try { this.socket.close(); } catch (e) { /* ignore */ }
    }
    window.location.href = '/setup.html?v=6';
  }

  playAgain() {
    if (!this.isHost) {
      this.showNotification('Only the room host can start a new round.');
      return;
    }
    this.send({ type: 'start_game' });
  }

  stopTimers() {
    if (this.turnInterval) {
      clearInterval(this.turnInterval);
      this.turnInterval = null;
    }
    if (this.bannerTimer) {
      clearTimeout(this.bannerTimer);
      this.bannerTimer = null;
    }
  }

  /* ============================== GAME RENDER ============================== */

  startShuffleThenGame(state) {
    this.gameOverShown = false;
    this.state = state;
    if (this.reduceMotion || !this.shuffleOverlay) {
      this.dealNextRender = true;
      this.renderState(state);
      this.sound.play('deal');
      return;
    }
    this.shuffleOverlay.classList.add('active');
    this.handPanel.innerHTML = '';
    this.yourProfile.innerHTML = '';
    this.seatTop.innerHTML = '';
    this.seatLeft.innerHTML = '';
    this.seatRight.innerHTML = '';
    this.topCardPanel.innerHTML = '';
    this.lastTopCardKey = '';
    this.colourPicker.classList.remove('active');
    this.sound.play('deal');
    setTimeout(() => {
      this.shuffleOverlay.classList.remove('active');
      this.dealNextRender = true;
      this.renderState(state);
      this.sound.play('deal');
    }, 1500);
  }

  renderState(state, prev = null) {
    if (!state) return;
    this.state = state;
    if (typeof state.yourIndex === 'number') this.playerIndex = state.yourIndex;
    const yourIndex = state.yourIndex;
    const myTurn = state.currentPlayerIndex === yourIndex;

    this.renderSeats(state);
    this.startTurnCountdown(state);
    this.renderTopCard(state.topDiscard);

    this.btnUno.disabled = !(state.status === 'AWAITING_UNO' && state.unoPendingIndex === yourIndex);
    this.btnCatchUno.disabled = !(state.unoPendingIndex >= 0 && state.unoPendingIndex !== yourIndex);
    this.btnNext.disabled = !(state.status === 'IN_PROGRESS' && myTurn && state.hasDrawn);

    const showColour = state.status === 'AWAITING_COLOUR' && myTurn;
    this.colourPicker.classList.toggle('active', showColour);

    const canAct = state.status === 'IN_PROGRESS' && myTurn;
    this.drawPilePanel.classList.toggle('inactive', !canAct);
    this.drawPilePanel.setAttribute('aria-disabled', String(!canAct));

    if (this.roomChip) this.roomChip.textContent = this.roomCode || '------';
    if (this.activeColorChip) {
      this.activeColorChip.textContent = state.activeColor || '-';
      this.activeColorChip.className = state.activeColor ? `colour-text-${state.activeColor.toLowerCase()}` : '';
    }

    if (this.handHint) {
      if (state.status === 'AWAITING_UNO' && state.unoPendingIndex === yourIndex) {
        this.handHint.textContent = 'You have one card. Press UNO! now.';
      } else if (state.status === 'AWAITING_COLOUR' && myTurn) {
        this.handHint.textContent = 'Pick the active colour for your wild card.';
      } else if (myTurn && state.status === 'IN_PROGRESS') {
        if (state.hasDrawn) this.handHint.textContent = 'Play a playable card, or press Keep & Next.';
        else if (state.pendingDrawCount > 0) this.handHint.textContent = 'Play a +4, or click the draw pile to take the chain.';
        else this.handHint.textContent = 'Your turn — play a matching card or draw.';
      } else if (state.players[state.currentPlayerIndex]) {
        this.handHint.textContent = `Waiting for ${state.players[state.currentPlayerIndex].name}...`;
      } else {
        this.handHint.textContent = '';
      }
    }

    // Render hand after the hint text so the card fit uses the final panel width.
    this.renderHand(state);

    // My turn sound cue
    const nowMyTurn = state.status === 'IN_PROGRESS' && myTurn;
    if (nowMyTurn && !this.wasMyTurn) this.sound.play('turn');
    this.wasMyTurn = nowMyTurn;

    if (state.status === 'ROUND_OVER' && state.winner) {
      // Record game result into guest profile
      const winnerName = (state && state.winner && state.winner.name) ? state.winner.name : '';
      const playerNames = (state && Array.isArray(state.players)) ? state.players.map((p) => (p && p.name) ? p.name : '') : [];
      try { recordGameResult(winnerName, this.playerName, playerNames); } catch (e) { /* ignore */ }
      this.showGameOver(state.winner.name, state);
    }
  }

  renderSeats(state) {
    const zones = { top: this.seatTop, left: this.seatLeft, right: this.seatRight };
    Object.values(zones).forEach((z) => { if (z) z.innerHTML = ''; });
    const n = state.players.length;
    const you = state.yourIndex;
    const others = [];
    for (let d = 1; d < n; d++) others.push((you + d) % n);
    const positions = n === 4 ? ['top', 'left', 'right'] : n === 3 ? ['left', 'right'] : ['top'];
    others.forEach((idx, k) => {
      const zone = zones[positions[k]];
      if (!zone) return;
      zone.appendChild(this.buildProfile(state, idx, false));
    });
    if (this.tableBoard) this.tableBoard.dataset.count = String(n);
    if (this.yourProfile) {
      this.yourProfile.innerHTML = '';
      this.yourProfile.appendChild(this.buildProfile(state, you, true));
    }
    if (this.chat) this.chat.updateHeader(state.players);
  }

  buildProfile(state, idx, isYou) {
    const p = state.players[idx];
    const info = avatarInfo(p.name);
    const div = document.createElement('div');
    const classes = ['player', 'profile'];
    if (idx === state.currentPlayerIndex) classes.push('current');
    if (isYou) classes.push('you');
    if (p.connected === false) classes.push('offline');
    div.className = classes.join(' ');
    div.dataset.playerIndex = idx;

    const avatar = document.createElement('div');
    avatar.className = `avatar ${info.tone}`;
    avatar.textContent = info.emoji;
    if (idx === state.currentPlayerIndex) {
      const ring = document.createElement('span');
      ring.className = 'avatar-ring';
      avatar.appendChild(ring);
    }

    const meta = document.createElement('div');
    meta.className = 'player-meta';
    const nameEl = document.createElement('span');
    nameEl.className = 'player-name';
    nameEl.textContent = `${p.name}${isYou ? ' (you)' : ''}`;
    const countEl = document.createElement('span');
    countEl.className = 'card-count';
    countEl.textContent = `${p.cardCount} ${p.cardCount === 1 ? 'card' : 'cards'}`;
    meta.appendChild(nameEl);
    meta.appendChild(countEl);

    const main = document.createElement('div');
    main.className = 'profile-main';
    main.appendChild(avatar);
    main.appendChild(meta);
    div.appendChild(main);

    let cardsEl = null;
    if (!isYou && p.cardCount > 0) {
      cardsEl = document.createElement('div');
      cardsEl.className = 'opponent-hand';
      for (let c = 0; c < p.cardCount; c++) {
        const back = document.createElement('div');
        back.className = 'card-back mini';
        cardsEl.appendChild(back);
      }
    }

    const chips = document.createElement('div');
    chips.className = 'profile-chips';
    if (p.cardCount === 1) {
      const uno = document.createElement('span');
      uno.className = 'uno-chip' + (state.unoPendingIndex === idx ? ' pending' : '');
      uno.textContent = 'UNO';
      chips.appendChild(uno);
    }
    if (p.connected === false) {
      const off = document.createElement('span');
      off.className = 'offline-chip';
      off.textContent = 'Left';
      chips.appendChild(off);
    }
    if (chips.children.length) div.appendChild(chips);

    // Circular turn timer is shown beside my profile only on my turn.
    if (isYou) {
      const timer = document.createElement('div');
      timer.className = 'turn-timer';
      timer.dataset.playerIndex = idx;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'timer-ring');
      svg.setAttribute('viewBox', '0 0 36 36');
      const bgCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      bgCircle.setAttribute('class', 'timer-bg');
      bgCircle.setAttribute('cx', '18');
      bgCircle.setAttribute('cy', '18');
      bgCircle.setAttribute('r', '16');
      const progressCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      progressCircle.setAttribute('class', 'timer-progress');
      progressCircle.setAttribute('cx', '18');
      progressCircle.setAttribute('cy', '18');
      progressCircle.setAttribute('r', '16');
      svg.appendChild(bgCircle);
      svg.appendChild(progressCircle);
      timer.appendChild(svg);
      const text = document.createElement('span');
      text.className = 'timer-text';
      timer.appendChild(text);
      if (idx === state.currentPlayerIndex && state.status === 'IN_PROGRESS') {
        timer.classList.add('visible');
        timer.classList.add('my-turn');
      }
      div.appendChild(timer);
    }

    if (isYou) return div;

    // Opponent cards sit outside the profile box, like my hand sits outside my profile.
    const wrap = document.createElement('div');
    wrap.className = 'player-seat';
    wrap.appendChild(div);
    if (cardsEl) wrap.appendChild(cardsEl);
    return wrap;
  }

  renderHand(state) {
    this.handPanel.innerHTML = '';
    const hand = state.hand || [];
    const myTurn = state.currentPlayerIndex === state.yourIndex;
    const canPlay = state.status === 'IN_PROGRESS' && myTurn;
    const cardEls = [];
    hand.forEach((card, index) => {
      const cardEl = this.createCardEl(card);
      if (this.dealNextRender) {
        cardEl.classList.add('dealing');
        cardEl.style.animationDelay = `${index * 70}ms`;
      }
      cardEl.dataset.handIndex = index;
      const playable = canPlay && this.isCardPlayable(card, state);
      if (!playable) {
        cardEl.classList.add('inactive-card');
        cardEl.setAttribute('aria-disabled', 'true');
      } else {
        cardEl.classList.add('can-play');
        cardEl.setAttribute('tabindex', '0');
        cardEl.setAttribute('role', 'button');
        cardEl.setAttribute('aria-label', `Play ${card.color || 'Wild'} ${card.type}`);
        const activate = () => this.playCard(index);
        cardEl.addEventListener('click', activate);
        cardEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            activate();
          }
        });
      }
      this.handPanel.appendChild(cardEl);
      cardEls.push(cardEl);
    });
    this.dealNextRender = false;
    this.layoutHand(cardEls);
  }

  layoutHand(cardEls) {
    if (!cardEls || !cardEls.length) {
      this.handPanel.style.gap = '';
      this.handPanel.style.minHeight = '';
      this.handPanel.classList.remove('scrollable');
      this.handPanel.classList.add('centered');
      return;
    }
    const n = cardEls.length;
    const baseW = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--card-w')) || 88;
    const minW = 16;
    const panelW = this.handPanel.clientWidth || (window.innerWidth - 24);
    const avail = Math.max(120, panelW - 8);
    const minGap = avail < 420 ? 4 : 8;
    let gap = 10;
    let cardW = baseW;
    if (n * baseW + (n - 1) * gap > avail) {
      gap = minGap;
      cardW = Math.floor((avail - (n - 1) * gap) / n);
      cardW = Math.max(minW, Math.min(baseW, cardW));
    }
    const h = Math.round(cardW * 1.5);
    // Share the fitted hand card size so opponent card backs stay the same size.
    document.documentElement.style.setProperty('--hand-card-w', `${cardW}px`);
    document.documentElement.style.setProperty('--hand-card-h', `${h}px`);
    cardEls.forEach((el) => {
      el.style.setProperty('--card-w', `${cardW}px`);
      el.style.setProperty('--card-h', `${h}px`);
    });
    this.handPanel.style.gap = `${gap}px`;
    this.handPanel.style.minHeight = `${h + 18}px`;
    this.handPanel.classList.add('centered');
    this.handPanel.classList.remove('scrollable');
  }

  isCardPlayable(card, state) {
    if (!card || state.status !== 'IN_PROGRESS') return false;
    if (state.pendingDrawCount > 0) return card.type === 'WILD_DRAW_FOUR';
    const top = state.topDiscard;
    if (card.type === 'WILD' || card.type === 'WILD_DRAW_FOUR') return true;
    if (!top) return false;
    if (card.color && card.color === state.activeColor) return true;
    if (card.type === 'NUMBER' && top.type === 'NUMBER') return card.value === top.value;
    return card.type === top.type && card.type !== 'NUMBER';
  }

  createCardEl(card) {
    const el = document.createElement('div');
    const colour = card.color ? String(card.color).toLowerCase() : 'wild';
    const isWildCard = card.type === 'WILD' || card.type === 'WILD_DRAW_FOUR';
    el.className = `card color-${colour}`;
    if (card.type === 'WILD') el.classList.add('type-wild');
    if (card.type === 'WILD_DRAW_FOUR') el.classList.add('type-wild4');

    let cornerText = '';
    let centerText = '';
    let caption = '';
    if (card.type === 'NUMBER') {
      cornerText = String(card.value);
      centerText = String(card.value);
    } else if (card.type === 'SKIP') {
      cornerText = '⊘';
      centerText = '⊘';
      caption = 'SKIP';
    } else if (card.type === 'REVERSE') {
      cornerText = '↻';
      centerText = '↻';
      caption = 'REVERSE';
    } else if (card.type === 'DRAW_TWO') {
      cornerText = '+2';
      centerText = '+2';
      caption = 'DRAW 2';
    } else if (card.type === 'WILD') {
      cornerText = 'W';
      caption = 'WILD';
    } else if (card.type === 'WILD_DRAW_FOUR') {
      cornerText = '+4';
      centerText = '+4';
      caption = 'DRAW 4';
    }

    const cornerTop = document.createElement('span');
    cornerTop.className = 'card-corner corner-top';
    cornerTop.textContent = cornerText;
    const cornerBottom = document.createElement('span');
    cornerBottom.className = 'card-corner corner-bottom';
    cornerBottom.textContent = cornerText;

    const center = document.createElement('div');
    center.className = 'card-center';
    const oval = document.createElement('div');
    oval.className = isWildCard ? 'card-oval wild-oval' : 'card-oval';
    if (isWildCard) {
      const dots = document.createElement('div');
      dots.className = 'wild-dots';
      ['red', 'blue', 'green', 'yellow'].forEach((c) => {
        const dot = document.createElement('span');
        dot.className = `wild-dot wd-${c}`;
        dots.appendChild(dot);
      });
      oval.appendChild(dots);
      if (card.type === 'WILD_DRAW_FOUR') {
        const four = document.createElement('span');
        four.className = 'wild-four';
        four.textContent = '+4';
        oval.appendChild(four);
      }
      if (card.type === 'WILD') {
        const star = document.createElement('span');
        star.className = 'wild-star';
        star.textContent = '★';
        oval.appendChild(star);
      }
    } else {
      const symbol = document.createElement('span');
      symbol.className = 'card-symbol';
      symbol.textContent = centerText;
      oval.appendChild(symbol);
    }
    center.appendChild(oval);
    if (caption) {
      const cap = document.createElement('span');
      cap.className = 'card-caption';
      cap.textContent = caption;
      center.appendChild(cap);
    }

    const gloss = document.createElement('span');
    gloss.className = 'card-gloss';
    gloss.setAttribute('aria-hidden', 'true');

    el.appendChild(cornerTop);
    el.appendChild(center);
    el.appendChild(cornerBottom);
    el.appendChild(gloss);
    return el;
  }

  renderTopCard(card) {
    if (!card) return;
    const key = cardKey(card);
    this.topCardPanel.innerHTML = '';
    const cardEl = this.createCardEl(card);
    if (key === this.lastTopCardKey) {
      cardEl.classList.add('no-anim');
    } else if (this.lastStateType === 'card_played' || this.lastStateType === 'drawn_played') {
      cardEl.classList.add('slam');
    }
    this.lastTopCardKey = key;
    this.topCardPanel.appendChild(cardEl);
  }

  startTurnCountdown(state) {
    if (this.turnInterval) {
      clearInterval(this.turnInterval);
      this.turnInterval = null;
    }
    this.turnEndsAt = (state.status === 'IN_PROGRESS' && state.turnSecondsLeft > 0)
      ? Date.now() + state.turnSecondsLeft * 1000
      : 0;
    this.updateTurnAndColor();
    if (this.turnEndsAt) {
      this.turnInterval = setInterval(() => this.updateTurnAndColor(), 250);
    }
  }

  updateTurnAndColor() {
    const state = this.state;
    if (!state) return;
    const yourIndex = state.yourIndex;
    const current = state.players[state.currentPlayerIndex];
    let label = '';
    let urgent = false;
    if (state.status === 'ROUND_OVER') {
      label = state.winner ? `${state.winner.name} wins!` : 'Game over';
    } else if (state.status === 'IN_PROGRESS' && current) {
      const secs = this.turnEndsAt ? Math.max(0, Math.ceil((this.turnEndsAt - Date.now()) / 1000)) : 0;
      urgent = this.turnEndsAt > 0 && secs <= 5;
      const who = state.currentPlayerIndex === yourIndex ? 'Your turn' : `${current.name}'s turn`;
      label = `${who} · ${secs}s`;
    } else if (state.status === 'AWAITING_COLOUR' && current) {
      label = state.currentPlayerIndex === yourIndex ? 'Choose a colour' : `${current.name} is choosing a colour`;
    } else if (state.status === 'AWAITING_UNO' && state.unoPendingIndex >= 0) {
      const p = state.players[state.unoPendingIndex];
      label = state.unoPendingIndex === yourIndex ? 'Call UNO now!' : `${p ? p.name : 'Player'} must call UNO`;
    }
    this.turnLabel.textContent = label;
    this.turnLabel.style.display = label ? '' : 'none';
    this.turnLabel.classList.toggle('your-turn', state.status === 'IN_PROGRESS' && state.currentPlayerIndex === yourIndex);
    this.turnLabel.classList.toggle('urgent', urgent);

    if (state.activeColor) {
      const colour = state.activeColor;
      const safe = ['RED', 'YELLOW', 'GREEN', 'BLUE'].includes(colour) ? colour.toLowerCase() : '';
      this.activeColorLabel.innerHTML = safe
        ? `<span class="color-dot dot-${safe}"></span>Active: ${colour}`
        : `Active: ${colour}`;
      this.activeColorLabel.dataset.color = safe;
    } else {
      this.activeColorLabel.textContent = 'Active: -';
    }

    if (this.directionLabel) {
      const dir = state.direction === 'CCW' ? '↺ Counter-clockwise' : '↻ Clockwise';
      this.directionLabel.textContent = dir;
      if (state.direction !== this.lastDirection) {
        this.directionLabel.classList.remove('flip');
        void this.directionLabel.offsetWidth;
        this.directionLabel.classList.add('flip');
        this.lastDirection = state.direction;
      }
    }

    if (this.chainLabel) {
      const pending = state.pendingDrawCount || 0;
      this.chainLabel.textContent = pending > 0 ? `+4 chain: ${pending} cards` : '';
      this.chainLabel.classList.toggle('active', pending > 0);
    }

    if (this.drawPileCount) {
      const canAct = state.status === 'IN_PROGRESS' && state.currentPlayerIndex === yourIndex;
      this.drawPileCount.textContent = canAct
        ? (state.pendingDrawCount > 0 ? 'Click to take the chain' : (state.hasDrawn ? 'Already drew this turn' : 'Click to draw'))
        : '';
    }

    // Update the circular turn timer (only shown on my turn).
    const timers = document.querySelectorAll('.turn-timer');
    const circumference = 2 * Math.PI * 16;
    timers.forEach((timer) => {
      const playerIdx = parseInt(timer.dataset.playerIndex);
      if (playerIdx === yourIndex && playerIdx === state.currentPlayerIndex && state.status === 'IN_PROGRESS' && this.turnEndsAt) {
        timer.classList.add('visible');
        timer.classList.add('my-turn');
        const secs = Math.max(0, (this.turnEndsAt - Date.now()) / 1000);
        const total = state.turnSecondsLeft || 20;
        const progress = Math.min(1, secs / total);
        const offset = circumference * (1 - progress);
        const progressCircle = timer.querySelector('.timer-progress');
        if (progressCircle) {
          progressCircle.style.strokeDashoffset = offset;
        }
        const text = timer.querySelector('.timer-text');
        if (text) {
          text.textContent = Math.ceil(secs);
        }
      } else {
        timer.classList.remove('visible');
        timer.classList.remove('my-turn');
      }
    });
  }

  /* ============================== ANIMATIONS & EFFECTS ============================== */

  showBanner(text, kind = '') {
    if (!this.fxBanner) return;
    this.fxBanner.textContent = text;
    this.fxBanner.className = 'fx-banner';
    void this.fxBanner.offsetWidth;
    this.fxBanner.className = `fx-banner show ${kind}`;
    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => {
      if (this.fxBanner) this.fxBanner.classList.remove('show');
    }, 1300);
  }

  floatText(text, targetEl, colourClass = '') {
    if (!targetEl || this.reduceMotion) return;
    const rect = targetEl.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = `float-pop ${colourClass}`;
    el.textContent = text;
    el.style.left = `${rect.left + rect.width / 2}px`;
    el.style.top = `${rect.top + rect.height / 2}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  flyFromRectTo(fromRect, toEl, card, duration = 320) {
    if (this.reduceMotion || !toEl || !fromRect || !fromRect.width) return;
    const toRect = toEl.getBoundingClientRect();
    if (!toRect.width) return;
    const ghost = card ? this.createCardEl(card) : document.createElement('div');
    if (!card) {
      ghost.className = 'card-back flying-back';
      const logo = document.createElement('span');
      logo.textContent = 'UNO';
      ghost.appendChild(logo);
    }
    ghost.classList.add('flying-card');
    ghost.style.position = 'fixed';
    ghost.style.left = `${fromRect.left}px`;
    ghost.style.top = `${fromRect.top}px`;
    ghost.style.width = `${fromRect.width}px`;
    ghost.style.height = `${fromRect.height}px`;
    ghost.style.margin = '0';
    ghost.style.zIndex = '450';
    ghost.style.pointerEvents = 'none';
    ghost.style.setProperty('--card-w', `${fromRect.width}px`);
    ghost.style.setProperty('--card-h', `${fromRect.height}px`);
    ghost.style.transition = `transform ${duration}ms cubic-bezier(.22,.8,.3,1), opacity ${duration}ms ease`;
    document.body.appendChild(ghost);
    const dx = toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2);
    const dy = toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2);
    const scale = Math.max(0.3, Math.min(1.6, toRect.width / fromRect.width));
    requestAnimationFrame(() => {
      ghost.style.transform = `translate(${dx}px, ${dy}px) scale(${scale}) rotate(${card ? -8 : 12}deg)`;
      ghost.style.opacity = '0.2';
    });
    setTimeout(() => ghost.remove(), duration + 80);
  }

  getSeatEl(index) {
    return document.querySelector(`.player[data-player-index="${index}"]`);
  }

  showGameOver(winnerName, state) {
    this.btnPlayAgain.disabled = !this.isHost;
    if (this.rematchHint) {
      this.rematchHint.textContent = this.isHost
        ? 'You are the host. Press Play Again to start a new round with the same players.'
        : 'Waiting for the room host to start a new round.';
    }
    if (this.gameOverShown) return;
    this.gameOverShown = true;
    this.stopTimers();
    this.gameScreen.classList.remove('active');
    this.lobbyScreen.classList.remove('active');
    this.colourPicker.classList.remove('active');
    if (this.winnerAvatar) {
      const info = avatarInfo(winnerName);
      this.winnerAvatar.textContent = info.emoji;
      this.winnerAvatar.className = `winner-avatar ${info.tone}`;
    }
    this.gameOverWinner.textContent = `${winnerName} wins!`;
    if (this.winnerStats) {
      const playerCount = state && state.players ? state.players.length : 0;
      this.winnerStats.textContent = `${playerCount} players · Room ${this.roomCode || '------'}`;
    }
    this.gameOverScreen.classList.add('active');
    this.sound.play('win');
    this.launchConfetti();
  }

  launchConfetti() {
    if (!this.confettiLayer || this.reduceMotion) return;
    this.confettiLayer.innerHTML = '';
    const colours = ['#ff3b4e', '#ffd23f', '#2fe08a', '#3aa0ff', '#ffd76a', '#ff70a6', '#70d6ff'];
    for (let i = 0; i < 140; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = colours[Math.floor(Math.random() * colours.length)];
      piece.style.animationDuration = `${2.2 + Math.random() * 2.2}s`;
      piece.style.animationDelay = `${Math.random() * 1.5}s`;
      const size = 6 + Math.random() * 10;
      piece.style.width = `${size}px`;
      piece.style.height = `${size * (1 + Math.random())}px`;
      if (Math.random() > 0.6) piece.style.borderRadius = '50%';
      this.confettiLayer.appendChild(piece);
    }
    for (let i = 0; i < 8; i++) {
      const burst = document.createElement('div');
      burst.className = 'firework';
      burst.style.left = `${10 + Math.random() * 80}%`;
      burst.style.top = `${10 + Math.random() * 50}%`;
      burst.style.background = colours[Math.floor(Math.random() * colours.length)];
      burst.style.animationDelay = `${Math.random() * 1.2}s`;
      burst.style.boxShadow = `0 0 30px 10px ${burst.style.background}`;
      this.confettiLayer.appendChild(burst);
    }
    setTimeout(() => {
      if (this.confettiLayer) this.confettiLayer.innerHTML = '';
    }, 7000);
  }

  /* ============================== ACTIONS ============================== */

  playCard(handIndex) {
    if (!this.state || this.state.status !== 'IN_PROGRESS') return;
    if (this.state.currentPlayerIndex !== this.state.yourIndex) {
      this.showNotification('Wait for your turn.');
      return;
    }
    if (this.actionLocked) return;
    const card = this.state.hand[handIndex];
    if (!card || !this.isCardPlayable(card, this.state)) {
      this.showNotification('This card does not match the active colour or the top card.');
      return;
    }
    const cardEl = this.handPanel.children[handIndex];
    if (cardEl) {
      const rect = cardEl.getBoundingClientRect();
      cardEl.classList.add('picked');
      this.flyFromRectTo(rect, this.topCardPanel, card, 300);
    }
    this.sound.play('select');
    this.actionLocked = true;
    setTimeout(() => { this.actionLocked = false; }, 350);
    this.send({ type: 'play_card', handIndex });
  }

  drawCard() {
    if (!this.state || this.state.status !== 'IN_PROGRESS') return;
    if (this.state.currentPlayerIndex !== this.state.yourIndex) {
      this.showNotification('Wait for your turn.');
      return;
    }
    if (this.state.hasDrawn && !(this.state.pendingDrawCount > 0)) {
      this.showNotification('You already drew a card. Play a card or press Next.');
      return;
    }
    this.sound.play('draw');
    this.send({ type: 'draw_card' });
  }

  keepDrawnCard() {
    if (!this.state || this.state.status !== 'IN_PROGRESS' || !this.state.hasDrawn) return;
    if (this.state.currentPlayerIndex !== this.state.yourIndex) return;
    this.send({ type: 'keep_drawn' });
  }

  chooseColour(colour) {
    if (!['RED', 'YELLOW', 'GREEN', 'BLUE'].includes(colour)) return;
    if (!this.state || this.state.status !== 'AWAITING_COLOUR' || this.state.currentPlayerIndex !== this.state.yourIndex) return;
    if (this.colourPicker) this.colourPicker.classList.remove('active');
    this.sound.play('special');
    this.send({ type: 'choose_colour', colour });
  }

  declareUno() {
    if (!this.state || this.state.status !== 'AWAITING_UNO' || this.state.unoPendingIndex !== this.state.yourIndex) return;
    this.send({ type: 'declare_uno' });
  }

  catchUnoOpponent() {
    if (!this.state || this.state.unoPendingIndex < 0 || this.state.unoPendingIndex === this.state.yourIndex) return;
    this.send({ type: 'catch_uno' });
  }

  /* ============================== NOTIFICATIONS ============================== */

  showNotification(message) {
    const existing = document.getElementById('uno-notification');
    if (existing) existing.remove();
    const div = document.createElement('div');
    div.id = 'uno-notification';
    div.className = 'toast';
    div.textContent = message;
    document.body.appendChild(div);
    this.sound.play('select');
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.5s';
      setTimeout(() => div.remove(), 500);
    }, 3000);
  }
}

const game = new UNOGame();
