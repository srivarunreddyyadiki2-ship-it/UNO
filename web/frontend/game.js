class UNOGame {
  /**
   * Shows a temporary notification message in the center of the screen.
   * Disappears after 3 seconds automatically.
   */
  showNotification(message) {
    // Remove any existing notification first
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

    // Auto-remove after 3 seconds
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.5s';
      setTimeout(() => div.remove(), 500);
    }, 3000);
  }
  constructor() {
    this.socket = null;
    this.playerName = '';
    this.roomCode = '';
    this.playerIndex = -1;
    this.state = null;
    
    // DOM Elements
    this.welcomeScreen = document.getElementById('welcomeScreen');
    this.playerNames = [];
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
    this.colourPicker = document.getElementById('colourPicker');
    this.colourButtons = document.querySelectorAll('.colour-btn');
    this.shuffleOverlay = document.getElementById('shuffleOverlay');
    this.confettiLayer = document.getElementById('confettiLayer');
    this.dealNextRender = false;
    this.lastTopCardKey = '';
    
    this.init();
  }

  init() {
    // Welcome screen buttons
    document.getElementById('btnNewGame').addEventListener('click', () => {
      window.location.href = '/setup.html';
    });
    document.getElementById('btnHowTo').addEventListener('click', () => this.showHowToPlay());
    document.getElementById('btnExit').addEventListener('click', () => window.close());
    
    // Game screen buttons
    this.btnUno.addEventListener('click', () => this.declareUno());
    this.btnCatchUno.addEventListener('click', () => this.catchUnoOpponent());
    this.btnMainMenu.addEventListener('click', () => this.goToMainMenu());
    this.btnPlayAgain.addEventListener('click', () => this.playAgain());
    this.btnChangePlayers.addEventListener('click', () => this.changePlayers());
    this.btnMainMenu2.addEventListener('click', () => this.goToMainMenu2());
    this.colourButtons.forEach((btn) => {
      btn.addEventListener('click', () => this.chooseColour(btn.dataset.colour));
    });

    // Player names were chosen on setup.html; start the game right away.
    const params = new URLSearchParams(window.location.search);
    if (params.get('start') === '1') {
      try {
        const names = JSON.parse(sessionStorage.getItem('unoPlayerNames') || '[]');
        if (Array.isArray(names) && names.length >= 2) {
          this.playerNames = names;
          this.playerName = names[0];
          this.connectToServer();
        }
      } catch (e) {
        // Bad saved data: stay on the welcome screen.
      }
    }
  }

  connectToServer() {
    this.socket = new WebSocket(`ws://localhost:3000`);
    this.socket.addEventListener('open', () => {
      this.socket.send(JSON.stringify({ type: 'create_room', playerNames: this.playerNames }));
    });
    this.socket.addEventListener('message', (e) => this.handleMessage(e.data));
  }

  handleMessage(rawData) {
    const msg = JSON.parse(rawData);
    switch (msg.type) {
      case 'room_created':
        this.roomCode = msg.roomCode;
        this.joinRoom(msg.roomCode);
        break;
      case 'joined':
        this.playerIndex = msg.playerIndex;
        this.roomCode = msg.roomCode;
        // Both names were sent when the room was created, so start right away.
        this.send({ type: 'start_game' });
        break;
      case 'game_started':
        this.showGameScreen();
        this.startShuffleThenGame(msg.state);
        break;
      case 'card_played':
        this.updateAfterCardPlay(msg.result, msg.state);
        break;
      case 'card_drawn':
        if (msg.result && msg.result.error) {
          this.showNotification(msg.result.error);
          break;
        }
        this.updateAfterDraw(msg.result, msg.state);
        break;
      case 'colour_chosen':
        this.updateAfterColour(msg.result, msg.state);
        break;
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
      case 'player_joined':
        break;
      case 'player_left':
        break;
      case 'game_over':
        this.showGameOver(msg.winnerIndex, msg.winnerName);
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

  showRoomPrompt() {
    const code = prompt('Enter room code to join (or leave blank to generate new):');
    if (!code) return;
    this.joinRoom(code);
  }

  joinRoom(roomCode) {
    this.socket.send(JSON.stringify({ type: 'join_room', roomCode, playerName: this.playerName }));
  }

  // After joining, if only 1 player, prompt for second name before starting
  promptForSecondPlayer() {
    const secondName = prompt('Enter second player name (or leave blank if only 2 players total):');
    if (secondName && secondName.trim()) {
      this.socket.send(JSON.stringify({ type: 'join_room', roomCode: this.roomCode, playerName: secondName.trim() }));
    } else {
      // Start game with current players
      this.socket.send(JSON.stringify({ type: 'start_game' }));
    }
  }

  showGameScreen() {
    this.welcomeScreen.classList.remove('active');
    this.gameOverScreen.classList.remove('active');
    this.gameScreen.classList.add('active');
  }

  showHowToPlay() {
    this.showNotification('UNO Rules: Match by colour or number. Wild cards choose colour. First to 0 cards wins.');
  }

  goToMainMenu() {
    this.gameOverScreen.classList.remove('active');
    this.gameScreen.classList.remove('active');
    this.welcomeScreen.classList.add('active');
    this.playerName = '';
    this.roomCode = '';
    this.playerIndex = -1;
    if (this.confettiLayer) this.confettiLayer.innerHTML = '';
    if (this.socket) this.socket.close();
    if (window.location.search) window.history.replaceState(null, '', '/index.html');
  }

  goToMainMenu2() {
    this.goToMainMenu();
  }

  playAgain() {
    this.gameOverScreen.classList.remove('active');
    this.setupGameAgain();
  }

  changePlayers() {
    this.goToMainMenu();
  }

  startShuffleThenGame(state) {
    if (!this.shuffleOverlay) {
      this.setupGame(state);
      return;
    }
    this.shuffleOverlay.classList.add('active');
    this.handPanel.innerHTML = '';
    this.playerArea.innerHTML = '';
    this.topCardPanel.innerHTML = '';
    this.lastTopCardKey = '';
    setTimeout(() => {
      this.shuffleOverlay.classList.remove('active');
      this.dealNextRender = true;
      this.setupGame(state);
    }, 1500);
  }

  setupGame(state) {
    this.state = state;
    this.renderState(state);
    this.enablePlayButtons(true);
  }

  setupGameAgain() {
    this.send({ type: 'start_game' });
  }

  renderState(state) {
    if (!state) return;
    this.state = state;
    this.renderPlayers(state);
    this.updateTurnAndColor(state);
    this.renderTopCard(state.topDiscard);
    this.renderHand(state);
    this.enablePlayButtons(state.status === 'IN_PROGRESS');
    if (state.status !== 'AWAITING_COLOUR') {
      this.colourPicker.classList.remove('active');
    }
    const unoPending = (state.status === 'AWAITING_UNO' || state.status === 'IN_PROGRESS') && state.unoPendingIndex >= 0;
    this.btnUno.disabled = !unoPending;
    this.btnNext.disabled = !(state.status === 'IN_PROGRESS' && state.hasDrawn);
    if (unoPending && state.players && state.players[state.unoPendingIndex]) {
      this.turnLabel.textContent += ` - ${state.players[state.unoPendingIndex].name}, say UNO within 5 seconds!`;
    }
  }

  renderPlayers(state) {
    this.playerArea.innerHTML = '';
    for (let i = 0; i < state.players.length; i++) {
      const playerDiv = document.createElement('div');
      playerDiv.className = `player${i === state.currentPlayerIndex ? ' current' : ''}`;
      playerDiv.textContent = `${state.players[i].name} (${state.players[i].cardCount})`;
      this.playerArea.appendChild(playerDiv);
    }
  }

  renderHand(state) {
    this.handPanel.innerHTML = '';
    const hand = state.hand || [];
    hand.forEach((card, index) => {
      const cardDiv = this.createCardElement(card);
      if (this.dealNextRender) {
        cardDiv.classList.add('dealing');
        cardDiv.style.animationDelay = `${index * 90}ms`;
      }
      cardDiv.addEventListener('click', (e) => {
        const el = e.currentTarget;
        el.classList.add('play-pop');
        setTimeout(() => el.classList.remove('play-pop'), 320);
        this.playCard(index);
      });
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

  updateAfterCardPlay(result, state) {
    this.renderState(state);
    if (state.winner) {
      this.showGameOver(state.currentPlayerIndex, state.winner.name);
      return;
    }
    if (state.status === 'AWAITING_COLOUR') {
      this.colourPicker.classList.add('active');
    }
  }

  chooseColour(colour) {
    if (!['RED', 'YELLOW', 'GREEN', 'BLUE'].includes(colour)) return;
    this.colourPicker.classList.remove('active');
    this.send({ type: 'choose_colour', colour });
  }

  updateAfterDraw(result, state) {
    this.renderState(state);
  }

  updateAfterColour(result, state) {
    this.renderState(state);
  }

  updateTurnAndColor(state) {
    if (state.currentPlayerIndex !== undefined && state.players && state.players[state.currentPlayerIndex]) {
      this.turnLabel.textContent = `Turn: ${state.players[state.currentPlayerIndex].name}`;
    }
    if (state.activeColor) {
      this.activeColorLabel.textContent = `Active: ${state.activeColor}`;
    }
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

  enablePlayButtons(enabled) {
    this.btnUno.disabled = !enabled;
    this.btnCatchUno.disabled = !enabled;
  }

  showGameOver(winnerIndex, winnerName) {
    this.gameScreen.classList.remove('active');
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
    // A few colour bursts behind the confetti.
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
    this.send({ type: 'play_card', handIndex });
  }

  drawCard() {
    if (!this.state || this.state.status !== 'IN_PROGRESS') return;
    if (this.state.hasDrawn) {
      this.showNotification('You already drew a card. Play a card or press Next.');
      return;
    }
    this.send({ type: 'draw_card' });
  }

  keepDrawnCard() {
    if (!this.state || this.state.status !== 'IN_PROGRESS' || !this.state.hasDrawn) return;
    this.send({ type: 'keep_drawn' });
  }

  declareUno() {
    this.send({ type: 'declare_uno' });
  }

  catchUnoOpponent() {
    this.send({ type: 'catch_uno' });
  }
}

const game = new UNOGame();