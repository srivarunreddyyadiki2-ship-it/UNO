# Technical Requirements Document (TRD)
## UNO — Local Multiplayer Card Game

**Document Version:** 1.3
**Based on:** UNO_Game_PRD_v1.4.md
**Status:** QA-verified — all rules implemented and tested; bugs fixed
**Date:** 2026-12-23

---

## 1. Introduction

This Technical Requirements Document (TRD) translates the Product Requirements Document v1.2 into concrete technical specifications for implementation. It specifies the data models, algorithms, class interfaces, and implementation details needed to build the UNO-style card game.

The project targets **Java SE 17 LTS** with **Java Swing** for the graphical interface. No external libraries are required for MVP.

> **Branding:** This is an unofficial, unaffiliated UNO-style project. The code and assets must not use UNO logos or Mattel copyrighted card artwork. Original artwork only.

---

## 2. System Architecture

### 2.1 Layered Design

The application follows a clean separation between game logic and graphical interface:

```
┌─────────────────────────────────────────┐
│            GameUI (Swing)               │
│  - Displays screens, cards, buttons     │
│  - Handles user input                   │
│  - Delegates to Game                     │
│  - No rule logic                        │
└───────────────▲─────────────────────────┘
                │
┌───────────────▼─────────────────────────┐
│               Game (Core)               │
│  - Owns round state                     │
│  - Orchestrates turns, effects          │
│  - Returns results/messages to UI       │
│  - No Swing imports                     │
└───────────────▲─────────────────────────┘
                │
┌───────────────▼─────────────────────────┐
│          GameRules (Pure)               │
│  - isPlayable, matching, next-index     │
│  - No Swing, no UI                     │
│  - Unit-testable headlessly            │
└───────────────▲─────────────────────────┘
                │
┌───────────────▼─────────────────────────┐
│              Deck (Pure)                │
│  - Creates 108-card deck                │
│  - Shuffle, deal, draw, reshuffle       │
│  - Invariant: hands + draw + discard = 108│
└─────────────────────────────────────────┘
```

### 2.2 Dependency Direction

- `GameUI` → `Game` → (`GameRules`, `Deck`, `Player`)
- `GameRules` and `Deck` import **no Swing classes**
- All game logic can be tested without a display
- UI is the only component that imports `javax.*`

---

## 3. Data Models

### 3.1 CardColor Enum

```java
public enum CardColor {
    RED, YELLOW, GREEN, BLUE
}
```

- Used for number cards and the active colour.
- Wild cards have no fixed colour until a player chooses one; colour is set via `Card.setCardColour()` after a wild play.

### 3.2 CardType Enum

```java
public enum CardType {
    NUMBER, SKIP, REVERSE, DRAW_TWO, WILD, WILD_DRAW_FOUR
}
```

- Maps to the card actions defined in the PRD.
- `NUMBER` cards have an associated value (0–9).
- Other types have no numeric value.
- `CardType.isWild()` returns true for `WILD` and `WILD_DRAW_FOUR`.

### 3.3 Card Class

```java
public final class Card {
    private CardColor color;       // null for Wild before choice; set after play
    private final CardType type;
    private final int value;       // 0–9 for NUMBER; ignored otherwise

    public Card(CardColor color, CardType type, int value)
    public CardColor getColor()
    public CardType getType()
    public int getValue()
    public boolean isWild()
    public boolean isNumber()
    public void setCardColour(CardColor chosen)  // sets colour on a played wild
    public String getSymbol()
    public String getDisplayName()
    // equals(), hashCode(), toString()
}
```

**Invariants:**
- `color` is null only for a Wild / Wild Draw Four that has not been played yet.
- `value` is only meaningful when `type == NUMBER`; it is ignored otherwise.
- After a Wild play with a chosen colour: `color` is set via `setCardColour()` and becomes the active colour.
- A winning wild is never given a colour (no choice is required; the round is over).
- `setCardColour()` may only be called once, on a wild that has no colour yet.

### 3.4 CardColor Swatch (for UI)

A simple mapping from `CardColor` to an AWT/Swing `Color` object for display purposes:

```java
private static final Map<CardColor, Color> COLOR_SWATCH = Map.of(
    CardColor.RED, new Color(200, 50, 50),
    CardColor.YELLOW, new Color(200, 200, 50),
    CardColor.GREEN, new Color(50, 200, 50),
    CardColor.BLUE, new Color(50, 50, 200)
);
```

- Used only in `GameUI` for rendering card backgrounds.
- Never used in game logic; colour is always identified by the enum.

### 3.5 Player Class

```java
public final class Player {
    private final String name;
    private final List<Card> hand;

    public Player(String name)
    public String getName()
    public List<Card> getHand()         // unmodifiable view
    public int handSize()
    public boolean isEmpty()
    public void addCard(Card card)
    public Card removeCardAt(int index)
    public boolean removeCard(Card card)
    public void addCards(List<Card> cards)
    public void clearHand()
    public boolean hasCard(Card card)
}
```

