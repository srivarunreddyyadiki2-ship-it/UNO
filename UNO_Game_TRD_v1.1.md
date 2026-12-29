# Technical Requirements Document (TRD)
## UNO — Local Multiplayer Card Game

**Document Version:** 2.0 (Part I: Java desktop, Part II: Web Edition)
**Based on:** UNO_Game_PRD_v1.4.md (Part I) and UNO_Game_PRD_v1.2.md v2.0 (Part II)
**Status:** Part I QA-verified; Part II implemented and deployed in Podman
**Date:** 2026-12-29

---

## 1. Introduction

This Technical Requirements Document (TRD) translates the Product Requirements Document v1.2 into concrete technical specifications for implementation. It specifies the data models, algorithms, class interfaces, and implementation details needed to build the UNO-style card game.

The project targets **Java SE 17 LTS** with **Java Swing** for the graphical interface. No external libraries are required for MVP.

> **Scope note for v2.0:** Part I (Sections 1–11) is the Java desktop edition. Part II (Sections 12–22) is the Web Edition now used on PCs and phones. Part II is authoritative where the two differ.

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
- **2.0** — Added Part II: Web Edition (Node.js server, WebSocket rooms, AI 1 vs 1, +4 stacking, 20-second turn timer, 5-second UNO prompt, SQLite, Podman container, LAN forwarder).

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

# Part II — Web Edition (v2.0)

## 12. Web Edition Architecture

The Web Edition has three parts: a browser client, one Node.js server in a container, and an optional LAN forwarder on Windows.

```
PC browser / phone browser (HTML, CSS, JavaScript)
        |  HTTP (REST + static files) and WebSocket, same origin
        v
Windows host port 3001: web/tools/lan-proxy.js (TCP forwarder, 0.0.0.0:3001 -> 127.0.0.1:3000)
        |
Podman port 3000 -> container uno-web (node:24-bookworm-slim)
        |
Node.js process: server.js (Express 5 + ws)
  - express.static('../frontend') with Cache-Control: no-store
  - REST API: /api/users, /api/games, /api/games/:roomCode/join
  - WebSocket server: rooms Map, per-room Game instance, AI timers
  - db.js: better-sqlite3 database at /app/web/database/uno.db
             (named volume uno-web-data)
```

Key design points:

- One WebSocket connection per device. The server sends each device the public game state plus only that device's hand.
- All rooms and live games are in memory in the `rooms` Map. The SQLite database is used by the REST API only.
- The server listens on `0.0.0.0:3000`. Inside the Podman container the same port is used.
- No build step for the frontend. Files are served directly.
- Static file root is `../frontend` relative to the process working directory, so the server must run from `web/backend` (the container working directory is `/app/web/backend`).

### 12.1 File Map

| File | Role |
|---|---|
| `web/backend/server.js` | Express app, HTTP and WebSocket server, rooms, host rules, AI scheduling, REST API. |
| `web/backend/gameLogic.js` | `Game` class, deck creation, rules, +4 stacking, timers, public state. |
| `web/backend/ai.js` | AI decision logic: `decideAction(game, idx)`, `bestColour(hand)`. |
| `web/backend/db.js` | SQLite schema with `better-sqlite3`. |
| `web/backend/package.json` | Dependencies: `express` 5.x, `ws` 8.x, `better-sqlite3` 13.x, `cors` 2.x, `uuid` 14.x. |
| `web/frontend/index.html` | Screens: Welcome, Lobby, Game, Game Over, colour picker, shuffle overlay, confetti layer. |
| `web/frontend/setup.html` | New Game page: name, Create Room, Join Room, Play vs AI. |
| `web/frontend/setup.js` | `PlayerSetup` class: button state and navigation. |
| `web/frontend/game.js` | `UNOGame` class: WebSocket client, state rendering, countdown, animations. |
| `web/frontend/style.css` | Theme, layout (`100dvh`), animations, small-screen media query. |
| `web/Containerfile` | Multi-stage container build. |
| `web/.containerignore` | Excludes `node_modules`, logs, and SQLite journal files from the build context. |
| `web/tools/lan-proxy.js` | User-space TCP forwarder for LAN access on Windows. |

