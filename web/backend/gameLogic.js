// UNO Card Definitions
const COLORS = ['RED', 'YELLOW', 'GREEN', 'BLUE'];
const NUMBERS = [0,1,2,3,4,5,6,7,8,9];
// Each player has this many milliseconds to play a card.
const TURN_TIME_MS = 20000;

function createCard(color, type, value) {
  return { color, type, value, symbol: symbolFor(type, value, color) };
}

function symbolFor(type, value, color) {
  if (type === 'NUMBER') return String(value);
  if (type === 'SKIP') return '⊘';  // circled division slash - skip symbol
  if (type === 'REVERSE') return '↻';  // anticlockwise circle arrow - reverse symbol
  if (type === 'DRAW_TWO') return '+2';
  if (type === 'WILD') {
    if (!color) return 'Wild';  // wild card - choose colour
    return color[0];  // show colour initial
  }
  if (type === 'WILD_DRAW_FOUR') {
    if (!color) return 'W+4';  // wild draw four
    return color[0];  // show colour initial
  }
  return '?';
}

function createDeck() {
  const cards = [];
  // Standard UNO deck: 108 cards
  for (const color of COLORS) {
    // One 0 per colour
    cards.push(createCard(color, 'NUMBER', 0));
    // Two of each number 1-9 per colour (18 cards)
    for (let v = 1; v <= 9; v++) {
      cards.push(createCard(color, 'NUMBER', v));
      cards.push(createCard(color, 'NUMBER', v));
    }
    // Two of each action card per colour: Skip, Reverse, Draw Two (6 cards)
    for (const type of ['SKIP', 'REVERSE', 'DRAW_TWO']) {
      cards.push(createCard(color, type, null));
      cards.push(createCard(color, type, null));
    }
  }
  // 4 Wild cards and 4 Wild Draw Four cards
  for (let i = 0; i < 4; i++) {
    cards.push(createCard(null, 'WILD', null));
    cards.push(createCard(null, 'WILD_DRAW_FOUR', null));
  }
  return cards; // 108 total: 4 * 25 + 8
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isWild(card) {
  return card.type === 'WILD' || card.type === 'WILD_DRAW_FOUR';
}

function isPlayable(card, activeColor, topDiscard) {
  if (!card) return false;
  if (isWild(card)) return true;
  if (!topDiscard) return false;
  if (card.color && card.color === activeColor) return true;
  if (card.type === 'NUMBER' && topDiscard.type === 'NUMBER') {
    return card.value === topDiscard.value;
  }
  if (card.type === topDiscard.type && card.type !== 'NUMBER') return true;
  return false;
}

// Wild Draw Four can be played at any time, even when the hand has a card of the active colour.
function isPlayableForHand(card, activeColor, topDiscard, hand) {
  return isPlayable(card, activeColor, topDiscard);
}

function nextPlayerIndex(current, direction, count) {
  const step = direction === 'CW' ? 1 : -1;
  let result = current + step;
  if (result < 0) result = count - 1;
  if (result >= count) result = 0;
  return result;
}

class Game {
  constructor(players, onUpdate = null) {
    this.players = players; // array of {id, name, hand: []}
    this.drawPile = [];
    this.discardPile = [];
    this.direction = 'CW';
    this.currentPlayerIndex = 0;
    this.activeColor = null;
    this.pendingWild = null;
    this.status = 'IN_PROGRESS';
    this.unoPendingIndex = -1;
    this.unoDeclared = new Set();
    this.unoTimer = null;
    this.onUpdate = onUpdate;
    this.pendingNextIndex = null;
    this.hasDrawn = false;
    this.pendingSkip = false;
    this.pendingDrawCount = 0;
    this.pendingNextIndex = -1;
    this.winner = null;
    this.moveCount = 0;
    this.startTime = Date.now();
    this.turnTimer = null;
    this.turnDeadline = 0;
    for (const p of this.players) {
      if (typeof p.connected !== 'boolean') p.connected = true;
    }
    this.init();
    this.beginTurn();
  }

  init() {
    const deck = shuffle(createDeck());
    this.drawPile = deck;
    // Deal 7 cards each
    for (const p of this.players) {
      p.hand = [];
      for (let i = 0; i < 7; i++) {
        p.hand.push(this.drawPile.pop());
      }
    }
    // Start card must be a number
    let startCard = this.drawPile.pop();
    while (startCard.type !== 'NUMBER') {
      this.drawPile.unshift(startCard);
      shuffle(this.drawPile);
      startCard = this.drawPile.pop();
    }
    this.discardPile.push(startCard);
    this.activeColor = startCard.color;
  }

  getTopDiscard() { return this.discardPile[this.discardPile.length - 1]; }

  drawCard(playerIdx) {
    if (this.drawPile.length === 0) {
      // Reshuffle: keep top discard
      const top = this.discardPile.pop();
      this.drawPile = shuffle([...this.discardPile]);
      this.discardPile = [top];
    }
    return this.drawPile.pop();
  }

  canPlay(handIndex) {
    if (this.status !== 'IN_PROGRESS') return false;
    const player = this.players[this.currentPlayerIndex];
    if (handIndex < 0 || handIndex >= player.hand.length) return false;
    const card = player.hand[handIndex];
    // While a +4 penalty is pending, only a Wild Draw Four can be played.
    if (this.pendingDrawCount > 0 && card.type !== 'WILD_DRAW_FOUR') return false;
    return isPlayableForHand(card, this.activeColor, this.getTopDiscard(), player.hand);
  }

  playCard(handIndex) {
    const player = this.players[this.currentPlayerIndex];
    if (handIndex < 0 || handIndex >= player.hand.length) {
      return { error: 'Invalid card index.' };
    }
    const card = player.hand[handIndex];
    // While a +4 penalty is pending, only a Wild Draw Four can be played.
    if (this.pendingDrawCount > 0 && card.type !== 'WILD_DRAW_FOUR') {
      return { error: 'Play a Wild Draw Four or take the cards.' };
    }
    if (!isPlayable(card, this.activeColor, this.getTopDiscard())) {
      return { error: 'This card does not match the active colour or the top card.' };
    }
    // Move card to discard
    player.hand.splice(handIndex, 1);
    this.discardPile.push(card);
    this.moveCount++;
    this.hasDrawn = false;

    // Check win
    if (player.hand.length === 0) {
      this.clearUnoTimer();
      this.clearTurnTimer();
      this.winner = player;
      this.status = 'ROUND_OVER';
      return { win: player, card };
    }

    // Set active color for non-wild
    if (!isWild(card)) {
      this.activeColor = card.color;
    }

    // Wild needs color choice
    if (isWild(card)) {
      this.pendingWild = card;
      this.status = 'AWAITING_COLOUR';
      this.clearTurnTimer();
      return { awaitingColour: true, card, player };
    }

    // Resolve effect
    this.resolveEffect(card, player);
    this.finishTurn(player);
    return { success: true, card, player };
  }

  resolveEffect(card, player) {
    const playedIdx = this.currentPlayerIndex;
    const count = this.players.length;

    if (card.type === 'SKIP') {
      const next = nextPlayerIndex(playedIdx, this.direction, count);
      this.pendingNextIndex = nextPlayerIndex(next, this.direction, count);
    } else if (card.type === 'REVERSE') {
      if (count === 2) {
        // With two players, Reverse acts like Skip: the same player goes again.
        this.pendingNextIndex = playedIdx;
      } else {
        this.direction = this.direction === 'CW' ? 'CCW' : 'CW';
        this.pendingNextIndex = nextPlayerIndex(playedIdx, this.direction, count);
      }
    } else if (card.type === 'DRAW_TWO') {
      const next = nextPlayerIndex(playedIdx, this.direction, count);
      for (let i = 0; i < 2; i++) {
        this.players[next].hand.push(this.drawCard(next));
      }
      this.pendingNextIndex = nextPlayerIndex(next, this.direction, count);
    } else {
      // Number / WILD / WILD_DRAW_FOUR
      this.pendingNextIndex = nextPlayerIndex(playedIdx, this.direction, count);
    }
  }

  // Wait for the one-card player to declare UNO before the turn passes.
  finishTurn(player) {
    const playedIdx = this.players.indexOf(player);
    // Apply the pending advance first so the next player becomes current.
    this.applyPendingAdvance();
    // Resolve a pending +4 penalty if the facing player cannot stack.
    // This happens synchronously so the chain resolves even during an UNO prompt.
    while (this.pendingDrawCount > 0) {
      const facing = this.players[this.currentPlayerIndex];
      if (!facing) { this.pendingDrawCount = 0; break; }
      if (facing.hand.some((c) => c && c.type === 'WILD_DRAW_FOUR')) break;
      this.takePenalty(this.currentPlayerIndex);
      const next = nextPlayerIndex(this.currentPlayerIndex, this.direction, this.players.length);
      this.currentPlayerIndex = next;
      if (!this.players[next] || !this.players[next].connected) {
        this.advanceToConnected(next);
      }
    }
    if (player.hand.length === 1) {
      this.clearTurnTimer();
      this.unoPendingIndex = playedIdx;
      this.unoDeclared.delete(playedIdx);
      this.status = 'AWAITING_UNO';
      this.startUnoTimer(playedIdx);
      return;
    }
    this.status = 'IN_PROGRESS';
    this.beginTurn();
  }

  applyPendingAdvance() {
    if (this.pendingNextIndex >= 0) {
      this.currentPlayerIndex = this.pendingNextIndex;
    }
    this.pendingNextIndex = -1;
    if (this.players[this.currentPlayerIndex] && !this.players[this.currentPlayerIndex].connected) {
      this.advanceToConnected(this.currentPlayerIndex);
    }
  }

  advanceToConnected(fromIdx) {
    const count = this.players.length;
    let idx = fromIdx;
    for (let i = 0; i < count; i++) {
      idx = nextPlayerIndex(idx, this.direction, count);
      if (this.players[idx].connected) {
        this.currentPlayerIndex = idx;
        return true;
      }
    }
    return false;
  }

  // A player left the game. Keep their seat so indexes stay stable,
  // and pass the turn if the game is waiting for them.
  handleDisconnect(playerIdx) {
    const player = this.players[playerIdx];
    if (!player) return;
    player.connected = false;
    if (this.status === 'AWAITING_COLOUR' && this.currentPlayerIndex === playerIdx) {
      this.chooseColour('RED');
      return;
    }
    if (this.status === 'IN_PROGRESS' && this.currentPlayerIndex === playerIdx) {
      this.hasDrawn = false;
      this.pendingNextIndex = -1;
      this.advanceToConnected(playerIdx);
      this.beginTurn();
    }
    // During AWAITING_UNO the existing timer resolves the turn.
  }

  chooseColour(colour) {
    if (this.status !== 'AWAITING_COLOUR' || !this.pendingWild) {
      return { error: 'No colour choice pending.' };
    }
    if (!COLORS.includes(colour)) {
      return { error: 'Invalid colour.' };
    }
    const card = this.pendingWild;
    const player = this.players[this.currentPlayerIndex];
    const playedIdx = this.currentPlayerIndex;
    const count = this.players.length;
    card.color = colour;
    this.activeColor = colour;
    this.pendingWild = null;

    if (card.type === 'WILD_DRAW_FOUR') {
      // Add 4 to the pending penalty. The next player can stack another +4,
      // or take all the cards and lose the turn.
      this.pendingDrawCount += 4;
      this.pendingNextIndex = nextPlayerIndex(playedIdx, this.direction, count);
      this.finishTurn(player);
      return { success: true, card, colour, pendingDrawCount: this.pendingDrawCount };
    }

    this.pendingNextIndex = nextPlayerIndex(playedIdx, this.direction, count);
    this.finishTurn(player);
    return { success: true, card, colour };
  }

  // Give the pending +4 penalty to a player and clear it.
  takePenalty(playerIdx) {
    const count = this.pendingDrawCount;
    const p = this.players[playerIdx];
    if (!p || count <= 0) return 0;
    for (let i = 0; i < count; i++) p.hand.push(this.drawCard(playerIdx));
    this.pendingDrawCount = 0;
    this.hasDrawn = false;
    // Cancel any stale UNO prompt for this player since they no longer have one card.
    if (this.unoPendingIndex === playerIdx && p.hand.length !== 1) {
      this.unoPendingIndex = -1;
      this.clearUnoTimer();
    }
    return count;
  }

  // Start the 20 second clock for the current player. If it runs out,
  // the player draws one card and the turn passes to the next player.
  beginTurn() {
    this.clearTurnTimer();
    if (this.status !== 'IN_PROGRESS') return;
    // A player who faces a +4 penalty and has no +4 must take all cards and lose the turn.
    while (this.pendingDrawCount > 0) {
      const facing = this.players[this.currentPlayerIndex];
      if (!facing) { this.pendingDrawCount = 0; break; }
      if (facing.hand.some((c) => c && c.type === 'WILD_DRAW_FOUR')) break;
      this.takePenalty(this.currentPlayerIndex);
      const next = nextPlayerIndex(this.currentPlayerIndex, this.direction, this.players.length);
      this.currentPlayerIndex = next;
      if (!this.players[next] || !this.players[next].connected) {
        this.advanceToConnected(next);
      }
    }
    const idx = this.currentPlayerIndex;
    this.turnDeadline = Date.now() + TURN_TIME_MS;
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      if (this.status !== 'IN_PROGRESS' || this.currentPlayerIndex !== idx) return;
      this.turnDeadline = 0;
      const p = this.players[idx];
      if (!p) return;
      if (this.pendingDrawCount > 0) {
        this.takePenalty(idx);
      } else if (!this.hasDrawn) {
        p.hand.push(this.drawCard(idx));
      }
      this.hasDrawn = false;
      this.pendingNextIndex = nextPlayerIndex(idx, this.direction, this.players.length);
      this.applyPendingAdvance();
      this.status = 'IN_PROGRESS';
      this.beginTurn();
      if (this.onUpdate) {
        this.onUpdate({ type: 'turn_timeout', playerIndex: idx, playerName: p.name });
      }
    }, TURN_TIME_MS);
  }

  clearTurnTimer() {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    this.turnDeadline = 0;
  }

  drawCardForCurrent() {
    if (this.status !== 'IN_PROGRESS' && this.status !== 'AWAITING_UNO') return { error: 'Not in progress.' };
    // Taking from the draw pile while a +4 penalty is pending means taking all the cards.
    // This can happen even during an UNO prompt.
    if (this.pendingDrawCount > 0) {
      const taken = this.takePenalty(this.currentPlayerIndex);
      this.pendingNextIndex = nextPlayerIndex(this.currentPlayerIndex, this.direction, this.players.length);
      this.applyPendingAdvance();
      this.status = 'IN_PROGRESS';
      this.unoPendingIndex = -1;
      this.clearUnoTimer();
      this.beginTurn();
      return { drawn: null, acceptedPenalty: taken };
    }
    if (this.hasDrawn) return { error: 'You already drew a card. Play a card or press Next.' };
    const player = this.players[this.currentPlayerIndex];
    const drawn = this.drawCard(this.currentPlayerIndex);
    player.hand.push(drawn);

    const top = this.getTopDiscard();
    const playable = isPlayableForHand(drawn, this.activeColor, top, player.hand);
    // Check all cards in the hand, not only the drawn card.
    const canPlayAny = player.hand.some((c) => isPlayableForHand(c, this.activeColor, top, player.hand));
    if (canPlayAny) {
      // The player may play any playable card or press Next to keep them.
      // The turn stays with this player until then.
      this.hasDrawn = true;
    } else {
      // No card in the hand can be played, so the turn passes at once.
      this.pendingNextIndex = nextPlayerIndex(this.currentPlayerIndex, this.direction, this.players.length);
      this.applyPendingAdvance();
    }
    this.beginTurn();
    return { drawn, playable, canPlayAny };
  }

  playDrawnCard() {
    const player = this.players[this.currentPlayerIndex];
    const drawn = player.hand[player.hand.length - 1];
    if (!isPlayableForHand(drawn, this.activeColor, this.getTopDiscard(), player.hand)) {
      return { error: 'That card is not playable.' };
    }
    // Play the last card in hand
    const result = this.playCard(player.hand.length - 1);
    return result;
  }

  keepDrawnCard() {
    if (!this.hasDrawn) return { error: 'Draw a card first.' };
    this.hasDrawn = false;
    this.pendingNextIndex = nextPlayerIndex(this.currentPlayerIndex, this.direction, this.players.length);
    this.applyPendingAdvance();
    this.beginTurn();
    return { success: true };
  }

  startUnoTimer(playerIdx) {
    this.clearUnoTimer();
    this.unoPendingIndex = playerIdx;
    this.unoTimer = setTimeout(() => {
      this.unoTimer = null;
      if (this.status !== 'AWAITING_UNO' || this.unoPendingIndex !== playerIdx) return;
      const p = this.players[playerIdx];
      if (!p || p.hand.length !== 1) return;
      // Penalty: draw 2 cards, then the turn passes to the next player.
      for (let i = 0; i < 2; i++) p.hand.push(this.drawCard(playerIdx));
      this.unoPendingIndex = -1;
      this.applyPendingAdvance();
      this.status = 'IN_PROGRESS';
      this.beginTurn();
      if (this.onUpdate) {
        this.onUpdate({ type: 'uno_penalty', playerIndex: playerIdx, playerName: p.name });
      }
    }, 5000);
  }

  clearUnoTimer() {
    if (this.unoTimer) {
      clearTimeout(this.unoTimer);
      this.unoTimer = null;
    }
  }

  declareUno(playerIdx) {
    if (this.status !== 'AWAITING_UNO') {
      return { error: 'There is no UNO declaration pending.' };
    }
    if (this.unoPendingIndex !== playerIdx) {
      return { error: 'UNO is not applicable right now.' };
    }
    if (this.players[playerIdx].hand.length !== 1) {
      return { error: 'UNO can only be declared with exactly one card.' };
    }
    this.unoDeclared.add(playerIdx);
    this.clearUnoTimer();
    this.unoPendingIndex = -1;
    this.applyPendingAdvance();
    this.status = 'IN_PROGRESS';
    this.beginTurn();
    return { success: true };
  }

  catchUno(targetIdx) {
    const target = this.players[targetIdx];
    if (target.hand.length !== 1) return { error: 'Target does not have one card.' };
    if (this.unoDeclared.has(targetIdx)) return { error: 'UNO already declared.' };
    // Penalty: draw 2
    for (let i = 0; i < 2; i++) {
      target.hand.push(this.drawCard(targetIdx));
    }
    return { success: true, penalty: 2 };
  }

  getPublicState() {
    return {
      players: this.players.map((p, i) => ({
        id: p.id, name: p.name, cardCount: p.hand.length,
        isCurrent: i === this.currentPlayerIndex,
        connected: p.connected !== false
      })),
      currentPlayerIndex: this.currentPlayerIndex,
      activeColor: this.activeColor,
      topDiscard: this.getTopDiscard(),
      direction: this.direction,
      status: this.status,
      hasDrawn: this.hasDrawn,
      pendingDrawCount: this.pendingDrawCount,
      unoPendingIndex: (this.unoPendingIndex >= 0 && !this.unoDeclared.has(this.unoPendingIndex)) ? this.unoPendingIndex : -1,
      turnSecondsLeft: (this.status === 'IN_PROGRESS' && this.turnDeadline)
        ? Math.max(0, Math.ceil((this.turnDeadline - Date.now()) / 1000))
        : 0,
      winner: this.winner
    };
  }

  // Each device gets the public state plus only its own hand.
  getGameStateFor(playerIndex) {
    const state = this.getPublicState();
    state.yourIndex = playerIndex;
    const player = this.players[playerIndex];
    state.hand = player ? player.hand : [];
    return state;
  }

  getGameState() {
    return this.getGameStateFor(this.currentPlayerIndex);
  }
}

module.exports = { Game, createDeck, isPlayable, isPlayableForHand, isWild, COLORS };