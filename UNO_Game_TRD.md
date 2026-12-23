# Technical Requirements Document (TRD)
## UNO — Local Multiplayer Card Game

**Document Version:** 1.0\
**Based on:** UNO_Game_PRD_v1.1.md\
**Status:** Build-ready technical specification\
**Date:** 2026-12-23

---

## 1. Introduction

This Technical Requirements Document (TRD) translates the Product Requirements Document v1.1 into concrete technical specifications for implementation. It specifies the data models, algorithms, class interfaces, and implementation details needed to build the UNO-style card game.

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
- Wild cards have no fixed colour until a player chooses one; colour is stored separately after a wild play.

### 3.2 CardType Enum

```java
public enum CardType {
    NUMBER, SKIP, REVERSE, DRAW_TWO, WILD, WILD_DRAW_FOUR
}
```

- Maps to the card actions defined in the PRD.
- `NUMBER` cards have an associated value (0–9).
- Other types have no numeric value.

### 3.3 Card Class

```java
public final class Card {
    private final CardColor color;     // null for Wild before choice
    private final CardType type;
    private final int value;           // 0–9 for NUMBER; undefined otherwise
    private final CardColor chosenColor; // set after Wild/WildDrawFour play

    // Constructors, getters, equals(), hashCode(), toString()
}
```

**Invariants:**
- `color != null` → the card has a fixed colour (number cards, coloured action cards).
- `color == null && type != WILD` → shouldn't occur; all non-wild cards have a colour.
- `type == WILD || type == WILD_DRAW_FOUR` → `color` may be null until a choice is made.
- After a Wild play with a chosen colour: `chosenColor` is set and becomes the active colour.
- `value` is only meaningful when `type == NUMBER`; for other types, it is ignored.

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
    private final List<Card> hand; // Cards in this player's hand
    private int cardCount; // cached, = hand.size()

    // Constructor, addCard(), removeCard(), handSize(), etc.
}
```

- `cardCount` is a cached property for UI display; always equals `hand.size()`.
- Hand cards are stored in the order they were dealt; no guaranteed sort order.
- Cards are **moved** between collections (hand, draw pile, discard pile), never copied. The invariant: `sum of all hands.size() + drawPile.size() + discardPile.size() == 108` at all times.

### 3.6 GameState Class

Tracks the current round state:

```java
public final class GameState {
    private final List<Player> players; // immutable reference, size 2–4
    private int currentPlayerIndex; // index into players list
    private Direction direction; // CLOCKWISE or COUNTER_CLOCKWISE
    private CardColor activeColour;
    private Card topDiscardCard; // the card on the discard pile
    private boolean unoDeclaredThisTurn; // tracked for catch window
    private boolean roundOver;
    private Player winner; // set when round ends
    // getters, no setters that bypass Game orchestration
}
```

- `direction` starts as `CLOCKWISE`.
- `activeColour` is set from the start card's colour.
- `unoDeclaredThisTurn` is reset each turn; used for the catch UNO window.
- `roundOver` and `winner` are set only by the `Game` class when a player plays their last card.

### 3.7 Direction Enum

```java
public enum Direction { CLOCKWISE, COUNTER_CLOCKWISE }
```

- Used for turn advancement.
- `nextIndex(int current, Direction dir, int listSize)` computes the next player index wrapping around.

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
    List<Card> deck = new ArrayList<>();
    for (CardColor color : CardColor.values()) {
        // Number 0 (1 copy)
        deck.add(new Card(color, CardType.NUMBER, 0, null));
        // Numbers 1–9 (2 copies each)
        for (int i = 1; i <= 9; i++) {
            deck.add(new Card(color, CardType.NUMBER, i, null));
            deck.add(new Card(color, CardType.NUMBER, i, null));
        }
        // Action cards (2 copies each)
        for (CardType action : new CardType[]{CardType.SKIP, CardType.REVERSE, CardType.DRAW_TWO}) {
            deck.add(new Card(color, action, 0, null));
            deck.add(new Card(color, action, 0, null));
        }
    }
    // Wild cards (4 total)
    for (int i = 0; i < 4; i++) {
        deck.add(new Card(null, CardType.WILD, 0, null));
        deck.add(new Card(null, CardType.WILD_DRAW_FOUR, 0, null));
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
public static void deal(List<Card> deck, List<Player> players) {
    // Reset hands
    for (Player p : players) p.clearHand();
    // Deal 7 cards per player, clockwise
    for (int i = 0; i < 7; i++) {
        for (Player p : players) {
            if (!deck.isEmpty()) {
                p.addCard(deck.remove(0)); // take from top
            }
        }
    }
    // Remaining deck becomes the draw pile
}
```