---

## 13. Web Data Models

### 13.1 Card

```js
{
  color: 'RED' | 'YELLOW' | 'GREEN' | 'BLUE' | null, // null only for a wild before colour choice
  type: 'NUMBER' | 'SKIP' | 'REVERSE' | 'DRAW_TWO' | 'WILD' | 'WILD_DRAW_FOUR',
  value: number | null,   // 0-9 for NUMBER, otherwise null
  symbol: string            // '0'-'9', '⊘', '↻', '+2', 'Wild'/'W+4' or colour initial
}
```

`symbolFor(type, value, color)`: numbers use the digit; SKIP uses `⊘`; REVERSE uses `↻`; DRAW_TWO uses `+2`; WILD uses `Wild` before colour and the first letter of the chosen colour after; WILD_DRAW_FOUR uses `W+4` before colour and the colour initial after.

### 13.2 Game Object (`gameLogic.js`)

| Field | Meaning |
|---|---|
| `players` | Array of `{ id, name, hand: [], connected }`. Seats are stable for the whole round. |
| `drawPile`, `discardPile` | Card arrays. Cards move between hands and piles. |
| `direction` | `'CW'` or `'CCW'`. Starts `'CW'`. |
| `currentPlayerIndex` | Seat of the player whose turn it is. |
| `activeColor` | Active colour, set from the start card and from plays/colour choices. |
| `pendingWild` | Wild card waiting for a colour choice. |
| `status` | `'IN_PROGRESS'`, `'AWAITING_COLOUR'`, `'AWAITING_UNO'`, or `'ROUND_OVER'`. |
| `unoPendingIndex` | Player with one card who must declare UNO; `-1` when none. |
| `unoDeclared` | `Set` of seats that declared UNO. |
| `unoTimer`, `turnTimer` | Node.js timer handles. |
| `pendingNextIndex` | Next seat to move to after the current turn finishes; `-1` when none. |
| `pendingDrawCount` | Accumulated +4 chain penalty (0 when no chain). |
| `hasDrawn` | True when the current player already drew this turn and may still play or keep. |
| `winner` | Winning player object, or `null`. |
| `turnDeadline` | Timestamp when the current 20-second turn ends. |

### 13.3 Room Object (`server.js`)

```js
room = {
  code,                  // 6-character upper-case room code
  hostWs,                // socket of the host
  players: [{ name, ws, isBot? }],
  clients: Map<ws, playerIndex>,
  game: Game | null,
  isAI: boolean,
  aiTimer: Timeout | null
}
```

- `AI_INDEX = 1`. In an AI room the AI is at seat 1 with `ws: null, isBot: true`.
- `rooms = new Map()` holds all open rooms.
- Seat index is the index in `room.players`. Seats stay stable during a game.

### 13.4 Public State and Private Hand

`getPublicState()` returns:

```js
{
  players: [{ id, name, cardCount, isCurrent, connected }],
  currentPlayerIndex, activeColor, topDiscard, direction, status,
  hasDrawn, pendingDrawCount, unoPendingIndex,
  turnSecondsLeft,   // 0 unless IN_PROGRESS
  winner
}
```

