class UNOGame {
  constructor() {
    this.socket = null;
    this.playerName = '';
    this.roomCode = '';
    this.playerIndex = -1;
    this.state = null;
    
    // DOM Elements
    this.welcomeScreen = document.getElementById('welcomeScreen');
    this.setupScreen = document.getElementById('setupScreen');
    this.nameInputs = document.getElementById('nameInputs');
    this.countButtons = document.querySelectorAll('.count-btn');
    this.btnStartGame = document.getElementById('btnStartGame');
    this.btnSetupBack = document.getElementById('btnSetupBack');
    this.playerCount = 0;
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
    
    this.init();
  }

  init() {
    // Welcome screen buttons
    document.getElementById('btnNewGame').addEventListener('click', () => this.showSetup());
    this.countButtons.forEach((btn) => {
      btn.addEventListener('click', () => this.selectPlayerCount(Number(btn.dataset.count)));
    });
    this.btnStartGame.addEventListener('click', () => this.startFromSetup());
    this.btnSetupBack.addEventListener('click', () => {
      this.setupScreen.classList.remove('active');
      this.welcomeScreen.classList.add('active');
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
  }

  showSetup() {
    this.welcomeScreen.classList.remove('active');
    this.setupScreen.classList.add('active');
    this.playerCount = 0;
    this.countButtons.forEach((btn) => btn.classList.remove('selected'));
    this.nameInputs.innerHTML = '';
    this.btnStartGame.disabled = true;
  }

  selectPlayerCount(count) {
    // Keep names that were already typed.
    const oldInputs = this.nameInputs.querySelectorAll('input');
    const oldNames = Array.from(oldInputs).map((input) => input.value);
    this.playerCount = count;
    this.countButtons.forEach((btn) => {
      btn.classList.toggle('selected', Number(btn.dataset.count) === count);
    });
    this.nameInputs.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = `Player ${i + 1} name`;
      input.value = oldNames[i] || '';
      input.addEventListener('input', () => this.updateStartButton());
      this.nameInputs.appendChild(input);
    }
    this.updateStartButton();
  }

  updateStartButton() {
    const inputs = Array.from(this.nameInputs.querySelectorAll('input'));
    const allFilled = this.playerCount >= 2 && inputs.length === this.playerCount &&
      inputs.every((input) => input.value.trim().length > 0);
    this.btnStartGame.disabled = !allFilled;
  }

  startFromSetup() {
    const inputs = Array.from(this.nameInputs.querySelectorAll('input'));
    if (this.playerCount < 2 || inputs.length !== this.playerCount) return;
    const names = inputs.map((input) => input.value.trim());
    if (names.some((name) => !name)) {
      alert('Please enter a name for every player.');
      return;
    }
    this.playerNames = names;
    this.playerName = names[0];
    this.connectToServer();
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
        this.setupGame(msg.state);
        break;
      case 'card_played':
        this.updateAfterCardPlay(msg.result, msg.state);
        break;
      case 'card_drawn':
        if (msg.result && msg.result.error) {
          alert(msg.result.error);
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
        if (msg.result && msg.result.error) alert(msg.result.error);
        break;
      case 'uno_penalty':
        alert(`${msg.playerName} did not say UNO and draws 2 cards.`);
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
        alert(msg.message || 'Server error');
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
    alert('UNO Rules: Match by colour or number. Wild cards choose colour. First to 0 cards wins.');
  }

  goToMainMenu() {
    this.gameOverScreen.classList.remove('active');
    this.gameScreen.classList.remove('active');
    this.welcomeScreen.classList.add('active');
    this.playerName = '';
    this.roomCode = '';
    this.playerIndex = -1;
    if (this.socket) this.socket.close();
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
    const unoPending = state.status === 'IN_PROGRESS' && state.unoPendingIndex >= 0;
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
      cardDiv.addEventListener('click', () => this.playCard(index));
      this.handPanel.appendChild(cardDiv);
    });
  }

  createCardElement(card) {
    const cardDiv = document.createElement('div');
    cardDiv.className = 'card';
    const colors = { RED: 'red', YELLOW: 'yellow', GREEN: 'green', BLUE: 'blue', null: 'gray', undefined: 'gray' };
    const color = colors[card.color] || 'gray';
    cardDiv.style.background = color;
    cardDiv.style.color = color === 'gray' ? 'white' : 'black';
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
      this.promptColour();
    }
  }

  promptColour() {
    const input = prompt('Choose a colour: RED, YELLOW, GREEN, BLUE');
    if (!input) return;
    const colour = input.trim().toUpperCase();
    if (!['RED', 'YELLOW', 'GREEN', 'BLUE'].includes(colour)) {
      alert('Invalid colour. Use RED, YELLOW, GREEN or BLUE.');
      return this.promptColour();
    }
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
    this.topCardPanel.innerHTML = '';
    this.topCardPanel.appendChild(this.createCardElement(card));
  }

  enablePlayButtons(enabled) {
    this.btnUno.disabled = !enabled;
    this.btnCatchUno.disabled = !enabled;
  }

  showGameOver(winnerIndex, winnerName) {
    this.gameScreen.classList.remove('active');
    this.gameOverWinner.textContent = `${winnerName} wins!`;
    this.gameOverScreen.classList.add('active');
  }

  playCard(handIndex) {
    if (!this.state || this.state.status !== 'IN_PROGRESS') return;
    this.send({ type: 'play_card', handIndex });
  }

  drawCard() {
    if (!this.state || this.state.status !== 'IN_PROGRESS') return;
    if (this.state.hasDrawn) {
      alert('You already drew a card. Play a card or press Next.');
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