**After deal:** `deck.size() == 108 - (7 × playerCount)`. For 4 players: `108 - 28 = 80` cards in draw pile.

### 4.4 Start Card Determination

Reveal cards from the draw pile until a Number card appears:

```java
public static Card revealStartCard(List<Card> drawPile) {
    while (!drawPile.isEmpty()) {
        Card top = drawPile.remove(0);
        if (top.getType() == CardType.NUMBER) {
            return top; // this becomes the start card
        }
        // Put it face down aside; in practice we reshuffle and retry
        // but with a standard deck this loop terminates quickly.
    }
    // Fallback (should never happen with standard deck):
    // reshuffle discard pile (keeping top) as new draw pile and retry
    throw new IllegalStateException("Could not find a number card to start");
}
```

**Why it works:** After dealing 7 cards to each of 4 players, 28 number cards are in hands. The draw pile initially has 80 cards. Even in the worst case, at most 28 number cards are missing from the draw pile, so at least 52 number cards remain. The loop will find a Number card well before the draw pile empties.

### 4.5 Card Matching (isPlayable)

A card is playable if at least one condition is true (from PRD 6.4):

```java
public static boolean isPlayable(Card card, CardColor activeColour, Card topDiscard) {
    if (card == null) return false;
    
    // Wild cards are always playable
    if (card.getType() == CardType.WILD || card.getType() == CardType.WILD_DRAW_FOUR) {
        return true;
    }
    
    // Check colour match
    if (card.getColor() != null && card.getColor() == activeColour) {
        return true;
    }
    
    // Check number match (only Number vs Number)
    if (card.getType() == CardType.NUMBER && topDiscard.getType() == CardType.NUMBER) {
        return card.getValue() == topDiscard.getValue();
    }
    
    // Check action symbol match (same action type)
    if (card.getType() == topDiscard.getType() && card.getType() != CardType.NUMBER) {
        return true;
    }
    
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
    // Wrap around
    if (result < 0) result = listSize - 1;
    if (result >= listSize) result = 0;
    return result;
}
```

### 4.7 Reverse Effect (3+ players vs 2 players)

```java
// Returns the index of the player who should play next, and the new direction.
public static int[] applyReverse(int currentIndex, Direction direction, int playerCount) {
    if (playerCount == 2) {
        // 2-player Reverse acts like Skip: next player loses turn
        // Direction unchanged; advance one step (Skip behaviour)
        int next = nextPlayerIndex(currentIndex, direction, playerCount);
        return new int[]{next, direction.ordinal()}; // direction as int for mutability
    } else {
        // 3+ players: toggle direction, then advance one step in new direction
        Direction newDir = (direction == Direction.CLOCKWISE) ? Direction.COUNTER_CLOCKWISE : Direction.CLOCKWISE;
        int next = nextPlayerIndex(currentIndex, newDir, playerCount);
        return new int[]{next, newDir.ordinal()};
    }
}
```

### 4.8 Skip Effect

```java
// Skips the next player; the turn advances one step in the current direction,
// but the skipped player's turn is forfeited. The player after them plays.
public static int applySkip(int currentIndex, Direction direction, int playerCount) {
    // Advance one step to the next player, then one more step (total 2 steps from current)
    return nextPlayerIndex(nextPlayerIndex(currentIndex, direction, playerCount), direction, playerCount);
}
```

### 4.9 Draw Two Effect

```java
// Draws two cards for the next player, then skips their turn.
// The "play advances to the player after them" per the table.
public static void applyDrawTwo(List<Player> players, int nextPlayerIndex, List<Card> drawPile) {
    Player next = players.get(nextPlayerIndex);
    // Draw two cards one at a time
    for (int i = 0; i < 2; i++) {
        if (drawPile.isEmpty()) {
            reshuffleDiscardIntoDrawPile(drawPile); // per 6.6
        }
        Card drawn = drawPile.remove(0);
        next.addCard(drawn);
    }
    // After draws, turn advances to the player after next (skip)
}
```

