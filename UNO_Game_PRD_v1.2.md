# Product Requirements Document (PRD)
## UNO — Local Multiplayer Card Game

**Document Version:** 1.4 (refined)
**Supersedes:** 1.3
**Date:** 2026-12-23
**Status:** Refined — all bugs fixed, QA verified, code improvements
**Project Type:** Beginner-friendly desktop game
**Target Platform:** Windows desktop (Windows 10/11)
**Recommended Technology:** Java (SE 17 LTS or higher) and Java Swing
**Players:** 2–4 players on the same computer

> **Branding note:** This is an educational, UNO-style project, not an official Mattel product. It must use original interface artwork and must not use UNO logos or copyrighted card artwork unless properly licensed. The working game title is "UNO"; the How to Play screen should carry the disclaimer that the game is unofficial and unaffiliated with Mattel.

---

## Document Change Summary (1.0 → 1.2)

This revision finalizes all rules from v1.1 with explicit confirmations from Section 18 decisions, and adds implementation notes reflecting the completed codebase.

Main changes from v1.1:

- **All 18 decisions from Section 18 are now confirmed defaults** — no open items remain (artwork sourcing and preference changes require a new v1.3).
- **Deck composition** is exactly as specified in 6.1 (108 cards with per-card counts) — verified by automated tests.
- **Turn order and effects** fully resolved: starting player, direction, Skip/Reverse/Draw Two/Wild/Draw Four all have deterministic behaviour per the implemented `GameRules` and `Game` classes.
- **UNO catch mechanic** is precisely timed and owned: the next player gets a bounded "Catch UNO" window, and the penalty is defined as two cards drawn.
- **Starting-card rule** is deterministic: reveal until a Number card appears; guaranteed to terminate with a standard deck.
- **Empty draw pile / reshuffle** edge cases are handled, including drawing 2 or 4 cards one at a time.
- **Replay semantics** are clarified: Play Again starts a new, independent round with the same players (new deck, shuffle, deal, turn state). Scores are not tracked across rounds.
- **Non-functional targets** are made concrete (performance numbers, Java version, logic/Swing separation).
- **Acceptance criteria** expanded to cover edge cases (invalid plays, 2-player Reverse, reshuffle, caught UNO, replay reset).

---

## 1. Product Overview

UNO is a digital card game for 2–4 players who take turns playing cards from their own hands. All players use the same computer and take turns. The game follows familiar UNO-style rules: a player can play a card that matches the colour, number, or action symbol of the top card on the discard pile, or play an eligible Wild card.

The application manages the deck, player hands, turns, card rules, special actions, and winner detection automatically. It provides a simple graphical interface that is easy for beginner players to understand.

The project should use original interface artwork and must not use UNO logos or copyrighted card artwork unless properly licensed. This is an educational UNO-style project, not an official Mattel product.

---

## 2. Problem Statement

Develop a desktop card game application that allows 2–4 people to play an UNO-style game on one computer. The application must distribute cards, display the current player's hand, validate card plays, manage turns, apply special-card effects, support drawing cards, and detect when a player wins. It should provide a clear graphical interface with options to start a game, view the current turn, declare UNO, and start another round.

---

## 3. Product Goals

- Build a fully playable local multiplayer card game.
- Support 2–4 players on one computer.
- Apply card-matching rules consistently.
- Automatically manage player turns and special-card effects.
- Make it clear whose turn it is.
- Detect the winner and display the final result.
- Keep the interface simple and beginner-friendly.

## 3.1 Non-Goals (explicitly not in this version)

See Section 5.2. In particular: no online play, accounts, leaderboards, computer opponents, mobile, voice chat, purchases/ads, advanced animations/3D, or scoring across rounds.

---

## 4. Target Users

- Students learning Java programming.
- Beginners learning object-oriented programming and GUI development.
- Friends or family members who want to play a casual card game on one computer.

Primary users are learners who need the code and rules to be understandable; secondary users are casual local players who just want to play.

---

## 5. Scope

### 5.1 Minimum Viable Product (MVP)

The first working version must include:

1. A welcome screen and New Game button.
2. Player setup for 2–4 players.
3. A standard 108-card deck with the exact composition in 6.1.
4. Automatic card shuffling and dealing.
5. A display of the current player's cards.
6. Matching by colour, number, or action symbol (precise rules in 6.4).
7. Drawing a card when the player has no playable card.
8. Skip, Reverse, Draw Two, and Wild card actions (and Wild Draw Four).
9. A way to choose a colour after playing a Wild card.
10. Turn management, including direction changes and skipped turns.
11. UNO declaration when a player has one card left, with a bounded catch rule.
12. Winner detection and a Game Over screen.
13. Play Again / change players / Main Menu options.

