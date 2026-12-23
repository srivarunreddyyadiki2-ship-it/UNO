class UNOGame {
  constructor() {
    this.socket = null;
    this.playerName = '';
    this.roomCode = '';
    this.playerIndex = -1;
    
    // DOM Elements
    this.welcomeScreen = document.getElementById('welcomeScreen');
    this.gameScreen = document.getElementById('gameScreen');
    this.gameOverScreen = document.getElementById('gameOverScreen');
    this.topCardPanel = document.getElementById('topCardPanel');
    this.topCardLabel = document.getElementById('topCardLabel');
    this.turnLabel = document.getElementById('turnLabel');
    this.activeColorLabel = document.getElementById('activeColorLabel');
    this.playerArea = document.getElementById('playerArea');
    this.handPanel = document.getElementById('handPanel');
    this.actionButtons = document.getElementById('actionButtons');
    this.btnDrawCard = document.getElementById('btnDrawCard');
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
    document.getElementById('btnNewGame').addEventListener('click', () => this.showPromptForName());
    document.getElementById('btnHowTo').addEventListener('click', () => this.showHowToPlay());
    document.getElementById('btnExit').addEventListener('click', () => window.close());
    
    // Game screen buttons
    this.btnDrawCard.addEventListener('click', () => this.drawCard());
    this.btnUno.addEventListener('click', () => this.declareUno());
    this.btnCatchUno.addEventListener('click', () => this.catchUnoOpponent());
    this.btnMainMenu.addEventListener('click', () => this.goToMainMenu());
    this.btnPlayAgain.addEventListener('click', () => this.playAgain());
    this.btnChangePlayers.addEventListener('click', () => this.changePlayers());
    this.btnMainMenu2.addEventListener('click', () => this.goToMainMenu2());
  }

  showPromptForName() {
    const name = prompt('Enter your name:');
    if (!name) return;
    this.playerName = name;
    this.connectToServer();
  }

  connectToServer() {
    this.socket = new WebSocket(`ws://localhost:3000`);
    this.socket.addEventListener('open', () => {
      this.socket.send(JSON.stringify({ type: 'create_room' }));
    });
    this.socket.addEventListener('message', (e) => this.handleMessage(e.data));
  }

  handleMessage(rawData) {
    const msg = JSON.parse(rawData);
    switch (msg.type) {
      case 'room_created':
        this.showRoomPrompt();
        break;
      case 'joined':
        this.playerIndex = msg.playerIndex;
        this.roomCode = msg.roomCode;
        this.showGameScreen();
        break;
      case 'game_started':
        this.setupGame(msg.state);
        break;
      case 'card_played':
        this.updateAfterCardPlay(msg.result, msg.state);
        break;
      case 'card_drawn':
        this.updateAfterDraw(msg.result, msg.state);
        break;
      case 'colour_chosen':
        this.updateAfterColour(msg.result, msg.state);
        break;
      case 'player_joined':
        this.addPlayerToUI(msg.playerIndex, msg.playerName, msg.playerCount);
        break;
      case 'player_left':
        this.removePlayerFromUI(msg.playerCount);
        break;
      case 'game_over':
        this.showGameOver(msg.winnerIndex, msg.winnerName);
        break;
    }
  }

  showRoomPrompt() {
    const code = prompt('Enter room code to join (or leave blank to generate new):');
    if (!code) return;
    this.playerName = prompt('Enter your name:') || 'Player';
    this.joinRoom(code);
  }

  joinRoom(roomCode) {
    this.socket.send(JSON.stringify({ type: 'join_room', roomCode, playerName: this.playerName }));
  }

  showGameScreen() {
    this.welcomeScreen.classList.remove('active');
    this.gameScreen.classList.add('active');
    this.updateUI();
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
    // Create player areas
    this.playerArea.innerHTML = '';
    for (let i = 0; i < state.players.length; i++) {
      const playerDiv = document.createElement('div');
      playerDiv.className = `player${i === state.currentPlayerIndex ? ' current' : ''}`;
      playerDiv.textContent = state.players[i].name;
      this.playerArea.appendChild(playerDiv);
    }
    this.updateTurnAndColor(state);
    this.renderTopCard(state.topDiscard);
    this.enablePlayButtons(true);
  }

  setupGameAgain() {
    // Re-connect and start new game
    this.socket.send(JSON.stringify({ type: 'start_game' }));
  }

  updateAfterCardPlay(result, state) {
    this.renderTopCard(state.topDiscard);
    this.updateTurnAndColor(state);
    this.enablePlayButtons(state.status === 'IN_PROGRESS');
    if (state.winner) this.showGameOverWithWinner(state.winner.index, state.winner.name);
  }

  updateAfterDraw(result, state) {
    this.renderTopCard(state.topDiscard);
    this.updateTurnAndColor(state);
    this.enablePlayButtons(state.status === 'IN_PROGRESS');
    if (result.playable) {
      // Show playable hint - card at end of hand
      const lastCard = state.players[state.currentPlayerIndex].hand[state.players[state.currentPlayerIndex].hand.length - 1];
      this.flashPlayableCard(lastCard);
    }
  }

  updateAfterColour(result, state) {
    this.renderTopCard(state.topDiscard);
    this.updateTurnAndColor(state);
    this.enablePlayButtons(state.status === 'IN_PROGRESS');
  }

  updateUI() {
    this.updateTurnAndColor({ topDiscard: this.getTopDiscard(), currentPlayerIndex: this.playerIndex, players: [], status: 'IN_PROGRESS', winner: null });
  }

  getTopDiscard() {
    // Simplified - would need to get from server state
    return null;
  }

  updateTurnAndColor(state) {
    if (state.currentPlayerIndex !== undefined) {
      this.turnLabel.textContent = `Turn: ${state.players[state.currentPlayerIndex].name}`;
    }
    if (state.activeColor) {
      this.activeColorLabel.textContent = `Active: ${state.activeColor}`;
    }
  }

  renderTopCard(card) {
    if (!card) return;
    const cardDiv = document.createElement('div');
    cardDiv.className = 'card';
    const colors = { RED: 'red', YELLOW: 'yellow', GREEN: 'green', BLUE: 'blue', null: 'gray' };
    cardDiv.style.background = colors[card.color] || 'gray';
    cardDiv.style.color = colors[card.color] === 'gray' ? 'white' : 'black';
    cardDiv.textContent = card.type || '?';
    this.topCardPanel.replaceChild(cardDiv, this.topCardLabel);
  }

  flashPlayableCard(card) {
    const cardDivs = this.handPanel.querySelectorAll('.card');
    if (cardDivs.length > 0) cardDivs[0].style.border = '2px solid var(--gold)';
    setTimeout(() => { const cd = this.handPanel.querySelector('.card'); if (cd) cd.style.border = ''; }, 500);
  }

  enablePlayButtons(enabled) {
    this.btnDrawCard.disabled = !enabled;
    this.btnUno.disabled = !enabled;
    this.btnCatchUno.disabled = !enabled;
  }

  showGameOver(winnerIndex, winnerName) {
    this.gameOverWinner.textContent = `${winnerName} wins!`;
    this.gameOverScreen.classList.add('active');
  }

  drawCard() {
    this.socket.send(JSON.stringify({ type: 'draw_card' }));
  }

  declareUno() {
    this.socket.send(JSON.stringify({ type: 'declare_uno' }));
  }

  catchUnoOpponent() {
    this.socket.send(JSON.stringify({ type: 'catch_uno', targetIndex: (this.playerIndex + 1) % 4 }));
  }
}

const game = new UNOGame();