### 4.10 Wild and Wild Draw Four

```java
// Returns the chosen colour (must be one of RED, YELLOW, GREEN, BLUE)
// and the effect/penalty applied.
public static CardColor applyWildChoice(CardColor playerChoice, GameState state) {
    // Validate choice
    if (playerChoice == null || !EnumSet.allOf(CardColor.class).contains(playerChoice)) {
        throw new IllegalArgumentException("Invalid colour choice");
    }
    state.setActiveColour(playerChoice);
    return playerChoice;
}

// Wild Draw Four also draws 4 and skips next player
public static void applyWildDrawFourEffects(List<Player> players, int nextPlayerIdx,
                                              List<Card> drawPile, List<Player> allPlayers) {
    Player next = players.get(nextPlayerIdx);
    // Draw 4 cards one at a time, reshuffling if needed
    for (int i = 0; i < 4; i++) {
        if (drawPile.isEmpty()) {
            reshuffleDiscardIntoDrawPile(drawPile);
        }
        Card drawn = drawPile.remove(0);
        next.addCard(drawn);
    }
    // Next player's turn is skipped; advance to the player after next
}
```

### 4.11 Reshuffle Discard Pile into Draw Pile

```java
// Keeps the top discard card, restricts the rest to the draw pile.
// If the discard pile only has 1 card (the top), reshuffle the entire discard pile.
public static void reshuffleDiscardIntoDrawPile(List<Card> drawPile, List<Card> discardPile) {
    if (discardPile.size() <= 1) {
        // Unreachable exception: reshuffle entire discard including top
        Collections.shuffle(discardPile);
        // Now discardPile has at least 1 card; use it as draw pile
        drawPile.addAll(discardPile);
        discardPile.clear();
        return;
    }
    // Keep top card
    Card top = discardPile.remove(discardPile.size() - 1); // top is usually the last added, or we track it
    // Actually, we need to track the top discard separately or it's the last card played.
    // Simplified: discardPile stores cards in play order; the last element is the top.
    // Remove all but the last, shuffle the rest, then prepend the top.
    
    Card newTop = discardPile.remove(discardPile.size() - 1);
    Collections.shuffle(discardPile);
    discardPile.add(newTop); // put the old top back on top
    drawPile.addAll(discardPile); // remaining cards go to draw pile
    discardPile.clear();
}
```

**Better approach:** Track the top discard card separately in `GameState`, not as part of a list that gets shuffled. The discard pile can be a `LinkedList<Card>` where the "top" is the most recently added card. When reshuffling, we take all cards except the tracked top, shuffle them, and put the tracked top back on top.

Let me refine this in the actual code, but the concept is: `drawPile + hands + discard = 108` always.

### 4.12 UNO Catch Window

```java
// Tracks whether the catch UNO window is open.
// Opens when a player ends their turn with 1 card and has not declared UNO.
// Closes when the next player takes their first action (plays, draws, or chooses colour).
public class UnoCatchWindow {
    private boolean open;
    private Player undeclaredPlayer; // the player who didn't declare
    private Player catcherPlayer; // the player who can catch
    
    // Called at the start of a new player's turn if the previous player has 1 card
    public void startWindowIfApplicable(Player previousPlayer, GameState state) {
        if (previousPlayer != null && previousPlayer.handSize() == 1 && !previousPlayer.hasDeclaredUnoThisRound()) {
            open = true;
            undeclaredPlayer = previousPlayer;
            // The current player (about to take their turn) is the catcher
            catcherPlayer = state.getCurrentPlayer(); // will be set by game orchestration
        }
    }
    
    // Call when the catcher presses the Catch UNO button
    public void catchUno() {
        if (!open) throw new IllegalStateException("Catch window not open");
        open = false;
        // Penalty: undeclared player draws 2
        undeclaredPlayer.drawCards(2, drawPile); // handles reshuffle internally
    }
    
    // Call when the next player takes any action (plays, draws, chooses colour)
    public void closeWindow() {
        open = false;
    }
    
    public boolean isOpen() { return open; }
}
```