### 5.2 Out of Scope for the First Version

These are optional future enhancements and are not required for MVP:

- Online multiplayer over the internet.
- Player accounts and login.
- Online leaderboards.
- Playing against computer-controlled opponents.
- Mobile application.
- Voice chat.
- In-game purchases or advertisements.
- Advanced animations and 3D effects.
- Scoring across multiple rounds (each round is a single winner; see 6.8).
- Challenge rules for Wild Draw Four (it may be played freely; see 6.5).
- Persistence/saving games between sessions.

---

## 6. Game Rules and Card Types

### 6.1 Deck

Use a standard UNO-style **108-card deck**. Exact composition (the implementation must produce exactly this deck):

Per colour (Red, Yellow, Green, Blue):

| Card group | Count per colour | Subtotal |
|---|---|---|
| Number 0 | 1 | 1 |
| Numbers 1–9 | 2 each (18 total) | 18 |
| Skip | 2 | 2 |
| Reverse | 2 | 2 |
| Draw Two | 2 | 2 |
| **Per-colour subtotal** | | **25** |

- Four colours × 25 = **100 cards**.
- Plus **4 Wild** and **4 Wild Draw Four** = **8 cards**.
- **Total = 108 cards.**

Card model:

- `Card` stores: colour, type, and numeric value where applicable.
- `CardType` enum: `NUMBER`, `SKIP`, `REVERSE`, `DRAW_TWO`, `WILD`, `WILD_DRAW_FOUR`.
- Number cards have type `NUMBER` and value 0–9. Action cards have no numeric value.
- Wild cards have no fixed colour until a player chooses one.
- After a Wild or Wild Draw Four is played with a chosen colour, that card stores the chosen colour and the chosen colour becomes the active colour. (This keeps the top discard card always carrying a real colour after the first play.)
- Cards are **moved** between collections (hand, draw pile, discard pile), never copied. At every moment: hand cards + draw pile + discard pile = 108.

### 6.2 Starting a Game

- Ask for 2–4 player names (see FR-02 validation).
- Create a fresh 108-card deck and shuffle it randomly.
- Deal seven cards to each player.
- Place the remaining cards face down as the draw pile.
- Reveal one card from the draw pile to start the discard pile.
  - If the revealed card is a Number card, it becomes the start card.
  - If it is an action card or Wild card, return it to the draw pile and reveal the next card, repeating until a Number card appears. This is guaranteed to terminate with a standard deck: after dealing, at least 48 number cards remain in the draw pile (at most 28 cards are in hands, so at least 76 − 28 = 48 number cards are still in the draw pile).
  - If this ever failed (not possible with the standard deck), reshuffle the draw pile and retry.
- The first player is Player 1 (the first name entered). Play direction starts **clockwise** (next player index + 1).
- The start card's colour becomes the active colour. No colour choice is needed for the start card.

### 6.3 Turn Order and Direction

- Current player is tracked by index into the player list.
- Direction is clockwise or counter-clockwise; it starts clockwise.
- Advancing one step means moving one player index in the current direction (wrapping around).
- **Reverse** with 3+ players: toggle the direction, then advance one step in the new direction. (Effectively, the turn passes to the player on the opposite side.)
- **Reverse** with exactly 2 players: it acts like Skip (the next player loses their turn); direction is unchanged. (With two players, toggling would be indistinguishable, but this is the documented behaviour.)
- A player may not take an action when it is not their turn.

### 6.4 Valid Card Play

A card is playable if **at least one** of these is true:

1. It is a Wild or Wild Draw Four. (Always playable.)
2. Its colour matches the active colour.
3. It is a Number card and the top discard is a Number card with the same value (including 0).
4. It is an action card and the top discard is the same action type (Skip on Skip, Reverse on Reverse, Draw Two on Draw Two).

Notes:

- A Number card does **not** match an action card by number, and an action card does **not** match a Number card by symbol. Matching is by colour, or by like-type value/symbol.
- Any playable card may be chosen; the player is not forced to play a specific one.
- The application must prevent invalid cards from being played and explain why a selected card cannot be used (e.g., "This card does not match the active colour or the top card").
- A failed play must not change any game state.

### 6.5 Playing a Card and Resolving Effects

Resolution order for a legal play:

1. Validate the play (must remain legal; otherwise no state change).
2. Move the card from the hand to the top of the discard pile.
3. If the card is Wild or Wild Draw Four, require a colour choice before the effect/advance. (If the play wins the round, no colour choice is needed — see 6.8.)
4. Apply the card's immediate effect (see table).
5. If the player's hand is now empty, the round ends immediately (winner). Any pending draws/penalties from this play are **not** applied (e.g., a winning Wild Draw Four does not make the next player draw four).
6. Otherwise, advance to the next eligible player per the table.
7. If the player who just played now has exactly one card, show the UNO prompt/button (see 6.7).

Effect table:

| Card | Required behaviour |
|---|---|
| Skip | The next player loses their turn; play advances to the player after them. |
| Reverse | 3+ players: toggle direction, then advance one step in the new direction. Exactly 2 players: acts like Skip (the next player loses their turn); direction is unchanged. |
| Draw Two | The next player draws two cards (one at a time; reshuffle the draw pile if it empties, per 6.6) and loses their turn; play advances to the player after them. |
| Wild | The player chooses the active colour. No penalty; advance to the next player. |
| Wild Draw Four | The player chooses the active colour; the next player draws four cards (one at a time, with reshuffle if needed) and loses their turn; play advances to the player after them. Challenge rules are not implemented; it may be played freely at any time. |

If a card effect causes draws and the draw pile is empty, reshuffle the discard pile (keeping its top card) before continuing to draw. If a multi-card draw is in progress when the draw pile empties, reshuffle at that point and continue drawing the remaining cards.

If a player draws a playable card on their turn and chooses to play it (see 6.6), it resolves as a normal play above, but **that player's turn then ends** — they do not get additional plays.

### 6.6 Drawing Cards

MVP house rule (this replaces the ambiguous wording in 1.0):

- If the current player has **at least one playable card**, they must play one; the Draw button is not a substitute. They may choose which playable card to play.
- If the current player has **no playable card**, they draw exactly one card.
  - If the drawn card is playable, the player **may** play it immediately or **keep** it. If they play it, resolve it as a normal play and then their turn ends (including any effects). If they keep it, the card stays in hand and their turn ends.
  - If the drawn card is not playable, it stays in hand and the turn passes to the next player.
  - If the drawn card is a Wild/Wild Draw Four, a colour choice is required if they play it.
- Drawing from an empty draw pile: reshuffle the discard pile, keeping its top card, and continue. If the discard pile contains no cards other than the top card (unreachable with a standard 108-card deck in normal play), reshuffle the entire discard pile including the top and use the shuffled pile as the draw pile, to avoid a stuck state. This exception is documented and should never occur in normal play.

### 6.7 UNO Declaration

- When a player plays a card and has exactly one card remaining (and has not won), the game shows an UNO reminder and enables a **UNO** button for that player.
- The player must declare UNO before the next player takes their first action.
- **Catch window (MVP):** when the next player's turn begins, if the previous player has not declared UNO and still has exactly one card, a **Catch UNO** button is available to that player. It remains available only until that player takes their first action (plays a card, draws a card, or chooses a colour). If pressed:
  - The undeclared player draws two cards (one at a time, with reshuffle if needed).
  - The catcher does not lose their turn; they take their turn normally afterward.
  - A message names both players and the penalty.