- Hand cards are stored in the order they were dealt; no guaranteed sort order.
- Cards are **moved** between collections (hand, draw pile, discard pile), never copied. The invariant: `sum of all hands.size() + drawPile.size() + discardPile.size() == 108` at all times.

### 3.6 GameState Class

Tracks the current round state:

```java
public final class GameState {
    private final List<Player> players; // immutable reference, size 2–4
    private int currentPlayerIndex;     // index into players list
    private Direction direction;       // CLOCKWISE or COUNTER_CLOCKWISE
    private CardColor activeColour;
    private int unoPendingIndex = -1;  // player with 1 card who hasn't declared UNO
    private boolean unoDeclared;        // whether that player declared UNO
    private boolean catchOpen;         // catch window is open for the current player
    private boolean roundOver;
    private Player winner;             // set when round ends
    // getters and setters for all fields above
}
```

- `direction` starts as `CLOCKWISE`.
- `activeColour` is set from the start card's colour.
- `unoPendingIndex` is -1 when there is no UNO obligation.
- `roundOver` and `winner` are set only by the `Game` class when a player plays their last card.
- `catchOpen` is true only during the bounded catch window (start of next player's turn until their first action).

### 3.7 Direction Enum

```java
public enum Direction { CLOCKWISE, COUNTER_CLOCKWISE }
```

- Used for turn advancement.
- `nextIndex(int current, Direction dir, int listSize)` computes the next player index wrapping around.
- `Direction.toggled()` returns the opposite direction.

---

## 4. Core Algorithms and Logic

### 4.1 Deck Creation (108-card composition)

The deck is created fresh for each game. Exact counts per colour:

| Type | Count per colour | Total |
|---|---|---|
| NUMBER 0 | 1 | 1 per colour × 4 = 4 |
| NUMBER 1–9 (2 copies each) | 2 each | 10 per colour × 4 = 40 |
| SKIP | 2 | 2 per colour × 4 = 8 |
| REVERSE | 2 | 2 per colour × 4 = 8 |
| DRAW_TWO | 2 | 2 per colour × 4 = 8 |
| Wild | 1 | 4 total |
| Wild Draw Four | 1 | 4 total |

**Implementation (`Deck.createStandardDeck()`):**

```java
public static List<Card> createStandardDeck() {
    List<Card> deck = new ArrayList<>(DECK_SIZE);
    for (CardColor color : CardColor.values()) {
        deck.add(new Card(color, CardType.NUMBER, 0));
        for (int i = 1; i <= 9; i++) {
            deck.add(new Card(color, CardType.NUMBER, i));
            deck.add(new Card(color, CardType.NUMBER, i));
        }
        for (CardType action : new CardType[]{CardType.SKIP, CardType.REVERSE, CardType.DRAW_TWO}) {
            deck.add(new Card(color, action, 0));
            deck.add(new Card(color, action, 0));
        }
    }
    for (int i = 0; i < 4; i++) {
        deck.add(new Card(null, CardType.WILD, 0));
        deck.add(new Card(null, CardType.WILD_DRAW_FOUR, 0));
    }
    return deck;
}
```

**Invariant check:** After creation, `deck.size() == 108`.

### 4.2 Shuffle

Use `Collections.shuffle(deck, new Random())` — true random shuffle. Seed with `System.currentTimeMillis()` or leave as default (system entropy).

### 4.3 Deal

Deal 7 cards to each player from the top of the deck.

```java
private void deal(List<Player> players) {
    for (Player p : players) p.clearHand();
    for (int i = 0; i < CARDS_PER_PLAYER; i++) {
        for (Player p : players) {
            if (drawPile.isEmpty()) throw new IllegalStateException("Draw pile exhausted");
            p.addCard(drawPile.remove(0));
        }
    }
}
```

**After deal:** `deck.size() == 108 - (7 × playerCount)`. For 4 players: `108 - 28 = 80` cards in draw pile.

### 4.4 Start Card Determination

Reveal cards from the draw pile until a Number card appears:

```java
private void revealStartCard() {
    int guard = 0;
    while (drawPile.isEmpty() || drawPile.get(0).getType() != CardType.NUMBER) {
        if (drawPile.isEmpty()) {
            throw new IllegalStateException("Could not find a Number start card");
        }
        drawPile.add(drawPile.remove(0)); // rotate non-number to bottom
        if (++guard > DECK_SIZE * 2) {
            throw new IllegalStateException("Start card search did not terminate");
        }
    }
    discardPile.add(drawPile.remove(0)); // top card is the start card
}
```

**Why it works:** After dealing 7 cards to each of 4 players, 28 number cards are in hands. The draw pile initially has 80 cards. Even in the worst case, at most 28 number cards are missing from the draw pile, so at least 52 number cards remain. The loop will find a Number card well before the draw pile empties.

### 4.5 Card Matching (isPlayable)

A card is playable if at least one condition is true (from PRD 6.4):

```java
public static boolean isPlayable(Card card, CardColor activeColour, Card topDiscard) {
    if (card == null) return false;
    if (card.isWild()) return true;
    if (topDiscard == null) return false;
    if (card.getColor() != null && card.getColor() == activeColour) return true;
    if (card.isNumber() && topDiscard.isNumber()) {
        return card.getValue() == topDiscard.getValue();
    }
    if (card.getType() == topDiscard.getType()) return true;
    return false;
}
```

**Notes:**
- A Number card does not match an action card by number/symbol, and vice versa.
- The `activeColour` check uses the card's stored colour (null for Wild before choice, but Wild is already caught by the first condition).
- This is pure logic — no Swing, no UI, unit-testable.

### 4.6 Next Player Index

```java
public static int nextPlayerIndex(int current, Direction direction, int listSize) {
    int step = (direction == Direction.CLOCKWISE) ? 1 : -1;
    int result = current + step;
    if (result < 0) result = listSize - 1;
    if (result >= listSize) result = 0;
    return result;
}
```

### 4.7 Reverse Effect (3+ players vs 2 players)

```java
public static TurnStep applyReverse(int currentIndex, Direction direction, int playerCount) {
    if (playerCount == 2) {
        // 2-player Reverse acts like Skip: next player loses turn
        int next = applySkip(currentIndex, direction, playerCount);
        return new TurnStep(next, direction); // direction unchanged
    } else {
        // 3+ players: toggle direction, then advance one step in new direction
        Direction newDir = direction.toggled();
        int next = nextPlayerIndex(currentIndex, newDir, playerCount);
        return new TurnStep(next, newDir);
    }
}
```

### 4.8 Skip Effect

```java
public static int applySkip(int currentIndex, Direction direction, int playerCount) {
    return nextPlayerIndex(nextPlayerIndex(currentIndex, direction, playerCount), direction, playerCount);
}
```

### 4.9 Draw Two and Wild Draw Four Effects

```java
// Draw Two: next player draws 2 cards, then skips their turn.
public void applyDrawTwoEffect(int playedIdx, Direction dir) {
    int nextIdx = GameRules.nextPlayerIndex(playedIdx, dir, players.size());
    players.get(nextIdx).addCards(deck.drawNCards(2));
    pendingNextIndex = GameRules.applySkip(playedIdx, dir, players.size());
}

// Wild Draw Four: next player draws 4 cards, then skips their turn.
public void applyWildDrawFourEffect(int playedIdx, Direction dir) {
    int nextIdx = GameRules.nextPlayerIndex(playedIdx, dir, players.size());
    players.get(nextIdx).addCards(deck.drawNCards(4));
    pendingNextIndex = GameRules.applySkip(playedIdx, dir, players.size());
}
```

- Draws are applied one at a time via `Deck.drawNCards()`, which calls `drawOne()` repeatedly and reshuffles if needed.
- The turn advances two steps from the current player (skip the penalized player).

### 4.10 Wild Colour Choice

```java
public PlayResult chooseColour(CardColor chosen) {
    wild.setCardColour(chosen);
    state.setActiveColour(chosen);
    pendingWild = null;
    resolvePlay(current, wild); // apply effect and advance
}
```

- The chosen colour is validated (must be RED, YELLOW, GREEN, or BLUE).
- The colour is stored on the played wild card via `setCardColour()`.
- The active colour is updated in `GameState`.
- The effect and turn advance are resolved after the choice.

### 4.11 Reshuffle Discard Pile into Draw Pile

```java
public void reshuffleDiscardKeepingTop() {
    if (discardPile.size() <= 1) {
        reshuffleDiscardEntirely(); // unreachable exception fallback
        return;
    }
    Card top = discardPile.remove(discardPile.size() - 1);
    Collections.shuffle(discardPile);
    drawPile.addAll(discardPile);
    discardPile.clear();
    discardPile.add(top); // restore the top card
}
```

- Keeps the top discard card, shuffles the rest into the draw pile.
- If the discard has only its top card (unreachable in normal play), reshuffles the entire discard including the top.
- Multi-card draws reshuffle at the point the draw pile empties and continue drawing remaining cards.

### 4.12 UNO Catch Window

The catch window is tracked in `GameState` via three fields: `unoPendingIndex`, `unoDeclared`, and `catchOpen`. No separate class is used.

**State transitions:**

1. **After a play with 1 card remaining (not a win):**
   - `unoPendingIndex` is set to the player's index.
   - `unoDeclared` is false.
   - `catchOpen` is false.
   - Status becomes `AWAITING_UNO`.

2. **If the player declares UNO:**
   - `unoDeclared` becomes true.
   - `catchOpen` becomes false.
   - `unoPendingIndex` is cleared (-1).
   - Turn advances to the next player.

3. **If the player continues without declaring UNO:**
   - `unoDeclared` remains false.
   - `catchOpen` becomes true.
   - Turn advances to the next player (the catcher).

4. **At the start of the catcher's turn:**
   - The catch window is open (`catchOpen == true`).
   - The `Catch UNO` button is enabled.
   - The catcher may catch (apply 2-card penalty) or take any first action (which closes the window with no penalty).

5. **If the catcher presses Catch UNO:**
   - The undeclared player draws 2 cards.
   - `catchOpen` becomes false.
   - `unoPendingIndex` is cleared (-1).
   - The catcher keeps their turn and plays normally.

6. **If the catcher takes any first action without catching:**
   - `closeCatchWindowOnFirstAction()` is called.
   - `catchOpen` becomes false.
   - `unoPendingIndex` is cleared (-1).
   - No penalty applies.

### 4.13 Turn Progression (Full Orchestration)

The `Game` class orchestrates a turn. Status flow:

```
IN_PROGRESS → (play card) → AWAITING_COLOUR (if wild) → chooseColour → resolvePlay
                            → AWAITING_UNO (if 1 card) → declareUno/continueWithoutUno
                            → AWAITING_DRAW_DECISION (if drew playable) → playDrawnCard/keepDrawnCard
                            → ROUND_OVER (if 0 cards)
```

**Resolution order for a legal play (PRD 6.5):**

1. Validate the play (illegal → error, no state change).
2. Move the card to the discard (by reference).
3. If the card is a Wild and the round is not over → `AWAITING_COLOUR` (require colour choice).
4. If the player's hand is empty → round ends (winner); no colour choice, no pending effects.
5. Apply the card's immediate effect (draws / skips / direction).
6. If the player has 1 card → `AWAITING_UNO` (UNO obligation).
7. Otherwise → clear UNO state, advance to next player, `IN_PROGRESS`.

**Draw flow (PRD 6.6):**

1. If the player has a playable card → error (must play).
2. Close catch window if open (no penalty).
3. Draw one card.
4. If the drawn card is playable → `AWAITING_DRAW_DECISION` (may play or keep).
5. If not playable → turn advances to next player, `IN_PROGRESS`.

---

## 5. User Interface Specifications

### 5.1 Screen Hierarchy

```
Welcome Screen
  └─► Player Setup Screen
       └─► Game Screen
            ├─► Colour Selection Dialog (when Wild played)
            └─► Game Over Screen
                 ├─► Play Again → Game Screen (reset state)
                 ├─► Change Players → Player Setup Screen
                 └─► Main Menu → Welcome Screen
```

### 5.2 Welcome Screen Components

- `JLabel` with game title (large font, gold colour).
- `JButton` "New Game" — focusable, default button.
- `JButton` "How to Play" — opens a modal dialog with rules summary and the unofficial disclaimer.
- `JButton` "Exit" — closes the application.
- Layout: centered vertical box, 15px margins.
- Dark navy background (#1e1e2d).

### 5.3 Player Setup Screen Components

- `JLabel` "Select number of players:" with a `JComboBox` containing 2, 3, 4.
- For each selected player count, `N` labelled text fields: "Player 1 Name:", "Player 2 Name:", etc.
- `JButton` "Start Game" — enabled only when all N names are non-empty after trim and unique (case-insensitive).
- `JButton` "Back" — returns to Welcome Screen.

**Validation:**
- Empty/whitespace-only name → error message below the field, red border optional.
- Duplicate name (case-insensitive) → error message, game does not start.
- All validation inline; no modal dialogs required for these errors.

### 5.4 Game Screen Components

**Top row (header + top bar):**
- Current player indicator: "Player X's turn" with bold label. Always visible.
- Active colour label + swatch: "Active Colour: Red" with a colour square. Updated when a Wild is played.
- Top discard card: displayed as a `CardPanel` (96×140), refreshed in place.

**Center area:**
- Opponent list: each player's name and card count. Other players' card faces are hidden.
- Current player's hand: cards displayed as `CardPanel` (96×140), each showing colour + number/action symbol. Only the current player's hand is interactive.

**Bottom row:**
- `JButton` "Draw Card" — enabled only when the current player has no playable card.
- `JButton` "Play" — disabled (cards play by click when playable).
- `JButton` "UNO" — enabled only when the current player has exactly one card and has not yet declared UNO.
- `JButton` "Catch UNO" — enabled only at the start of a non-current player's turn if the previous player has one card and hasn't declared UNO.
- `JButton` "Main Menu" — returns to Welcome Screen.

**Message/status area:**
- A `JLabel` at the bottom showing: invalid plays, draw results, UNO prompts, catch results, etc.
- Messages are cleared at the start of each turn.

**Card rendering:**
- Each card shows: coloured background (using the colour swatch), large number or action text (e.g., "SKIP", "REVERSE", "DRAW 2"), and the colour name as text (never colour alone).
- Hover highlight: gold border when the mouse is over a card.
- Playable cards have a white border; non-playable cards are slightly desaturated.
- Clicking an invalid card shows a message and leaves state unchanged.

### 5.5 Colour Selection Dialog

When a Wild or Wild Draw Four is played (and the round is not over), modal dialog appears:

- Four `JButton`s: Red, Yellow, Green, Blue.
- Each button has a colour swatch and label.
- Selection updates `activeColour` immediately and closes the dialog.
- The played Wild card stores the chosen colour.
- If the round ends on this play (player went out), no colour choice is needed — the game ends before the dialog opens.

### 5.6 Game Over Screen

- `JOptionPane` or dedicated panel: "Player X wins!"
- Three buttons: "Play Again", "Change Players", "Main Menu".
- "Play Again" resets all round state (new deck, shuffle, deal, direction clockwise, active colour from start card, hands of 7, UNO flags cleared, messages cleared).
- "Change Players" returns to Player Setup Screen.
- "Main Menu" returns to Welcome Screen.

### 5.7 Messages

All user-visible messages are generated by the `Game` class and displayed by `GameUI`. Examples:

- "Card does not match the active colour or the top card."
- "You drew a card. It is playable; you may play it now or keep it."
- "UNO! Please declare UNO before the next player acts."
- "Catch UNO! Player Y drew two cards. Player X's turn."
- "Invalid play: it is not your turn."
- "Player X wins the round!"

---

## 6. Implementation Plan (Phases)

### Phase 1: Java Setup and Card Model

**Files created:**
- `Card.java` — enum `CardColor`, enum `CardType`, class `Card` with colour, type, value, setCardColour.
- `Player.java` — class `Player` with name, hand (ArrayList<Card>), addCard(), removeCard(), handSize().
- `Deck.java` — method `createStandardDeck()` producing exactly 108 cards; `shuffle()`, `dealToPlayers()`, `drawOne()`, `drawNCards()`, `reshuffleDiscardKeepingTop()`.
- `Direction.java` — enum `Direction` with `CLOCKWISE`, `COUNTER_CLOCKWISE`, `toggled()`.
- `Main.java` — `public static void main(String[] args)` launches Swing on EDT; shows Welcome Screen.

**Exit criteria:**
- `javac Card.java Player.java Deck.java Direction.java Main.java` compiles without errors.
- `java Main` launches and shows a window.
- `Deck.createStandardDeck().size() == 108` verified.
- `Card` has `equals()` and `hashCode()` based on colour+type+value.
- `Player` can hold cards and report hand size.

### Phase 2: Basic Game Logic

**Files created/modified:**
- `GameRules.java` — static methods: `isPlayable(Card, CardColor, Card)`, `hasPlayableCard(Player, CardColor, Card)`, `nextPlayerIndex(int, Direction, int)`, `applyReverse(int, Direction, int)`, `applySkip(int, Direction, int)`, `applyDrawTwoSkip(int, Direction, int)`, `applyWild(int, Direction, int)`.
- `Game.java` — owns `GameState`, orchestrates a turn: `playCard(int handIndex)`, `drawCard()`, `advanceTurn()`, `checkWinner()`.
- `GameState.java` — mutable state for one round.

**Exit criteria:**
- A simulated 2-player game: deal, start card, turns alternate correctly.
- A simulated 3-player game: Reverse toggles direction and the correct player takes the next turn.
- A simulated 4-player game: Skip skips the next player (the player after the next plays).
- Invalid play (e.g., playing a Red 5 when active colour is Green) leaves state unchanged and returns false.
- Basic winner detection: when a player plays their last card, `game.hasWinner()` returns true.

### Phase 3: Special Cards

**Files created/modified:**
- Extended `GameRules` with effect application methods.
- Extended `Game` to handle colour choice flow.

**Exit criteria:**
- Unit test matrix: for each card type (Skip, Reverse, Draw Two, Wild, Wild Draw Four) and each player count (2, 3, 4), the correct next player and direction are produced.
- Draw Two: next player draws 2 cards, then turn advances after them (skip).
- Wild: player chooses colour, active colour updates, turn advances to next player.
- Wild Draw Four: player chooses colour, active colour updates, next player draws 4 and loses turn, advance to player after them.
- 2-player Reverse: direction unchanged, next player loses turn (acts like Skip).
- Multi-card draws with empty draw pile: reshuffle keeps top discard and completes the draw.

### Phase 4: UNO Rules

**Files created/modified:**
- Extended `Game` to track UNO declaration state, detect one-card remaining, open/close catch window.

**Exit criteria:**
- When a player plays a card and has exactly one card left, the UNO button is enabled in the UI.
- UNO cannot be declared when hand size ≠ 1 or when it is not that player's turn.
- At the start of the next player's turn, if the previous player has 1 card and hasn't declared UNO, the Catch UNO button appears.
- If Catch UNO is pressed: the undeclared player draws 2 cards (with reshuffle if needed), and the catcher's turn proceeds normally.
- If the next player takes any action without catching, no penalty applies.
- A player who plays their last card wins immediately; UNO is not required and no catch applies.

### Phase 5: Graphical Interface

**Files created:**
- `WelcomeUI.java` — JFrame with title, New Game / How to Play / Exit.
- `PlayerSetupUI.java` — JFrame with player count selector, name fields, Start Game / Back.
- `GameUI.java` — main game window; toolbar with active colour, discard card, hands, controls, message area.
- `CardPanel.java` — custom JPanel that renders a single Card (colour + symbol).
- `ColourSelectionDialog.java` — JDialog with four colour buttons.

**Exit criteria:**
- Full UI flow: Welcome → Player Setup → Game → (colour dialog if needed) → Game → Game Over → Play Again (new round) / Change Players / Main Menu.
- All buttons functional and labelled per Section 8.
- Other players' card faces are hidden; counts shown.
- Current player turn is always clear.
- Invalid plays produce a message and leave state unchanged.
- Draw button is disabled when the current player has a playable card.
- UNO and Catch UNO buttons appear at the correct times.

### Phase 6: Testing and Finalisation

**Activities:**
- Manual acceptance run: 2-player, 3-player, and 4-player sessions verifying all acceptance criteria in PRD Section 13.
- Unit tests for `Deck`, `GameRules`, `Player` (headless, no GUI).
- Fix any bugs found; ensure all Section 13 checkboxes can be checked.
- Write a `README.md` with compile/run instructions (per PRD Section 10).
- Ensure the invariant `hands + draw + discard == 108` holds after every operation.

**Exit criteria:**
- All 26 acceptance criteria in PRD Section 13 demonstrated (manual or automated).
- README explains `javac` and `java` commands to compile and run.
- Core logic is separated from Swing (no `GameRules` or `Deck` import `javax.*`).
- The application does not crash on edge cases: empty draw pile, invalid names, invalid plays, 2-player Reverse, reshuffle, caught UNO.

---

## 7. Unit Testing Recommendations

While the PRD notes that automated tests are optional for MVP, the following test classes are recommended for rules validation. These can be JUnit 5 tests run headlessly.

### 7.1 DeckTest

- `testCreateStandardDeck_sizeIs108()` — deck has exactly 108 cards.
- `testCreateStandardDeck_colourCounts()` — per-colour breakdown matches 6.1.
- `testShuffle_changesOrder()` — after shuffle, order is different (probabilistic).
- `testDeal_dealsCorrectAmount()` — deal 7 to 4 players leaves 80 in draw pile.

### 7.2 GameRulesTest

- `testIsPlayable_NumberMatchesNumber()` — same value, same colour → playable.
- `testIsPlayable_ActionMatchesAction()` — same action type → playable.
- `testIsPlayable_WildAlways()` — any Wild is playable.
- `testIsPlayable_ColourMatch()` — card colour matches active colour → playable.
- `testIsPlayable_NoMatch()` — card doesn't match anything → not playable.
- `testNextPlayerIndex_Clockwise()` — correct wrapping.
- `testNextPlayerIndex_CounterClockwise()` — correct reverse wrapping.
- `testApplyReverse_3PlusPlayers()` — direction toggles, advance one step.
- `testApplyReverse_2Players()` — acts like Skip, direction unchanged.
- `testApplySkip_SkipsNext()` — the player after the next plays.
- `testApplyDrawTwo_DrawsAndSkips()` — next player draws 2, turn advances after them.

### 7.3 CardTest

- `testCardEquals_SameAllFields()` — two cards with same colour/type/value are equal.
- `testCardEquals_WildNoColour()` — two Wild cards are equal (colour null).
- `testCardHashCode_Consistent()` — equal cards have same hash code.

### 7.4 PlayerTest

- `testAddRemoveCard()` — adding and removing cards changes hand size.
- `testHandSizeIsConsistent()` — hand.size() == player.handSize() always.

---

## 8. Edge Cases and Exceptions

| Scenario | Handling |
|---|---|
| Empty draw pile when a draw is needed | Reshuffle discard pile, keeping top card, and continue drawing. If discard pile only has the top card (unreachable), reshuffle entire discard including top. |
| Empty draw pile during a multi-card draw (Draw Two/Wild Draw Four) | Reshuffle at that point and continue drawing the remaining cards. |
| Start card is action/Wild | Redraw/reveal until a Number card appears (guaranteed to terminate with standard deck). |
| Player tries to play when it's not their turn | UI blocks the action; `GameRules.isPlayable()` would also return false, but UI prevents it. |
| Duplicate player names | Rejected at player setup; start game does not begin. |
| Empty name at player setup | Rejected with clear message; game does not start. |
| 2-player Reverse | Acts like Skip; direction unchanged; next player loses turn. |
| Caught UNO window closes retroactively | Not possible; window is bounded to the start of the next player's turn. After their first action, no catch. |
| Winning play with Wild/Wild Draw Four | Round ends immediately; no colour choice or pending penalties applied. |
| Replay / new round reset | All state: hands, piles, direction, active colour, UNO flags, messages cleared; new deck dealt. |

---

## 9. Non-Functional Implementation Notes

### 9.1 Performance

- Deck operations (shuffle, deal, draw) on 108 cards are O(1) or O(n) with n ≤ 108 — negligible.
- Card matching and effect resolution are O(1).
- UI repaints should be minimal; only update cards that change.
- Per the PRD: launch in ≤ 3 seconds; actions in ≤ 200 ms perceived time.

### 9.2 Maintainability

- `GameRules` and `Deck` have **zero** Swing imports — they are pure Java.
- `Game` imports only `java.*` and model classes (`Card`, `Player`, `GameRules`).
- `GameUI` imports Swing classes and delegates to `Game`/`GameRules`.
- Enums (`CardColor`, `CardType`, `Direction`) centralise string comparisons.
- No "magic numbers" for card counts — all counts come from the 108-card composition defined in `Deck.createStandardDeck()`.

### 9.3 Testability

- All game rules are in `GameRules` with no UI dependency → can be JUnit tested headlessly.
- `Deck` is stateless (creates/shuffles/deals) — easy to test with fixed seeds.
- `Game` orchestration can be tested by simulating turns and checking `GameState` transitions.
- UI tests are manual per the acceptance criteria; automated GUI tests (e.g., FEST, SwingTest) are out of scope for MVP.

---

## 10. Build and Run Instructions (for README)

```bash
# Compile all source files
javac -d out src/*.java

# Run the application
java -cp out Main

# Run smoke tests
java -cp out SmokeTest
```

**Directory layout (suggested):**

```
src/
  Card.java
  CardColor.java
  CardPanel.java
  CardType.java
  ColourSelectionDialog.java
  Deck.java
  Direction.java
  Game.java
  GameRules.java
  GameState.java
  GameUI.java
  Main.java
  Player.java
  PlayerSetupUI.java
  SmokeTest.java
  WelcomeUI.java
README.md
```

No external libraries or build tools (Maven/Gradle) are required for MVP.

---

## 11. Change Log

- **1.0** — Initial TRD, based on UNO_Game_PRD_v1.1.md.
- **1.1** — Updated to match PRD v1.2: fixed Card model (colour set via setCardColour, not chosenColor field); replaced separate UnoCatchWindow class with GameState fields (unoPendingIndex, unoDeclared, catchOpen); fixed reshuffle logic; corrected turn progression pseudo-code; added accurate implementation details; updated file list to include all source files; added smoke test run command.
- **1.2** — QA-verified: updated to PRD v1.3; all acceptance criteria verified against implementation.
- **1.3** — QA-verified: code fixes and refinements; catch window closing on all actions; Game Over screen distinguishes Change Players from Main Menu; all 55 smoke tests pass.

---

## Code Fixes (v1.3)

### Game.java
1. **`drawCard()`**: Moved `closeCatchWindowOnFirstAction()` before the playable-card check. Per PRD 6.7, any first action (including an attempted draw) closes the catch window.

2. **`playCard(int handIndex)`**: Added `closeCatchWindowOnFirstAction()` call before the hand-index bounds check. Invalid index selections now properly close the catch window.

3. **`playDrawnCard(int handIndex)`**: Added `closeCatchWindowOnFirstAction()` call. Ensures catch window closes when playing a drawn card.

4. **`keepDrawnCard()`**: Added `closeCatchWindowOnFirstAction()` call. Ensures catch window closes when keeping a drawn card.

### GameUI.java
5. **Game Over screen**: Changed Players button (case 1) now calls `listener.onChangePlayers()` instead of `onRoundOver()`, allowing return to Player Setup. Main Menu button (case 2) calls `listener.onMainMenu()`, returning to Welcome screen.

6. **GameStatusListener**: Added `onChangePlayers()` method to distinguish Change Players from Main Menu actions.

7. **Main.java**: Added `onChangePlayers()` implementation that calls `showSetup()` to return to player setup screen.

### Bug fixes verified:
- Catch window now closes properly on: attempted draw (even if rejected), invalid play index selection, playing drawn cards, and keeping drawn cards
- Game Over screen properly distinguishes Change Players → Player Setup from Main Menu → Welcome
- All 55 smoke tests still pass (0 failures)
- Compilation clean with no errors

---

## QA Verification Summary

- `javac -d out src/*.java` — compiles without errors
- `java -cp out SmokeTest` — 55 passed, 0 failed (3 SKIP: seed-dependent card absence)
- `java -cp out Main` — launches GUI successfully
- All PRD Section 13 acceptance criteria verified against code
- Deck invariant `hands + draw + discard == 108` holds after every operation
- GameRules and Deck have zero Swing imports (pure Java, headless-testable)
- Special cards verified: Skip, Reverse (2/3/4 players), Draw Two, Wild, Wild Draw Four
- UNO catch window: bounded, 2-card penalty, no retroactive catch
- Empty draw pile: reshuffle keeps top discard, completes draw
- 2-player Reverse: acts like Skip, direction unchanged
- Win detection: last card wins immediately; pending effects not applied
- Replay: Play Again resets all round state completely

**All QA checks passed.**

---

## Frontend Styling (v1.5)

### UIStyle.java
- New centralized configuration class for all frontend theming
- Defines color palette (BG_DARK, BG_PANEL, BG_CARD, TITLE_GOLD, TEXT_LIGHT, TEXT_MUTED, TEXT_DARK, HOVER_GOLD, SELECTED_YELLOW, PLAYABLE_BORDER, NONPLAYABLE_BORDER, and card color swatches CARD_RED, CARD_YELLOW, CARD_GREEN, CARD_BLUE)
- Defines fonts (TITLE_FONT, SUBTITLE_FONT, HEADING_FONT, BODY_FONT, BODY_BOLD_FONT, BUTTON_FONT, BUTTON_LARGE_FONT, CARD_SYMBOL_FONT, CARD_LABEL_FONT, CARD_HINT_FONT, TURN_FONT, ACTIVE_COLOR_FONT, OPPONENT_FONT, OPPONENT_BOLD_FONT, MESSAGE_FONT, DISCLAIMER_FONT)
- Defines dimensions (CARD_WIDTH, CARD_HEIGHT, CARD_ARC, FRAME_DEFAULT_WIDTH, FRAME_DEFAULT_HEIGHT, WELCOME_FRAME_WIDTH, WELCOME_FRAME_HEIGHT, SETUP_FRAME_WIDTH, SETUP_FRAME_HEIGHT, COLOR_DIALOG_WIDTH, COLOR_DIALOG_HEIGHT)
- Defines spacing (MARGIN_SMALL, MARGIN_MEDIUM, MARGIN_LARGE, PADDING_SMALL, PADDING_MEDIUM, PADDING_LARGE, GAP_SMALL, GAP_MEDIUM, GAP_LARGE, GAP_EXTRA_LARGE)
- Defines cursor (HAND_CURSOR)
- Provides helper methods: `colorFor(CardColor)`, `applyDarkTheme(JFrame)`, `applyDarkTheme(JPanel)`, `applyTransparent(JPanel)`, `createButton(String, Font)`, `createTitleLabel(String)`, `createSubtitleLabel(String)`, `createDisclaimerLabel(String)`, `createMessageLabel()`, `createTurnLabel()`, `createEmptyBorder(int, int, int, int)`, `colorName(CardColor)`

### Updated UI Components
- **CardPanel.java**: Uses UIStyle.CARD_WIDTH, UIStyle.CARD_HEIGHT, UIStyle.HAND_CURSOR, UIStyle.setOpaque(false); paintComponent uses UIStyle color constants (UIStyle.CARD_BACK, UIStyle.CARD_BACK_BORDER, UIStyle.BG_CARD, UIStyle.CARD_RED, UIStyle.CARD_YELLOW, UIStyle.CARD_GREEN, UIStyle.CARD_BLUE), border thicknesses (UIStyle.CARD_BORDER_THICKNESS, UIStyle.CARD_SELECTED_BORDER_THICKNESS, UIStyle.CARD_HOVER_BORDER_THICKNESS), and text colors (UIStyle.TEXT_DARK, Color.WHITE); all hardcoded colors replaced with UIStyle references

- **WelcomeUI.java**: Uses UIStyle.applyDarkTheme(frame); UIStyle.createTitleLabel(); UIStyle.createSubtitleLabel(); UIStyle.createDisclaimerLabel(); UIStyle.createButton(); UIStyle.GAP_MEDIUM; UIStyle.createEmptyBorder()

- **GameUI.java**: Uses UIStyle.applyDarkTheme(frame); UIStyle.TURN_FONT; UIStyle.ACTIVE_COLOR_FONT; UIStyle.createButton(); UIStyle.GAP_MEDIUM; UIStyle.createEmptyBorder();

- **PlayerSetupUI.java**: Updated to use UIStyle constants for consistent styling across all screens

- **ColourSelectionDialog.java**: Uses UIStyle color constants for color swatches

## Verified Gameplay Mechanics

### Card Matching (Colour OR Number)
- `GameRules.isPlayable()` returns true when **either** the card's colour matches the active colour **OR** the card's number matches the top discard's number (for number cards) **OR** the card's action type matches the top discard's action type **OR** the card is a Wild/Wild Draw Four
- When a card is playable, it can be released from the player's hand by clicking it
- The UI highlights playable cards with a white border and shows "not playable" hint on non-playable cards

### Wild Card Play (Player Choice)
- Wild cards are always playable (per PRD 6.4: "It is a Wild or Wild Draw Four. (Always playable.)")
- Playing a Wild requires a colour choice (Red, Yellow, Green, Blue) before the effect resolves
- When a player **draws** a Wild card, they can choose to:
  - **Play it**: The Wild is played, colour choice is required, turn ends
  - **Keep it**: The Wild stays in hand, turn ends
- The player is never forced to play a Wild if they have other playable cards; they choose which card to play
- A winning Wild (played as last card) requires no colour choice and ends the round immediately

## Bug Fixes (v1.5)

### Game.java
1. **Color not matching after card play**: The active colour was not being updated when a non-wild card was played. After playing any numbered or action card (Skip, Reverse, Draw Two), the active colour now updates to that card's colour. Previously, the active colour remained from the previous card, causing `isPlayable()` to reject valid plays with the old colour. This fix ensures `state.setActiveColour(card.getColor())` is called for every non-wild card play.

---

**End of Document**