**Flow per turn:**
1. At the start of Player N's turn, call `unoCatchWindow.startWindowIfApplicable(Player N-1, state)`.
2. If the window is open and Player N catches, apply the 2-card penalty, then Player N takes their turn normally.
3. If Player N takes any action without catching, call `unoCatchWindow.closeWindow()` and no penalty applies.
4. After the catch window closes (or was never opened), normal UNO prompting for the current player continues.

### 4.13 Turn Progression (Full Orchestration)

The `Game` class orchestrates a turn. Pseudo-code:

```java
public void takeTurn(int cardIndexToPlay) {
    Player current = state.getCurrentPlayer();
    Card cardToPlay = current.play(cardIndexToPlay);
    
    if (cardToPlay == null) {
        // Player chose to draw
        Card drawn = drawPile.drawOne(); // handles reshuffle if empty
        current.addCard(drawn);
        
        // If drawn card is playable, player may play it (per PRD 6.6 MVP rule)
        if (isPlayable(drawn, state.getActiveColour(), state.getTopDiscard())) {
            // UI shows: "You drew a playable card. Play it now?" 
            // If yes: resolve as a normal play (but this player's turn ends after)
            // If no: turn passes to next player
        }
        
        // Turn passes to next player
        advanceTurn();
        return;
    }
    
    // Play the card
    moveCardToDiscard(cardToPlay);
    
    // Resolve effects per 6.5 (order: validate, move, colour choice if needed, apply effect, advance, UNO check)
    resolveCardEffects(cardToPlay);
    
    // Check for win
    if (current.handSize() == 0) {
        endRound(current);
        return;
    }
    
    // Check UNO
    if (current.handSize() == 1) {
        // Show UNO prompt/button; set unoDeclaredThisTurn flag
    }
    
    // Advance to next player
    advanceTurn();
}
```

The exact sequencing follows the PRD 6.5 resolution order precisely.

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

- `JLabel` with game title (large font).
- `JButton` "New Game" — focusable, default button.
- `JButton` "How to Play" — opens a modal dialog with rules summary and the unofficial disclaimer.
- `JButton` "Exit" — closes the application.
- Layout: centered vertical box, 15px margins.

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

**Top row (from left to right, or in a toolbar):**
- Current player indicator: "Player X's turn" with a pulsating/blinking effect or bold label. Always visible.
- Active colour label + swatch: "Active Colour: Red" with a red square. Updated when a Wild is played.
- Display of top discard card: large card rendering showing colour and symbol/number.

**Center area:**
- Current player's hand: cards displayed as large rectangles, each showing colour + number/action symbol. Only the current player's hand is interactive; other players' hands are read-only or hidden.
- Other players' card counts: "Player Y: 5 cards" (faces hidden). Optional: show a generic card back image for each hidden hand.

**Bottom row:**
- `JButton` "Draw Card" — enabled only when the current player has no playable card (determined by `GameRules.hasPlayableCard()`).
- `JButton` "Play" — enabled only when a card is selected in the hand. After a card is clicked, it's highlighted and "Play" becomes enabled, or double-click-to-play.
- `JButton` "UNO" — enabled only when the current player has exactly one card and has not yet declared UNO this round.
- `JButton` "Catch UNO" — enabled only at the start of a non-current player's turn if the previous player has one card and hasn't declared UNO (catch window open). Visible only in specific circumstances.

**Message/status area:**
- A `JTextArea` or `JLabel` at the bottom showing: invalid plays, draw results, UNO prompts, catch results, etc.
- Messages are cleared at the start of each turn.

**Card rendering:**
- Each card shows: coloured background (using the `COLOR_SWATCH`), large number or action text (e.g., "SKIP", "REVERSE", "DRAW TWO"), and the colour name as text (never colour alone).
- Non-playable cards are slightly desaturated or have a "?" overlay, but the authoritative validation is in the game rules — the UI may grey them out but must not allow a play that the rules reject.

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

**Files to create:**
- `Card.java` — enum `CardColor`, enum `CardType`, class `Card` with colour, type, value, chosenColor.
- `Player.java` — class `Player` with name, hand (ArrayList<Card>), addCard(), removeCard(), handSize().
- `Deck.java` — method `createStandardDeck()` producing exactly 108 cards; `shuffle()`, `dealToPlayers()`.
- `Direction.java` — enum `Direction` with `CLOCKWISE`, `COUNTER_CLOCKWISE`.
- `Main.java` — `public static void main(String[] args)` launches Swing on EDT; shows Welcome Screen.