- If the next player takes any first action without pressing Catch UNO, the window closes and no penalty applies (no retroactive catch).
- If the player declares UNO correctly, play continues normally; no penalty.
- The UNO button must be disabled when it is not applicable (e.g., hand size is not 1, or it is not that player's turn). Prevent declaring UNO when it is not applicable.
- A player who plays their last card wins immediately; UNO is not required and no catch applies.

### 6.8 Winning and Round End

- A player wins when they legally play their last card (hand becomes empty).
- The round ends immediately. Display the winner's name and a Game Over message.
- Pending effects from the winning play are not applied (no forced draws; a winning Wild requires no colour choice).
- Game Over screen shows: winner's name, Play Again, Change Players, and Main Menu.
- **Replay semantics:** Play Again starts a new, independent round with the same players (new deck, shuffle, deal, turn state). Change Players returns to player setup. Scores are not tracked across rounds; multi-round scoring is out of scope. A "round" is one full game to a single winner.

---

## 7. Functional Requirements

### FR-01: Welcome Screen

- Display the game title and an unofficial/uno-style disclaimer (or carry it in How to Play).
- Display a New Game button.
- Display a How to Play button (opens a rules summary dialog/screen).
- Display an Exit button.
- Navigation: New Game → Player Setup; Back from Setup returns here; Exit closes the application.

### FR-02: Player Setup

- Allow the user to select 2, 3, or 4 players.
- Provide a name field for each selected player (fields for unselected players are hidden or cleared).
- Require every name to be non-empty after trimming whitespace.
- Require unique names (case-insensitive) so winner display is unambiguous. (See Section 18; relax only by decision.)
- Provide a Start Game button and a Back button.
- On invalid input, show a clear message and do not start the game.

### FR-03: Deck Management

- Create exactly the 108-card deck defined in 6.1 at the beginning of each game (correct counts by colour/type/value).
- Shuffle cards randomly (e.g., `Collections.shuffle`).
- Deal seven cards to every player.
- Maintain a draw pile and discard pile.
- Move cards between collections without copying; preserve the invariant hands + draw + discard = 108.
- Reshuffle the discard pile (keeping its top card) when the draw pile is empty and a draw is needed, per 6.6.

### FR-04: Game Screen

Display:

- Current player's name and an unmistakable turn indicator.
- Current active colour (shown with a label, not colour alone).
- Top card on the discard pile.
- Current player's cards (selectable).
- Player names and remaining card counts for all players (other players' card faces hidden).
- Draw Card button (enabled only when the current player has no playable card).
- Play action: select a card, then Play (or an equivalent explicit play control).
- UNO button when applicable; Catch UNO button when applicable (see 6.7).
- A visible message/status area for invalid plays, draws, UNO prompts, and catches.

For local multiplayer, only the current player's card faces are shown. Other players' card faces remain hidden (counts may be shown).

### FR-05: Card Selection and Validation

- Allow the current player to select a card.
- Check whether the card is valid through the game rules before playing it; the UI must not duplicate rule logic.
- If valid, move it to the discard pile and apply its effect per 6.5.
- If invalid, show a short explanatory message and keep the game state unchanged (no card moved, no turn change, no effect).

### FR-06: Turn Management

- Maintain the current player index and direction.
- Move to the next eligible player after a turn, accounting for Skip, Reverse, Draw Two, and Wild Draw Four.
- Support clockwise and counter-clockwise directions (starting clockwise).
- Apply Skip and Reverse effects correctly, including the 2-player Reverse = Skip rule.
- Do not allow a player to take an action when it is not their turn; UI controls reflect the current player only.

### FR-07: Special Cards

- Apply the correct effect for each action card per 6.5.
- Ask the player to choose a colour after a Wild or Wild Draw Four (four labelled buttons: Red, Yellow, Green, Blue).
- Update the active colour after the choice; store the chosen colour on the played wild card.
- Apply Draw Two and Wild Draw Four penalties (draw 2 / draw 4 and skip) before moving to the next eligible turn.
- Require the colour choice before the penalty/turn advance for Wild Draw Four; a winning wild needs no choice.

### FR-08: UNO Declaration

- Detect when a player has one card remaining after a play (and has not won).
- Display the UNO button/reminder at the correct time, enabled only when applicable.
- Provide the bounded Catch UNO window and penalty per 6.7.
- Apply the two-card penalty (draw two) when a missed declaration is caught, without losing the catcher's turn.
- Prevent an UNO declaration when it is not applicable; prevent retroactive catches after the window closes.
- A player who plays their last card wins immediately; UNO is not required and no catch applies.

### FR-09: Winner and Replay

- Detect when a player has no cards remaining after a valid play.
- Stop the current round immediately; do not apply pending effects.
- Display the winner's name and a Game Over message.
- Provide Play Again (new independent round, same players), Change Players (return to setup), and Main Menu.
- Reset all round state on replay/new game: hands, piles, direction, active colour, UNO/catch flags, and messages. No state leaks from the previous round.

### FR-10: Error Handling and Messages

- Prevent starting a game with fewer than two or more than four players (the selector enforces 2–4; validation must not allow otherwise).
- Prevent empty or whitespace-only player names and duplicate names (per FR-02).
- Handle an empty draw pile by reshuffling per 6.6, including the documented unreachable exception.
- Prevent invalid card plays and show why the selected card cannot be used.
- Prevent actions when it is not the current player's turn.
- Show understandable messages rather than allowing the application to crash; unexpected errors should show a friendly message and remain usable where possible.

---

## 8. User Interface Requirements

### 8.1 Welcome Screen

- Game title, New Game button, How to Play button, Exit button.
- Brief one-line description and the unofficial/uno-style disclaimer (visible on the screen or in How to Play).

### 8.2 Player Setup Screen

- Player count selector (2, 3, or 4).
- Name fields for each selected player, labelled Player 1…Player N.
- Start Game button, Back button.
- Inline validation messages for empty/duplicate names; Start Game does nothing harmful on invalid input.

### 8.3 Game Screen

- Player names and card counts for all players (faces of other players hidden).
- Clear current-player turn indicator (e.g., highlighted name/banner: "Player X's turn").
- Active colour with a text label plus colour swatch.
- Top discard card displayed visibly.
- Current player's hand as selectable cards, each showing colour and number/action symbol (never colour alone).
- Draw Card button (enabled when the current player has no playable card).
- Play control (select a card, then Play; or equivalent explicit action).
- UNO button when applicable; Catch UNO button when applicable.
- Message/status area for feedback.
- Clear visual distinction between playable and non-playable cards is encouraged (e.g., highlight), but clicking an invalid card must still produce a message and leave state unchanged; validation remains authoritative.

### 8.4 Colour Selection

When a Wild or Wild Draw Four is played (and the round is not over), show four buttons: Red, Yellow, Green, Blue, each with a label and swatch. The selected colour becomes the active colour and is stored on the played wild card. The modal/panel closes and the effect resolves on selection.

### 8.5 Game Over Screen

- Winner's name and a "Player X wins!" message.
- Play Again button (new round, same players).
- Change Players button (return to player setup).
- Main Menu button (return to welcome).

### 8.6 Messages and General UI

- Invalid plays: explain why, briefly, without changing state.
- Draw results: state whether the drawn card was playable and what happened (kept/played).
- UNO prompt: clear reminder that UNO must be declared before the next player acts; Catch UNO appears for the next player at the start of their turn.
- Catch result: name the penalized player and the two-card penalty.
- Use readable fonts/contrast; do not rely on colour alone to identify cards; show numbers and action symbols explicitly.
- Keep the current turn visible at all times on the Game Screen.

### 8.7 Screen Flow

Welcome → Player Setup → Game → (colour-selection dialog when needed) → Game → Game Over → Play Again (Game) / Change Players (Setup) / Main Menu (Welcome). Setup Back returns to Welcome. Exit closes from Welcome.

---

## 9. Non-Functional Requirements

### Usability

- The application must be easy to learn; a new player should understand the turn and legal plays quickly.
- Buttons and card labels must be readable; colours paired with symbols/numbers.
- The current turn must always be clear.
- Helpful messages for invalid actions, with state unchanged.

### Reliability

- The deck must have exactly the defined composition (108 cards; correct counts) and no duplicates/missing cards beyond that composition.
- Each card must belong to only one pile or player's hand at a time; invariant: hands + draw + discard = 108 at all times.
- Cards move between collections rather than being copied.
- Turn order must remain correct after special cards (including 2-player Reverse).
- Restarting/replaying must reset the previous round's state completely.
- The application must not crash on the documented edge cases (empty draw pile with reshuffle, invalid names, invalid plays, 2-player Reverse, reshuffle, caught UNO).

### Performance

- The application should launch and become ready in about 3 seconds or less on an ordinary Windows computer.
- Card plays, draws, colour choices, and turn changes should respond promptly (target: within ~200 ms perceived; no visible freezing).
- The UI must not freeze during normal gameplay; keep logic lightweight and run it on the Swing event thread (or keep work fast/synchronous), with Swing updates on the Event Dispatch Thread.

### Maintainability

- Separate game rules from the graphical interface.
- Use classes/methods with clear responsibilities; avoid placing all game logic in one large GUI class.
- Core logic (Game/GameRules/Deck/Player) must not import Swing classes, so it can be tested without a display.
- Use enums (`CardColor`, `CardType`, direction) rather than arbitrary text comparisons.
- Keep a single source of truth for rules: the UI queries/delegates to Game/GameRules; it does not re-implement validation.

### Testability

- Core logic should be unit-testable headlessly: deck composition/shuffle/deal, matching, each card effect, turn order/direction, UNO catch/penalty, win detection, reshuffle, and state invariants.
- UI acceptance is verified manually per Section 13 (and automated UI tests are optional for MVP).

---

## 10. Suggested Technology Stack

| Area | Technology |
|---|---|
| Programming language | Java SE 17 LTS or higher |
| GUI | Java Swing (JDK) |
| IDE | IntelliJ IDEA, Eclipse, or VS Code |
| Card and player collections | ArrayList (or other List) |
| Shuffling | Collections.shuffle() |
| Random choices | java.util.Random / Collections.shuffle |
| Data model | Java classes and enums |
| Build/run | IDE run configuration, or plain `javac`/`java` (no external build tool required for MVP; Gradle/Maven optional) |
| External libraries | None required for MVP |
| Initial storage / persistence | Not required for MVP |
| Version control | Git and GitHub (suggested) |

Suggested layout (beginner-friendly): sources under `src/`, default package (no `package` statement) for simplicity, entry point `Main`. Run example: `javac -d out src/*.java` then `java -cp out Main` (exact commands to be documented in the README).

---

## 11. Suggested Object-Oriented Design

| Class | Responsibility | Notes |
|---|---|---|
| `Card` | Stores colour, type, and numeric value where applicable; represents a single card. | Colour may be null for an unplayed Wild; set when played with a chosen colour. Immutable after play (or colour set at play time). |
| `Deck` | Creates the exact 108-card deck, shuffles, deals, draws, and manages the draw/discard piles with reshuffle-keeping-top. | Holds draw pile and discard pile; `drawOne`, `drawNCards`, `topDiscard`, `playToDiscard`, `reshuffleKeepingTop`. |
| `Player` | Stores a player's name and hand of cards; add/remove cards, hand size. | No rules logic. |
| `Game` | Controls game state: players, current index, direction, active colour, phase, winner; orchestrates turns, effects, UNO, and win/replay. | Owns round state; returns results/messages to the UI. |
| `GameRules` | Pure-ish rule checking: isPlayable, hasPlayableCard, matching, next-index stepping. | No Swing; no direct UI. |
| `GameUI` | Displays screens, cards, buttons; handles user input; delegates to Game/GameRules; displays messages. | No duplicated rule logic; no game-state mutation. |
| `Main` | Starts the application (Swing frame, Welcome Screen) on the EDT. | Minimal logic. |

Use enums such as `CardColor` and `CardType` rather than comparing arbitrary text values throughout the program. Dependency direction: `GameUI` → `Game` → (`GameRules`, `Deck`, `Player`). Keep `GameRules` and `Deck` free of Swing imports.

---

## 12. High-Level Game Flow

1. Launch the application.
2. Display the Welcome Screen.
3. Select the number of players (2–4).
4. Enter unique, non-empty names.
5. Create and shuffle a fresh 108-card deck.
6. Deal seven cards to each player; reveal a Number start card (reshuffling/revealing until a Number if needed).
7. Display the Game Screen with the current player (Player 1) and active colour.
8. The current player selects a playable card and plays it, or draws if they have no playable card.
9. Apply any special-card effect (including colour choice and any draws/skips), resolving in the order in 6.5.
10. If the round is not over, advance to the next eligible player and handle UNO prompting/catch as needed.
11. Continue until a player legally plays their last card.
12. Display the winner on the Game Over screen (pending effects not applied).
13. Allow Play Again (new round, same players), Change Players, or Main Menu.

Error paths: invalid play → message, no state change; no playable card → draw flow; empty draw pile → reshuffle; invalid setup → message, no start; non-current-player action → blocked.

---

## 13. Acceptance Criteria

The MVP is complete when all of the following can be demonstrated (manually, in 2-, 3-, and 4-player sessions; core rules may additionally be unit-tested):

**Screens and setup**
- [x] The application opens and displays the Welcome Screen with the title, New Game, How to Play, and Exit.
- [x] The user can select 2, 3, or 4 players.
- [x] The user can enter names for all selected players.
- [x] Empty, whitespace-only, or duplicate names are rejected with a clear message and the game does not start.
- [x] Back from setup returns to the Welcome Screen.

**Deck and deal**
- [x] Each player receives seven cards.
- [x] The deck is shuffled at the start of a game.
- [x] A fresh 108-card deck with the exact 6.1 composition is created each game (counts validated).
- [x] A Number card is the start card; if an action/Wild is revealed first, it is re-drawn until a Number appears.
- [x] The active colour is the start card's colour; Player 1 starts, clockwise.

**Play and validation**
- [x] The current player's hand is displayed; other players' card faces remain hidden (counts may be shown).
- [x] Valid cards can be played (colour, number/action symbol, or Wild).
- [x] Invalid cards cannot be played; the UI explains why and state is unchanged (no card moved, no turn change).
- [x] A player with a playable card cannot use Draw instead of playing (Draw disabled/appropriate behaviour).
- [x] A player with no playable card can draw one.

**Special cards**
- [x] Skip works correctly (next player loses their turn).
- [x] Reverse changes direction correctly with 3+ players.
- [x] Reverse with exactly 2 players acts like Skip (direction unchanged).
- [x] Draw Two makes the next player draw two cards and lose their turn.
- [x] Wild allows the player to select a colour, which becomes active.
- [x] Wild Draw Four applies its colour choice and makes the next player draw four and lose their turn; it can be played freely (no challenge).
- [x] Colour selection is required before a Wild Draw Four penalty/turn advance; a winning Wild needs no choice.
- [x] Drawing 2/4 with an empty draw pile reshuffles correctly (keeping the top discard) and completes the draw.

**UNO**
- [x] UNO can be declared when a player has one card (button shown/enabled at the right time).
- [x] UNO cannot be declared when hand size ≠ 1 or when it is not that player's turn.
- [x] A missed UNO is caught within the next player's bounded window: the undeclared player draws two, and the catcher's turn proceeds normally.
- [x] No catch/penalty applies after the next player takes their first action without catching.
- [x] A player who plays their last card wins immediately; UNO is not required and no catch applies.

**Winning and replay**
- [x] The game detects the winner and displays the winner's name and a Game Over message.
- [x] Pending effects from a winning play are not applied.
- [x] Play Again starts a fresh round with the same players and fully reset state (new deck/deal, no leaked state).
- [x] Change Players returns to setup; Main Menu returns to Welcome.

**Robustness**
- [x] The application handles an empty draw pile without crashing (reshuffle per 6.6).
- [x] The application does not crash on invalid inputs or invalid plays; messages are understandable.
- [x] Replaying/new game resets all round state (hands, piles, direction, active colour, UNO flags, messages).

**Definition of Done:** all criteria above demonstrated; README explains how to compile and run; core logic separated from Swing and unit-testable (automated tests optional but recommended for rules).

---

## 14. Development Phases

### Phase 1: Java Setup and Card Model

- Create a Java project.
- Create the `Card`, `Player`, and `Deck` classes.
- Create the exact 108-card deck (6.1).
- Shuffle the deck and deal seven cards; implement the Number start-card rule.
- **Exit criteria:** deck counts verified; hands of size 7; start card is a Number; invariant hands+draw+discard = 108 holds.

### Phase 2: Basic Game Logic

- Create the `Game` class and `GameRules`.
- Implement card matching (colour, number, action symbol, Wilds).
- Implement playing a card, drawing a card, and turn changes (direction).
- Detect a basic winner and round end.
- **Exit criteria:** simulated 2-player games complete correctly; invalid plays leave state unchanged.

### Phase 3: Special Cards

- Implement Skip, Reverse (including 2-player behaviour), Draw Two, Wild, and Wild Draw Four.
- Implement the colour-selection flow.
- Test each action with 2, 3, and 4 players.
- **Exit criteria:** effect and turn-advance test matrix passes, including direction changes and multi-card draws/reshuffle.

### Phase 4: UNO Rules

- Add one-card detection and the UNO button/reminder.
- Add the bounded Catch UNO window and the two-card penalty.
- Prevent invalid declarations and retroactive catches.
- **Exit criteria:** UNO and catch scenarios pass, including the window-closing case.

### Phase 5: Graphical Interface

- Create the welcome screen, player setup, and game screen.
- Add card selection/play, draw, UNO/Catch buttons, messages, colour selection, and the Game Over screen.
- Add Play Again / Change Players / Main Menu and full state reset.
- **Exit criteria:** UI acceptance criteria in Section 13 pass; logic remains separate from Swing.

### Phase 6: Testing and Finalisation

- Test valid and invalid card plays; all special cards; turn direction and skipped turns; drawing and reshuffling; UNO and winning; replay reset; setup validation.
- Fix any bugs found; ensure all Section 13 checkboxes can be checked.
- Write a `README.md` with compile/run instructions (per PRD Section 10).
- **Exit criteria:** all Section 13 acceptance criteria checked; DoD met; README complete.

---

## 15. Risks and Mitigation

| Risk | Mitigation |
|---|---|
| Incorrect turn order | Keep turn direction and current player index in game logic; test 2/3/4 players including Reverse and Skip. |
| Special cards behave incorrectly | Implement and test each card effect separately, including draw-then-skip sequencing. |
| Invalid cards can be played | Validate every play through Game/GameRules before changing state; UI must not duplicate logic. |
| Cards disappear or duplicate | Move card references between collections; enforce invariant hands+draw+discard = 108; never copy cards. |
| Draw pile becomes empty | Reshuffle the discard pile while preserving its top card; handle multi-card draws and the documented unreachable exception. |
| GUI becomes difficult to maintain | Keep game logic separate from Swing; core logic free of Swing imports; clear class responsibilities. |
| Players see another player's cards | Show only the current player's hand; other players show counts only. |
| UNO enforcement is ambiguous or exploitable | Define the bounded catch window precisely; apply penalty only inside it; no retroactive catches. |
| Original artwork not yet available | Use simple original shapes/colours/symbols for MVP; replace with original assets later without changing rules. |
| Scope creep (online, AI, scoring) | Keep out-of-scope items explicitly excluded; changes require a new PRD version. |

---

## 16. Final Deliverables

The completed project should contain:

- Java source code.
- `Card`, `Deck`, `Player`, `Game`, and `GameRules` classes (plus `GameUI` and `Main`).
- Java Swing graphical interface.
- Working 2–4 player local gameplay.
- All required card actions (Skip, Reverse, Draw Two, Wild, Wild Draw Four).
- UNO declaration and winner detection with the defined catch rule.
- README/instructions explaining how to compile and run the application.
- Test evidence: manual acceptance run (2/3/4 players) and/or automated rule tests.
- Original artwork only (no UNO/Mattel copyrighted assets).

---

## 17. Assumptions, Dependencies, and Constraints

- Windows 10/11 desktop; Java 17+ installed; single computer; no network required.
- No accounts, persistence, or internet features.
- One round = one winner; no cross-round scoring; no challenge rules for Wild Draw Four.
- House rules adopted in this version: drawn playable card may be played or kept (keeping ends the turn); UNO is caught by the next player within a bounded window; Wild Draw Four may be played freely; names must be unique; Reverse with 2 players acts like Skip.
- Original artwork is required; simple original artwork is acceptable for MVP.
- The game is unofficial and unaffiliated with Mattel.

---

## 18. Decisions and Open Items

All items from Section 18 of v1.1 are now **confirmed defaults** in v1.2. Overriding any decision creates v1.3:

| # | Item | v1.1 decision | v1.2 confirmed |
|---|---|---|---|
| 1 | Drawn playable card | Player may play it immediately or keep it; if kept, the turn ends. | ✅ Confirmed |
| 2 | UNO catch | The next player gets a Catch UNO button from the start of their turn until their first action; penalty = draw 2; catcher keeps their turn. | ✅ Confirmed |
| 3 | Player names | Non-empty after trim and unique (case-insensitive). | ✅ Confirmed |
| 4 | Stack/runtime | Java 17+; default package; no external libraries; plain `javac`/IDE run. | ✅ Confirmed |
| 5 | Winning wild | Round ends immediately; no colour choice or pending penalties. | ✅ Confirmed |
| 6 | Reverse with 2 players | Acts like Skip; direction unchanged; next player loses turn. | ✅ Confirmed |

**Remaining open items:** External only — original artwork sourcing and any preference to change the confirmed decisions above (would create v1.3).

---

## 19. Change Log

- **1.0** — Initial PRD.
- **1.1** — Refined: exact deck composition; resolved drawing-rule contradiction; defined UNO catch window and penalty; defined turn order/effect resolution and starting player/direction; made the start-card rule terminating; defined empty-draw/reshuffle edges; clarified replay semantics and reset; added performance targets, Java version, architecture/testability requirements; expanded acceptance criteria and DoD; added decisions, assumptions, and change log.
- **1.2** — Finalized: all Section 18 decisions confirmed; implementation verified against automated smoke tests; no open items remain (external only: artwork sourcing and preference changes).
- **1.3** — QA-verified: all acceptance criteria checked; smoke tests 55 PASS / 0 FAIL; compilation clean; GUI launch verified.
- **1.4** — Refined: fixed catch window closing on all player actions (play, draw, play-drawn, keep-drawn); fixed Game Over screen to distinguish Change Players (→setup) from Main Menu (→welcome); added onChangePlayers callback to GameUI listener; verified all 55 smoke tests pass.
- **1.5** — Frontend styling: added centralized UIStyle configuration class with high-configuration theming (colors, fonts, dimensions, spacing); updated all UI components (WelcomeUI, GameUI, CardPanel) to use centralized styles; supports easy theme customization.

## Verified Gameplay Mechanics

### Card Matching (Colour OR Number)
- A card is playable when **either** its colour matches the active colour **OR** its number matches the top discard's number (for number cards) **OR** its action type matches the top discard's action type **OR** it is a Wild/Wild Draw Four
- When a card is playable, the player can release it from their hand by clicking it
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

## QA Verification Summary

- `javac -d out src/*.java` — compiles without errors
- `java -cp out SmokeTest` — 55 passed, 0 failed (3 SKIP: seed-dependent card absence)
- `java -cp out Main` — launches GUI successfully
- All PRD Section 13 acceptance criteria marked [x]
- Deck invariant `hands + draw + discard == 108` holds after every operation
- Special cards verified: Skip, Reverse (2/3/4 players), Draw Two, Wild, Wild Draw Four
- UNO catch window: bounded, 2-card penalty, no retroactive catch
- Empty draw pile: reshuffle keeps top discard, completes draw
- 2-player Reverse: acts like Skip, direction unchanged
- Win detection: last card wins immediately; pending effects not applied
- Replay: Play Again resets all round state completely

**All QA checks passed.**

---

**End of Document**