`getGameStateFor(playerIndex)` adds `yourIndex` and `hand` (only that player's hand). `broadcastState` sends this object to each device. No device receives another player's card faces.

---

## 14. Game Engine (`gameLogic.js`)

### 14.1 Constants and Deck

- `COLORS = ['RED', 'YELLOW', 'GREEN', 'BLUE']`.
- `TURN_TIME_MS = 20000` (20 seconds).
- `createDeck()` builds 108 cards: per colour one 0, two each of 1–9, two each of SKIP, REVERSE, DRAW_TWO; plus 4 WILD and 4 WILD_DRAW_FOUR.
- `shuffle(arr)` is a Fisher–Yates shuffle.

### 14.2 Setup (`init()`)

1. Shuffle a fresh 108-card deck into `drawPile`.
2. Deal 7 cards to each player.
3. Reveal from the draw pile until the card is `NUMBER`; each non-number card goes to the bottom and the pile is shuffled again. The first number card becomes the start card and sets `activeColor`.
4. Player at index 0 starts, direction `'CW'`.

### 14.3 Matching

`isPlayable(card, activeColor, topDiscard)` is true when:

1. the card is Wild or Wild Draw Four (always true), or
2. the card colour equals `activeColor`, or
3. both cards are NUMBER with the same value, or
4. both cards have the same non-number type (Skip on Skip, Reverse on Reverse, Draw Two on Draw Two).

`isPlayableForHand(card, activeColor, topDiscard, hand)` calls `isPlayable`. Wild Draw Four has no extra restriction: it is legal at any time, even when the hand holds a card of the active colour. The accept/challenge prompt was removed.

### 14.4 Turn Flow and Effects

`playCard(handIndex)`:

1. Reject a bad index (`'Invalid card index.'`).
2. If a +4 chain is pending and the card is not WILD_DRAW_FOUR, return `'Play a Wild Draw Four or take the cards.'`.
3. Reject a card that does not match (`'This card does not match the active colour or the top card.'`).
4. Move the card to the discard pile; clear `hasDrawn`.
5. If the hand is now empty: clear timers, set `winner`, set `status = 'ROUND_OVER'`. Pending effects are not applied.
6. If the card is not wild, set `activeColor = card.color`.
7. If the card is wild (WILD or WILD_DRAW_FOUR): set `pendingWild`, set `status = 'AWAITING_COLOUR'`, clear the turn timer, and wait for `chooseColour`.
8. Apply the effect, then `finishTurn(player)`.

`resolveEffect(card, player)`:

| Card | Effect |
|---|---|
| SKIP | `pendingNextIndex` is the player after the next player. |
| REVERSE (2 players) | `pendingNextIndex = playedIdx` (same player goes again; the opponent loses the turn). |
| REVERSE (3+ players) | Toggle `direction`, then next player in the new direction. |
| DRAW_TWO | Next player draws 2 cards; `pendingNextIndex` skips them. |
| NUMBER / WILD | Next player in the current direction. |
| WILD_DRAW_FOUR | `chooseColour` adds 4 to `pendingDrawCount`; next player faces the chain. |

`finishTurn(player)`:

- If the player now has exactly 1 card: clear the turn timer, set `unoPendingIndex`, set `status = 'AWAITING_UNO'`, and start the 5-second UNO timer. The turn moves only after UNO is declared or the timer resolves.
- Otherwise: apply the pending advance and call `beginTurn()`.

`applyPendingAdvance()` moves `currentPlayerIndex` to `pendingNextIndex` and, if that player is disconnected, calls `advanceToConnected()` to find the next connected seat.

### 14.5 +4 Stacking (`pendingDrawCount`)

- `chooseColour(colour)` validates the colour, stores it on the wild card, and sets `activeColor`. For WILD_DRAW_FOUR it does `pendingDrawCount += 4` and sets `pendingNextIndex` to the next seat.
- While `pendingDrawCount > 0`, `canPlay` and `playCard` allow only WILD_DRAW_FOUR. A non-+4 play returns the error above.
- `beginTurn()` loops while a penalty is pending: if the player at `currentPlayerIndex` has no WILD_DRAW_FOUR in hand, `takePenalty` gives all `pendingDrawCount` cards to that player, clears the count, and advances to the next connected seat so the player loses the turn. If the player has a +4, the loop stops and the turn starts normally.
- `drawCardForCurrent()` while a penalty is pending means "take the cards": it calls `takePenalty`, advances, and starts the next turn.
- On a turn timeout with a penalty pending, the player takes the whole chain; `hasDrawn` is not relevant.
- `takePenalty(playerIdx)` draws `pendingDrawCount` cards one at a time (using `drawCard` with reshuffle when the draw pile is empty), clears the count, and clears `hasDrawn`.
- The client shows ` | +4 chain: N cards` in the turn label when `pendingDrawCount > 0`.

### 14.6 Turn Timer

`beginTurn()`:

1. Clear any old turn timer. Return unless `status === 'IN_PROGRESS'`.
2. Resolve any +4 penalty as in 14.5.
3. Set `turnDeadline = Date.now() + TURN_TIME_MS` and a `setTimeout` for `TURN_TIME_MS`.
4. On timeout, if the turn is still active for the same seat: clear the deadline. If a +4 chain is pending, take the chain; else if `!hasDrawn`, draw 1 card. Clear `hasDrawn`, advance one seat, start the next turn, and call `onUpdate({ type: 'turn_timeout', playerIndex, playerName })`.

Timers are cleared on win, on `AWAITING_COLOUR`, on `AWAITING_UNO`, and when a room is deleted. Each broadcast includes `turnSecondsLeft` (seconds left, rounded up).

### 14.7 Drawing Flow

`drawCardForCurrent()`:

- If a +4 chain is pending: take the chain and pass the turn (see 14.5).
- If `hasDrawn` is true: error `'You already drew a card. Play a card or press Next.'`
- Otherwise draw 1 card into the hand. Compute whether any card in the hand is playable.
  - If yes: set `hasDrawn = true`. The player keeps the turn, may play any playable card, or press **Next** (`keepDrawnCard`) to keep the card and end the turn.
  - If no: move to the next seat at once.
- Drawing is allowed even when the player already holds a playable card. One draw per turn.

`keepDrawnCard()` requires `hasDrawn`, then advances the turn. `playDrawnCard()` plays the last card in hand if it is playable. The frontend normally plays any playable hand card with `play_card`.

`drawCard(playerIdx)` pops from `drawPile`. If the draw pile is empty it keeps the top discard, shuffles the rest into the draw pile, and continues.

### 14.8 UNO Flow

- `finishTurn` with 1 card starts `startUnoTimer(playerIdx)` with a 5000 ms timeout and sets `status = 'AWAITING_UNO'`.
- Timer expiry: if the same player still has 1 card, draw 2 cards for that player, clear `unoPendingIndex`, advance the turn, set `status = 'IN_PROGRESS'`, call `beginTurn()`, and call `onUpdate({ type: 'uno_penalty', playerIndex, playerName })`.
- `declareUno(playerIdx)` requires `status === 'AWAITING_UNO'`, matching `unoPendingIndex`, and hand size 1. It records the declaration, clears the timer, clears `unoPendingIndex`, advances, and starts the next turn.
- `catchUno(targetIdx)` requires the target to have 1 card and not have declared UNO. It draws 2 cards for the target and returns `{ success: true, penalty: 2 }`.
- The client enables **Say UNO** when `status === 'AWAITING_UNO' && unoPendingIndex === yourIndex`. It enables **Catch UNO** when `unoPendingIndex >= 0 && unoPendingIndex !== yourIndex`.

### 14.9 Disconnect Handling

`handleDisconnect(playerIdx)`:

- Mark the player `connected = false`; the seat stays in the game.
- If they were in `AWAITING_COLOUR`, call `chooseColour('RED')` so the game continues.
- If it was their turn in `IN_PROGRESS`, clear `hasDrawn` and advance to the next connected player, then `beginTurn()`.
- During `AWAITING_UNO`, the 5-second timer resolves the step.

The server calls this on WebSocket close, broadcasts `player_left`, and deletes the room when no clients remain.

---

## 15. AI Module (`ai.js`)

- `bestColour(hand)` counts card colours in the hand and returns the colour with the highest count. Ties use the order RED, YELLOW, GREEN, BLUE (the first maximum wins).
- `decideAction(game, idx)` returns an action for the AI seat, or `null`:
  - `AWAITING_UNO`: `declare_uno` when `unoPendingIndex === idx`.
  - `AWAITING_COLOUR` when it is the AI's turn: `choose_colour` with `bestColour(hand)`.
  - `IN_PROGRESS` and AI's turn: collect playable hand indexes with `game.canPlay(i)`.
    - If `pendingDrawCount > 0`: play a playable +4 if one exists; otherwise `draw_card` (take the chain).
    - Otherwise, if playable cards exist: sort by `TYPE_RANK` (`DRAW_TWO` 0, `SKIP` 1, `REVERSE` 2, `NUMBER` 3, `WILD` 4, `WILD_DRAW_FOUR` 5) and play the best.
    - If no playable card and `!hasDrawn`: `draw_card`; if already drawn: `keep_drawn`.
- `server.js` scheduling:
  - `isAITurn(room)` is true in an AI room when the AI is current in `IN_PROGRESS` or `AWAITING_COLOUR`, or is `unoPendingIndex` in `AWAITING_UNO`.
  - `scheduleAI(room)` sets a timer after 1100 ms (or 1800 ms for `AWAITING_UNO`, so the human can press Catch UNO). It runs only when no AI timer exists and it is the AI's turn.
  - `runAIMove(room)` calls `decideAction`, executes the action on `Game`, and broadcasts `ai_move` with the new state. Errors are ignored; the next broadcast retries if needed.
  - `clearAITimer` runs on new game start and when the empty room is deleted.
- `create_ai_room` creates a 2-seat room (human seat 0 = host, `AI` seat 1, `isAI: true`), creates the `Game` at once, and sends `game_started`. No lobby is shown.
- `start_game` in an AI room keeps players 0 and 1, so the bot seat stays in place for Play Again. Other rooms keep connected human players only. A game needs at least 2 players.

---

## 16. Server: REST API and WebSocket Protocol

### 16.1 REST API

| Method and path | Body | Result |
|---|---|---|
| `POST /api/users` | `{ username }` | Creates a user or returns the existing user with the same name. |
| `POST /api/games` | `{ roomCode?, playerCount? }` | Creates a `games` row. Uses the given code or a random 6-character code. |
| `POST /api/games/:roomCode/join` | `{ userId }` | Adds a `game_players` row if the game exists and has fewer than 4 players. Returns `gameId` and `playerIndex`. |

These endpoints use SQLite. The live WebSocket game flow does not read or write these tables. The REST API does not create in-memory rooms.

### 16.2 WebSocket Messages: Client → Server

Every message is JSON. Game actions may include `roomCode`. The frontend adds its stored `roomCode` to each message automatically.

| Type | Extra fields | Purpose |
|---|---|---|
| `create_room` | `playerName`, optional `roomCode` | Creates a room and makes the sender host. Fails if the code is in use. |
| `create_ai_room` | `playerName` | Creates a 1 vs 1 AI room, starts the game, and makes the sender host at seat 0. |
| `join_room` | `roomCode`, `playerName` | Joins an open room. Errors: room not found, game already started, room full (4), already in room. |
| `start_game` | `roomCode` | Host only. Starts or restarts a round with at least 2 players. |
| `play_card` | `handIndex` | Current player plays a hand card. |
| `choose_colour` | `colour` (`RED`/`YELLOW`/`GREEN`/`BLUE`) | Current player chooses the wild colour while `AWAITING_COLOUR`. |
| `draw_card` | — | Current player draws 1 card, or takes a pending +4 chain. |
| `play_drawn` | — | Current player plays the last card in hand (drawn card). |
| `keep_drawn` | — | Current player keeps the drawn card and ends the turn. |
| `declare_uno` | — | Player with pending UNO declares UNO. |
| `catch_uno` | optional `targetIndex` | Another player catches an undeclared one-card player. Default target is the previous seat in turn order. |

Server checks: the socket must belong to the room; the seat must be the current player for play/colour/draw actions; `declare_uno` must match `unoPendingIndex`; the target in `catch_uno` must be another player.

### 16.3 WebSocket Messages: Server → Client

Every game state message includes `roomCode`, `isHost`, and `state` (the per-device state from `getGameStateFor(index)`). `lobby_update` includes `roomCode`, `players` (names), `yourIndex`, and `isHost`.

| Type | When |
|---|---|
| `room_created` | Room created; includes `roomCode`. |
| `joined` | Join succeeded; includes `roomCode` and `playerIndex`. |
| `lobby_update` | Lobby changed (join, leave, host change). |
| `game_started` | First deal or new round (Play Again). |
| `ai_move` | The AI acted; the client re-renders the state. |
| `card_played` | A human played a card. |
| `card_drawn` | A human drew a card. |
| `colour_chosen` | A colour was chosen. |
| `drawn_played` | A drawn card was played. |
| `drawn_kept` | A drawn card was kept. |
| `uno_declared` | UNO declared. On an error, the server sends `{ type: 'uno_declared', result }` only to the sender. |
| `uno_caught` | Catch UNO succeeded. |
| `turn_timeout` | The 20-second turn timer ran out. |
| `uno_penalty` | The 5-second UNO timer ran out; 2-card penalty applied. |
| `player_left` | A socket closed during a game; includes `playerIndex` and `playerName`. |
| `error` | `{ type: 'error', message }` for invalid actions. |

Other server details:

- `create_room` names are cleaned: trimmed, at most 20 characters, fallback `Player 1`. `join_room` fallback is `Player N`. `create_ai_room` fallback is `Player`.
- New room codes are 6 characters from base-36 upper case; the server regenerates while the code is in use.
- When the host leaves the lobby, the next connected player becomes host. When the last client leaves, the room is deleted.
- WebSocket connect and close events are logged with the remote address.
- All HTTP responses include `Cache-Control: no-store` from a middleware placed before `express.static`.
- `PORT` is `process.env.PORT || 3000`; the server listens on `0.0.0.0`.

---

## 17. Frontend (`web/frontend`)

### 17.1 Screens and Flow

- `index.html` has five main areas: `#welcomeScreen`, `#lobbyScreen`, `#gameScreen`, `#gameOverScreen`, plus `#colourPicker`, `#shuffleOverlay`, and `#confettiLayer`. One `.screen.active` is shown at a time.
- `setup.html` is the New Game page. `setup.js` enables Create Room and Play vs AI when the name is not empty, and Join Room when the name and a room code of 4+ characters are present. It navigates to `/index.html?mode=create|join|ai&name=...&room=...`.
- `game.js` reads `mode`, `name`, and `room` from the URL query. With a mode, it opens a WebSocket to `ws://` or `wss://` + `window.location.host`.
- Welcome buttons: New Game goes to `/setup.html?v=5`; How to Play shows the rules in a notification; Exit calls `window.close()`.

### 17.2 Client Behaviour

- Connection: up to 3 attempts, 800 ms apart, before an error notification. A close after a successful open during a lobby/game shows "Connection to the server closed."
- Reconnect is not automatic after a game starts.
- `game_started` shows the game screen, runs a 1500 ms shuffle overlay, then deals and renders.
- `renderState(state)` updates players, countdown, top card, hand, UNO/Catch/Next button state, colour picker visibility, and draw pile active state. It shows the Game Over screen when `status === 'ROUND_OVER'`.
- Hand rendering: a card is clickable when it is the player's turn in `IN_PROGRESS` and, if a +4 chain is pending, the card is WILD_DRAW_FOUR. Clicking calls `play_card` with the hand index. Non-playable cards get an `inactive-card` class.
- Countdown: `startTurnCountdown` computes `turnEndsAt` from `state.turnSecondsLeft` and updates the turn label every 250 ms. The label shows the current player, `(you)`, seconds left, and `+4 chain: N cards` when a chain is pending. During `AWAITING_COLOUR` it prompts the player to choose a colour.
- Colour picker: shown only when `status === 'AWAITING_COLOUR'` and it is the player's turn. Clicking a colour sends `choose_colour`.
- Buttons: **Next** is enabled when `IN_PROGRESS`, the player's turn, and `hasDrawn`. **Say UNO** is enabled when `AWAITING_UNO` and the player is `unoPendingIndex`. **Catch UNO** is enabled when `unoPendingIndex >= 0` and the player is not the target.
- Game Over: shows `<winner> wins!`; Play Again is enabled only for the host; the hint tells the host to press Play Again or tells others to wait. Change Players opens `/setup.html?v=5`; Main Menu opens `/index.html`; both close the socket. Confetti is drawn in `#confettiLayer`.
- Notifications: a centered dark box for about 3 seconds, then fades out.
- Asset links use `?v=5` (`style.css?v=5`, `game.js?v=5`, `setup.js?v=5`, and the `setup.html?v=5` navigation). Bump this number after any frontend change.

### 17.3 Layout and Styling (`style.css`)

- Base: `html, body` and `.container` use `min-height: 100vh; min-height: 100dvh`.
- Centered screens: `#welcomeScreen.active`, `.setup-page`, `.lobby-screen`, and `.game-over` use flex column with centered items and justify-content and a `100dvh` minimum height.
- Game screen: `#gameScreen.active` is a flex column with `height: 100dvh` and `overflow: hidden`; sections are `flex-shrink: 0`, and the hand panel is `flex: 1` with `overflow-y: auto`, so the screen fits the device and the hand scrolls.
- Table area height is `clamp(120px, 24vh, 200px)`.
- Small-screen rule: `@media (max-width: 600px), (max-height: 700px)` scales cards, labels, and spacing.
- Animations: shuffle overlay, card deal, card play pop, top-card change, Game Over glow, confetti. A `prefers-reduced-motion: reduce` rule is present.
- Old `.challenge-*` CSS classes remain in the file but are unused; the challenge UI was removed.

---

## 18. Database (`web/backend/db.js`)

- Uses `better-sqlite3`. File path: `path.join(__dirname, '..', 'database', 'uno.db')` → `web/database/uno.db`; in the container: `/app/web/database/uno.db`.
- Tables created with `CREATE TABLE IF NOT EXISTS`:

| Table | Columns |
|---|---|
| `users` | `id`, `username` (unique, not null), `created_at` |
| `games` | `id`, `room_code` (unique, not null), `status` (default `'waiting'`), `player_count` (default 0), `created_at`, `updated_at` |
| `game_players` | `id`, `game_id`, `user_id`, `player_index`, `card_count` (default 7) |
| `game_history` | `id`, `game_id`, `winner_id`, `total_moves`, `duration_seconds`, `played_at` |

- The container stores the database in the named volume `uno-web-data` mounted at `/app/web/database`.
- `.containerignore` excludes SQLite journal/WAL/SHM files from the image build.

---

## 19. Container and LAN Deployment

### 19.1 Container Image (`web/Containerfile`)

Multi-stage build:

1. Build stage `docker.io/library/node:24-bookworm-slim`: set workdir `/app/web/backend`; install `python3`, `make`, and `g++` (needed because `better-sqlite3` 13.2.0 has no prebuilt binary for Node 24); copy `backend/package.json` and `package-lock.json`; run `npm ci --omit=dev`.
2. Runtime stage `docker.io/library/node:24-bookworm-slim`: `NODE_ENV=production`; workdir `/app/web/backend`; copy compiled `node_modules`, `backend/`, `frontend/` to `/app/web/frontend`, and `database/` to `/app/web/database`; expose 3000; `CMD ["node", "server.js"]`.

Commands:

```bash
# Build the image from the project root
podman build -t uno-web -f web/Containerfile web

# Run the container with a named database volume
podman run -d --name uno-web -p 0.0.0.0:3000:3000 -v uno-web-data:/app/web/database uno-web

# Rebuild and restart after a code change
podman build -t uno-web -f web/Containerfile web
podman rm -f uno-web
podman run -d --name uno-web -p 0.0.0.0:3000:3000 -v uno-web-data:/app/web/database uno-web
```

### 19.2 LAN Access on Windows

- Podman on Windows publishes container ports on `127.0.0.1` only, even with `-p 0.0.0.0:3000:3000`. Phones on the Wi-Fi cannot use port 3000 directly.
- `web/tools/lan-proxy.js` is a small TCP forwarder. It listens on `0.0.0.0:3001` and forwards to `127.0.0.1:3000`. Settings: `LISTEN_PORT` (default 3001) and `TARGET_PORT` (default 3000). It prints the mapping when it starts.
- Start it from the project root: `node web/tools/lan-proxy.js`. It is not a Windows service; start it again after a reboot. The log file is `web/tools/lan-proxy.log` when started with output redirection.
- URLs: PC `http://localhost:3000/?v=5`; phone `http://10.50.64.102:3001/?v=5` (PC LAN IPv4 address; ignore virtual adapters `192.168.56.1` and `192.168.112.1`).
- The Windows shell has no admin rights, so a `netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=3000 connectaddress=127.0.0.1 connectport=3000` rule could not be added. An admin can use that rule instead of the forwarder, or use WSL mirrored networking.
- The firewall must allow Node on the listen port for phones to connect.

---

## 20. Web Verification Summary

Checks that were run and passed:

- Engine checks: `TURN_TIME_MS = 20000` (`turnSecondsLeft = 20`, `TIMER OK`); 4 +4 stacking cases; `node --check` on `gameLogic.js` and `game.js`.
- Temporary WebSocket test with the AI: round 1 finished with a human win; Play Again started round 2 in the same room; the AI stacked a +4; the AI chose colours and took the penalty; no server errors. The test files were removed afterward.
- Container: REST API and static files respond; a WebSocket test in room `NOG7T6` with `PodTester vs AI` worked.
- LAN: WebSocket test through `ws://10.50.64.102:3001` in room `2UG09V` with `LanTester vs AI` worked; the page returned HTTP 200.
- Served CSS contains the `100dvh` rules (6 matches); pages link `style.css?v=5`.

Not verified:

- No visual check in a browser or on a phone. The centered screens, device-fit game screen, and small-screen media query are implemented but were not viewed.
- No live multi-device game test for disconnect handling or the UNO Catch UNO flow.

---

## 21. Web Known Limitations and Follow-up

1. **Rooms are volatile.** Live rooms and games are in memory. A server restart ends all open rooms. The SQLite tables are not written by the WebSocket game flow; only the REST API uses them.
2. **Catch UNO does not close the UNO prompt in the current code.** `catchUno` gives the target 2 cards, but `status` stays `AWAITING_UNO` and `unoPendingIndex` is not cleared. If the target then has 3 cards, the UNO timer callback returns early and the prompt can stay open. This needs a fix: catch should clear the prompt, stop the UNO timer, and advance the turn. The Catch UNO acceptance item in the PRD is unchecked for this reason.
3. **Phone access needs the forwarder.** Podman on Windows does not publish ports to the LAN. The forwarder is a normal process and stops on reboot. The Windows Firewall must allow the port.
4. **Frontend cache.** The server sends `no-store`, and asset links carry `?v=5`. Bump the version and rebuild the image after frontend changes.
5. **Image rebuild needed.** Frontend and backend files are copied into the image. Changes require a rebuild and container restart.
6. **Exit button.** `window.close()` works only in some browser contexts.
7. **Old unused code.** Unused challenge CSS remains in `style.css`; `web/backend/server.log` is from an earlier local run.

---

## 22. Change Log (Part II)

- **2.0** — Added Part II: Web Edition architecture, data models, engine, AI, REST and WebSocket protocol, frontend, database, Podman container, LAN forwarder, verification summary, and known limitations.

---

**End of Document**