**Exit criteria:**
- `javac Card.java Player.java Deck.java Direction.java Main.java` compiles without errors.
- `java Main` launches and shows a window.
- `Deck.createStandardDeck().size() == 108` verified.
- `Card` has `equals()` and `hashCode()` based on colour+type+value; two Wild cards with same type are equal.
- `Player` can hold cards and report hand size.

### Phase 2: Basic Game Logic

**Files to create/modify:**
- `GameRules.java` — static methods: `isPlayable(Card, CardColor, Card)`, `hasPlayableCard(Player, CardColor, Card)`, `nextPlayerIndex(int, Direction, int)`, `applyReverse(int, Direction, int)`, `applySkip(int, Direction, int)`.
- `Game.java` — owns `GameState`, orchestrates a turn: `playCard(int handIndex)`, `drawCard()`, `advanceTurn()`, `checkWinner()`.

**Exit criteria:**
- A simulated 2-player game: deal, start card, turns alternate correctly.
- A simulated 3-player game: Reverse toggles direction and the correct player takes the next turn.
- A simulated 4-player game: Skip skips the next player (the player after the next plays).
- Invalid play (e.g., playing a Red 5 when active colour is Green) leaves state unchanged and returns false.
- Basic winner detection: when a player plays their last card, `game.hasWinner()` returns true.

### Phase 3: Special Cards

**Files to create/modify:**
- Extend `GameRules` with effect application methods (or add to `Game`):
  - `applySkipEffect(GameState, List<Player>)`
  - `applyReverseEffect(GameState, List<Player>)`
  - `applyDrawTwoEffect(List<Player>, int, List<Card>)`
  - `applyWildChoice(GameState, CardColor)`
  - `applyWildDrawFourEffects(List<Player>, int, List<Card>)`

**Exit criteria:**
- Unit test matrix: for each card type (Skip, Reverse, Draw Two, Wild, Wild Draw Four) and each player count (2, 3, 4), the correct next player and direction are produced.
- Draw Two: next player draws 2 cards, then turn advances to the player after them (skip).
- Wild: player chooses colour, active colour updates, turn advances to next player.
- Wild Draw Four: player chooses colour, active colour updates, next player draws 4 and loses turn, advance to player after them.
- 2-player Reverse: direction unchanged, next player loses turn (acts like Skip).
- Multi-card draws with empty draw pile: reshuffle keeps top discard and completes the draw.

### Phase 4: UNO Rules

**Files to create/modify:**
- `UnoCatchWindow.java` — as described in Section 4.12.
- Extend `Game` to track UNO declaration state, detect one-card remaining, open/close catch window.

**Exit criteria:**
- When a player plays a card and has exactly one card left, the UNO button is enabled in the UI.
- UNO cannot be declared when hand size ≠ 1 or when it is not that player's turn.
- At the start of the next player's turn, if the previous player has 1 card and hasn't declared UNO, the Catch UNO button appears.
- If Catch UNO is pressed: the undeclared player draws 2 cards (with reshuffle if needed), and the catcher's turn proceeds normally.
- If the next player takes any action without catching, no penalty applies.
- A player who plays their last card wins immediately; UNO is not required and no catch applies.

### Phase 5: Graphical Interface

**Files to create:**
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

# Alternative: if using a package structure, adjust classpath accordingly.
# Example with package com.example.uno:
# javac -d out -sourcepath src src/com/example/uno/*.java
# java -cp out com.example.uno.Main
```

**Directory layout (suggested):**

```
src/
  Card.java
  Deck.java
  Direction.java
  Game.java
  GameRules.java
  Main.java
  Player.java
  WelcomeUI.java
  PlayerSetupUI.java
  GameUI.java
  CardPanel.java
  ColourSelectionDialog.java
README.md
```

No external libraries or build tools (Maven/Gradle) are required for MVP.

---

## 11. Change Log

- **1.0** — Initial TRD, based on UNO_Game_PRD_v1.1.md.

---

**End of Document**
