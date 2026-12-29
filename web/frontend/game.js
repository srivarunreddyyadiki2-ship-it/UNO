class UNOGame {
  /**
   * Shows a temporary notification message in the center of the screen.
   * Disappears after 3 seconds automatically.
   */
  showNotification(message) {
    const existing = document.getElementById('uno-notification');
    if (existing) existing.remove();

    const div = document.createElement('div');
    div.id = 'uno-notification';
    div.textContent = message;
    div.style.position = 'fixed';
    div.style.top = '50%';
    div.style.left = '50%';
    div.style.transform = 'translate(-50%, -50%)';
    div.style.background = 'rgba(0, 0, 0, 0.8)';
    div.style.color = 'white';
    div.style.padding = '12px 24px';
    div.style.borderRadius = '8px';
    div.style.fontFamily = 'SansSerif';
    div.style.fontSize = '14px';
    div.style.zIndex = '1000';
    div.style.boxShadow = '0 4px 12px rgba(0,0,0,0.5)';
    div.style.maxWidth = '80%';
    div.style.textAlign = 'center';
    document.body.appendChild(div);

    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.5s';
      setTimeout(() => div.remove(), 500);
    }, 3000);
  }

  constructor() {
    this.socket = null;
    this.mode = '';
    this.playerName = '';
    this.roomCode = '';
    this.playerIndex = -1;
    this.isHost = false;
    this.inLobby = false;
    this.lobbyNames = [];
    this.state = null;
    this.gameOverShown = false;

    // DOM Elements
    this.welcomeScreen = document.getElementById('welcomeScreen');
    this.lobbyScreen = document.getElementById('lobbyScreen');
    this.roomCodeDisplay = document.getElementById('roomCodeDisplay');
    this.lobbyPlayersEl = document.getElementById('lobbyPlayers');
    this.lobbyStatus = document.getElementById('lobbyStatus');
    this.btnStartOnline = document.getElementById('btnStartOnline');
    this.btnLeaveLobby = document.getElementById('btnLeaveLobby');
    this.gameScreen = document.getElementById('gameScreen');
    this.gameOverScreen = document.getElementById('gameOverScreen');
    this.topCardPanel = document.getElementById('topCardPanel');
    this.topCardLabel = document.getElementById('topCardLabel');
    this.turnLabel = document.getElementById('turnLabel');
    this.activeColorLabel = document.getElementById('activeColorLabel');
    this.playerArea = document.getElementById('playerArea');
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
    this.rematchHint = document.getElementById('rematchHint');
    this.colourPicker = document.getElementById('colourPicker');
    this.colourButtons = document.querySelectorAll('.colour-btn');
    this.challengePicker = document.getElementById('challengePicker');
    this.challengeText = document.getElementById('challengeText');
    this.btnAcceptWdf = document.getElementById('btnAcceptWdf');
    this.btnChallengeWdf = document.getElementById('btnChallengeWdf');
    this.shuffleOverlay = document.getElementById('shuffleOverlay');
    this.confettiLayer = document.getElementById('confettiLayer');
    this.dealNextRender = false;
    this.lastTopCardKey = '';

    this.init();
  }

  init() {
    // Welcome screen buttons
    document.getElementById('btnNewGame').addEventListener('click', () => {
      window.location.href = '/setup.html?v=3';
    });
    document.getElementById('btnHowTo').addEventListener('click', () => this.showHowToPlay());
    document.getElementById('btnExit').addEventListener('click', () => window.close());

    // Lobby buttons
    this.btnStartOnline.addEventListener('click', () => {
      if (this.btnStartOnline.disabled) return;
      this.send({ type: 'start_game' });
    });
    this.btnLeaveLobby.addEventListener('click', () => this.goToMainMenu());

    // Game screen buttons
    this.btnUno.addEventListener('click', () => this.declareUno());
    this.btnCatchUno.addEventListener('click', () => this.catchUnoOpponent());
    this.btnMainMenu.addEventListener('click', () => this.goToMainMenu());
    this.btnPlayAgain.addEventListener('click', () => this.playAgain());
    this.btnChangePlayers.addEventListener('click', () => this.changePlayers());
    this.btnMainMenu2.addEventListener('click', () => this.goToMainMenu());
    this.colourButtons.forEach((btn) => {
      btn.addEventListener('click', () => this.chooseColour(btn.dataset.colour));
    });
    this.btnAcceptWdf.addEventListener('click', () => this.acceptWdf());
    this.btnChallengeWdf.addEventListener('click', () => this.challengeWdf());

    // Read the mode: create a room or join one with a code.
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    if (mode === 'create' || mode === 'join') {
      this.mode = mode;
      this.playerName = (params.get('name') || '').trim().slice(0, 20) || 'Player';
      this.roomCode = (params.get('room') || '').trim().toUpperCase();
      if (mode === 'join' && !this.roomCode) {
        this.showNotification('Room code is missing.');
        return;
      }
      this.connectToServer();
    }
  }

  connectToServer(attempt = 1) {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${proto}://${window.location.host}`;
    this.socket = new WebSocket(url);
    let opened = false;
    this.socket.addEventListener('open', () => {
      opened = true;
      if (this.mode === 'create') {
        this.send({ type: 'create_room', playerName: this.playerName });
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
      // Try again a few times before showing an error.
      if (attempt < 3) {
        setTimeout(() => this.connectToServer(attempt + 1), 800);
        return;
      }
      this.showNotification(`Cannot reach the server (${url}). Check that the server is running and the device is on the same Wi-Fi.`);
    });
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
        this.inLobby = true;
        this.showLobby();
        break;
      case 'game_started':
        this.inLobby = false;
        this.gameOverShown = false;
        this.showGameScreen();
        this.startShuffleThenGame(msg.state);
        break;
      case 'card_played':
        this.updateAfterCardPlay(msg.state);
        break;
      case 'card_drawn':
        this.updateAfterDraw(msg.state);
        break;
      case 'colour_chosen':
        this.renderState(msg.state);
        break;
      case 'wdf_accepted': {
        this.renderState(msg.state);
        const name = this.nameFor(msg.state, msg.playerIndex);
        if (msg.auto) {
          this.showNotification(`${name} did not answer the +4 and draws 4 cards.`);
        } else {
          this.showNotification(`${name} accepts the +4 and draws 4 cards.`);
        }
        break;
      }
      case 'wdf_challenged': {
        this.renderState(msg.state);
        const challenger = this.nameFor(msg.state, msg.playerIndex);
        if (msg.challengeSuccess) {
          const wdfName = this.nameFor(msg.state, msg.wdfPlayerIndex);
          this.showNotification(`Challenge successful. ${wdfName} draws 4 cards. ${challenger} plays again.`);
        } else {
          this.showNotification(`Challenge failed. ${challenger} draws 6 cards.`);
        }
        break;
      }
      case 'drawn_played':
      case 'drawn_kept':
      case 'uno_caught':
        this.renderState(msg.state);
        break;
      case 'uno_declared':
        if (msg.result && msg.result.error) {
          this.showNotification(msg.result.error);
        } else if (msg.state) {
          this.renderState(msg.state);
        }
        break;
      case 'uno_penalty':
        this.showNotification(`${msg.playerName} did not say UNO and draws 2 cards.`);
        this.renderState(msg.state);
        break;
      case 'player_left':
        if (msg.playerName) this.showNotification(`${msg.playerName} left the game.`);
        if (msg.state) this.renderState(msg.state);
        break;
      case 'error':
        this.showNotification(msg.message || 'Server error');
        break;
    }
  }

  send(payload) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    const msg = { ...payload };
    if (this.roomCode && !msg.roomCode) msg.roomCode = this.roomCode;
    this.socket.send(JSON.stringify(msg));
  }

  showLobby() {
    this.welcomeScreen.classList.remove('active');
    this.gameOverScreen.classList.remove('active');
    this.gameScreen.classList.remove('active');
    this.lobbyScreen.classList.add('active');
    this.renderLobby();
  }

  renderLobby() {
    this.roomCodeDisplay.textContent = this.roomCode || '------';
    this.lobbyPlayersEl.innerHTML = '';
    this.lobbyNames.forEach((name, i) => {
      const li = document.createElement('li');
      const tags = [];
      if (i === 0) tags.push('host');
      if (i === this.playerIndex) tags.push('you');
      li.textContent = tags.length ? `${name} (${tags.join(', ')})` : name;
      this.lobbyPlayersEl.appendChild(li);
    });
    const canStart = this.isHost && this.lobbyNames.length >= 2;
    this.btnStartOnline.disabled = !canStart;
    if (this.isHost) {
      this.lobbyStatus.textContent = this.lobbyNames.length < 2
        ? 'Waiting for at least one more player.'
        : 'Ready to start.';
    } else {
      this.lobbyStatus.textContent = 'Waiting for the host to start the game.';
    }
  }

  showGameScreen() {
    this.welcomeScreen.classList.remove('active');
    this.lobbyScreen.classList.remove('active');
    this.gameOverScreen.classList.remove('active');
    this.gameScreen.classList.add('active');
  }

  showHowToPlay() {
    this.showNotification('UNO Rules: Match by colour, number, or symbol. Wild cards choose a colour. Wild Draw Four needs no card of the active colour. The next player can accept it or challenge it. First to 0 cards wins.');
  }

  nameFor(state, index) {
    if (!state || !state.players) return 'Player';
    const p = state.players[index];
    return p ? p.name : 'Player';
  }

  goToMainMenu() {
    if (this.socket) {
      try { this.socket.close(); } catch (e) { /* ignore */ }
    }
    window.location.href = '/index.html';
  }

  changePlayers() {
    if (this.socket) {
      try { this.socket.close(); } catch (e) { /* ignore */ }
    }
    window.location.href = '/setup.html?v=3';
  }

  playAgain() {
    if (!this.isHost) {
      this.showNotification('Only the room host can start a new round.');
      return;
    }
    this.send({ type: 'start_game' });
  }

  startShuffleThenGame(state) {
    this.gameOverShown = false;
    if (!this.shuffleOverlay) {
      this.setupGame(state);
      return;
    }
    this.shuffleOverlay.classList.add('active');
    this.handPanel.innerHTML = '';
    this.playerArea.innerHTML = '';
    this.topCardPanel.innerHTML = '';
    this.lastTopCardKey = '';
    this.colourPicker.classList.remove('active');
    setTimeout(() => {
      this.shuffleOverlay.classList.remove('active');
      this.dealNextRender = true;
      this.setupGame(state);
    }, 1500);
  }

  setupGame(state) {
    this.renderState(state);
  }

  renderState(state) {
    if (!state) return;
    this.state = state;
    if (typeof state.yourIndex === 'number') this.playerIndex = state.yourIndex;
    const yourIndex = state.yourIndex;
    const myTurn = state.currentPlayerIndex === yourIndex;

    this.renderPlayers(state);
    this.updateTurnAndColor(state);
    this.renderTopCard(state.topDiscard);
    this.renderHand(state);

    this.btnUno.disabled = !(state.status === 'AWAITING_UNO' && state.unoPendingIndex === yourIndex);
    this.btnCatchUno.disabled = !(state.unoPendingIndex >= 0 && state.unoPendingIndex !== yourIndex);
    this.btnNext.disabled = !(state.status === 'IN_PROGRESS' && myTurn && state.hasDrawn);

    const showColour = state.status === 'AWAITING_COLOUR' && myTurn;
    this.colourPicker.classList.toggle('active', showColour);

    const showChallenge = state.status === 'AWAITING_CHALLENGE' && state.challengeTargetIndex === yourIndex;
    this.challengePicker.classList.toggle('active', showChallenge);
    if (showChallenge && this.challengeText) {
      this.challengeText.textContent = 'Accept and draw 4 cards, or challenge. If the challenge fails, you draw 6 cards.';
    }

    const canAct = state.status === 'IN_PROGRESS' && myTurn;
    this.drawPilePanel.classList.toggle('inactive', !canAct);

    if (state.status === 'ROUND_OVER' && state.winner) {
      this.showGameOver(state.winner.name);
    }
  }

  renderPlayers(state) {
    this.playerArea.innerHTML = '';
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      const playerDiv = document.createElement('div');
      const classes = ['player'];
      if (i === state.currentPlayerIndex) classes.push('current');
      if (i === state.yourIndex) classes.push('you');
      if (p.connected === false) classes.push('offline');
      playerDiv.className = classes.join(' ');
      const nameEl = document.createElement('div');
      nameEl.className = 'player-name';
      nameEl.textContent = `${p.name} (${p.cardCount})${i === state.yourIndex ? ' (you)' : ''}${p.connected === false ? ' - left' : ''}`;
      playerDiv.appendChild(nameEl);
      if (i !== state.yourIndex && p.cardCount > 0) {
        const cardsEl = document.createElement('div');
        cardsEl.className = 'opponent-hand';
        for (let c = 0; c < p.cardCount; c++) {
          const back = document.createElement('div');
          back.className = 'card-back';
          cardsEl.appendChild(back);
        }
        playerDiv.appendChild(cardsEl);
      }
      this.playerArea.appendChild(playerDiv);
    }
  }

  renderHand(state) {
    this.handPanel.innerHTML = '';
    const hand = state.hand || [];
    const myTurn = state.currentPlayerIndex === state.yourIndex;
    const canPlay = state.status === 'IN_PROGRESS' && myTurn;
    hand.forEach((card, index) => {
      const cardDiv = this.createCardElement(card);
      if (this.dealNextRender) {
        cardDiv.classList.add('dealing');
        cardDiv.style.animationDelay = `${index * 90}ms`;
      }
      if (!canPlay) {
        cardDiv.classList.add('inactive-card');
      } else {
        cardDiv.classList.add('can-play');
        cardDiv.addEventListener('click', (e) => {
          const el = e.currentTarget;
          el.classList.add('play-pop');
          setTimeout(() => el.classList.remove('play-pop'), 320);
          this.playCard(index);
        });
      }
      this.handPanel.appendChild(cardDiv);
    });
    this.dealNextRender = false;
  }

  createCardElement(card) {
    const cardDiv = document.createElement('div');
    cardDiv.className = 'card';
    const colors = { RED: 'red', YELLOW: 'yellow', GREEN: 'green', BLUE: 'blue', null: 'gray', undefined: 'gray' };
    const color = colors[card.color] || 'gray';
    cardDiv.style.background = color;
    cardDiv.style.color = color === 'gray' ? 'white' : 'black';
    if (card.type === 'WILD' || card.type === 'WILD_DRAW_FOUR') {
      cardDiv.classList.add('wild-card');
      const dots = document.createElement('div');
      dots.className = 'wild-dots';
      for (const c of ['red', 'yellow', 'green', 'blue']) {
        const dot = document.createElement('span');
        dot.className = `wild-dot ${c}`;
        dots.appendChild(dot);
      }
      cardDiv.appendChild(dots);
      if (card.type === 'WILD_DRAW_FOUR') {
        const label = document.createElement('span');
        label.className = 'wild-label';
        label.textContent = '+4';
        cardDiv.appendChild(label);
      }
      return cardDiv;
    }
    cardDiv.textContent = card.symbol || card.type || '?';
    return cardDiv;
  }

  updateAfterCardPlay(state) {
    this.renderState(state);
  }

  updateAfterDraw(state) {
    this.renderState(state);
  }

  chooseColour(colour) {
    if (!['RED', 'YELLOW', 'GREEN', 'BLUE'].includes(colour)) return;
    if (!this.state || this.state.status !== 'AWAITING_COLOUR' || this.state.currentPlayerIndex !== this.state.yourIndex) return;
    this.colourPicker.classList.remove('active');
    this.send({ type: 'choose_colour', colour });
  }

  updateTurnAndColor(state) {
    const yourIndex = state.yourIndex;
    const current = state.players[state.currentPlayerIndex];
    let label = '';
    if (state.status === 'ROUND_OVER') {
      label = state.winner ? `${state.winner.name} wins!` : 'Game over';
    }
    if (state.status === 'AWAITING_COLOUR' && current) {
      label += state.currentPlayerIndex === yourIndex ? ' - choose a colour' : ` - ${current.name} is choosing a colour`;
    }
    if (state.status === 'AWAITING_CHALLENGE' && state.players[state.challengeTargetIndex]) {
      const target = state.players[state.challengeTargetIndex];
      label += state.challengeTargetIndex === yourIndex
        ? ' - accept the +4 or challenge'
        : ` - waiting for ${target.name} to answer the +4`;
    }
    if (state.status === 'AWAITING_UNO' && state.unoPendingIndex >= 0 && state.players[state.unoPendingIndex]) {
      const p = state.players[state.unoPendingIndex];
      label += state.unoPendingIndex === yourIndex
        ? ' - say UNO within 5 seconds!'
        : ` - ${p.name} must say UNO`;
    }
    this.turnLabel.textContent = label;
    this.turnLabel.style.display = label ? '' : 'none';
    this.activeColorLabel.textContent = state.activeColor ? `Active: ${state.activeColor}` : '';
  }

  renderTopCard(card) {
    if (!card) return;
    const key = `${card.color}-${card.type}-${card.value}-${card.symbol}`;
    this.topCardPanel.innerHTML = '';
    const cardEl = this.createCardElement(card);
    if (key === this.lastTopCardKey) cardEl.style.animation = 'none';
    this.lastTopCardKey = key;
    this.topCardPanel.appendChild(cardEl);
  }

  showGameOver(winnerName) {
    this.btnPlayAgain.disabled = !this.isHost;
    if (this.rematchHint) {
      this.rematchHint.textContent = this.isHost
        ? 'You are the host. Press Play Again to start a new round with the same players.'
        : 'Waiting for the room host to start a new round.';
    }
    if (this.gameOverShown) return;
    this.gameOverShown = true;
    this.gameScreen.classList.remove('active');
    this.lobbyScreen.classList.remove('active');
    this.gameOverWinner.textContent = `${winnerName} wins!`;
    this.gameOverScreen.classList.add('active');
    this.launchConfetti();
  }

  launchConfetti() {
    if (!this.confettiLayer) return;
    this.confettiLayer.innerHTML = '';
    const colours = ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#ffd700', '#ff70a6', '#70d6ff'];
    for (let i = 0; i < 110; i++) {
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

  playCard(handIndex) {
    if (!this.state || this.state.status !== 'IN_PROGRESS') return;
    if (this.state.currentPlayerIndex !== this.state.yourIndex) {
      this.showNotification('Wait for your turn.');
      return;
    }
    this.send({ type: 'play_card', handIndex });
  }

  drawCard() {
    if (!this.state || this.state.status !== 'IN_PROGRESS') return;
    if (this.state.currentPlayerIndex !== this.state.yourIndex) {
      this.showNotification('Wait for your turn.');
      return;
    }
    if (this.state.hasDrawn) {
      this.showNotification('You already drew a card. Play a card or press Next.');
      return;
    }
    this.send({ type: 'draw_card' });
  }

  keepDrawnCard() {
    if (!this.state || this.state.status !== 'IN_PROGRESS' || !this.state.hasDrawn) return;
    if (this.state.currentPlayerIndex !== this.state.yourIndex) return;
    this.send({ type: 'keep_drawn' });
  }

  acceptWdf() {
    if (!this.state || this.state.status !== 'AWAITING_CHALLENGE') return;
    if (this.state.challengeTargetIndex !== this.state.yourIndex) return;
    this.challengePicker.classList.remove('active');
    this.send({ type: 'accept_wdf' });
  }

  challengeWdf() {
    if (!this.state || this.state.status !== 'AWAITING_CHALLENGE') return;
    if (this.state.challengeTargetIndex !== this.state.yourIndex) return;
    this.challengePicker.classList.remove('active');
    this.send({ type: 'challenge_wdf' });
  }

  declareUno() {
    if (!this.state || this.state.status !== 'AWAITING_UNO' || this.state.unoPendingIndex !== this.state.yourIndex) return;
    this.send({ type: 'declare_uno' });
  }

  catchUnoOpponent() {
    if (!this.state || this.state.unoPendingIndex < 0 || this.state.unoPendingIndex === this.state.yourIndex) return;
    this.send({ type: 'catch_uno' });
  }
}

const game = new UNOGame();
