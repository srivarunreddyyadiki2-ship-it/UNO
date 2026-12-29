# Product Requirements Document (PRD)
## UNO — Local Multiplayer Card Game

**Document Version:** 2.0 (Part I: Java desktop, Part II: Web Edition)
**Supersedes:** 1.5 (file UNO_Game_PRD_v1.2.md)
**Date:** 2026-12-29
**Status:** Part I complete (Java desktop). Part II implemented and deployed in a Podman container.
**Project Type:** Desktop game (Part I) and browser game (Part II)
**Target Platform:** Windows desktop with Java Swing (Part I); any modern browser on PC or phone on the same Wi-Fi (Part II)
**Recommended Technology:** Java 17+ and Swing (Part I); Node.js 24, Express 5, ws, better-sqlite3, HTML/CSS/JavaScript, Podman (Part II)
**Players:** Part I: 2–4 players on one computer. Part II: 2–4 players on different devices over LAN, or 1 human vs AI.

> **Branding note:** This is an educational, UNO-style project, not an official Mattel product. It must use original interface artwork and must not use UNO logos or copyrighted card artwork unless properly licensed. The working game title is "UNO"; the How to Play screen should carry the disclaimer that the game is unofficial and unaffiliated with Mattel.

> **Scope note for v2.0:** Sections 1–19 describe the Java desktop edition (Part I) and stay valid for it. Part II (Sections 20–27) describes the Web Edition that is now used on phones and PCs. Where Part II differs from Part I (online LAN play, AI opponent, phone browser, 20-second turn timer, +4 stacking, no Wild Draw Four challenge), Part II is authoritative.

---

## Document Change Summary (1.5 → 2.0)

- **Web Edition added (Part II):** browser game with a Node.js WebSocket server, LAN rooms for 2–4 players, and a 1 vs 1 AI mode.
- **Rules updated:** 20-second turn timer; Wild Draw Four is legal at any time with no challenge prompt; +4 stacking chain; 5-second UNO prompt with 2-card penalty; drawing is allowed even with a playable card.
- **Layout updated:** Welcome, New Game, Lobby, and Game Over screens are centered; the Game screen fits the device height (100dvh) with a scrollable hand and a small-screen rule.
- **Delivery:** Podman container with a SQLite data volume, plus a user-space LAN forwarder on port 3001 for phones.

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
- **2.0** — Added Web Edition (Part II): LAN rooms, AI 1 vs 1, +4 stacking, no Wild Draw Four challenge, 20-second turn timer, 5-second UNO prompt, device-fit centered layout, no-store caching, Podman container, and LAN forwarder.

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

# Part II — Web Edition (v2.0)

## 20. Web Edition Overview

The Web Edition runs in a browser. One server in a Podman container hosts the game. Players open the same web address on PCs or phones on the same Wi-Fi. The server keeps all game state and sends each device only its own hand.

The web code is in `web/`:

- `web/backend/` — Node.js server (`server.js`), game engine (`gameLogic.js`), AI (`ai.js`), database (`db.js`).
- `web/frontend/` — `index.html`, `setup.html`, `game.js`, `setup.js`, `style.css`.
- `web/database/uno.db` — SQLite database.
- `web/Containerfile`, `web/.containerignore` — container build.
- `web/tools/lan-proxy.js` — LAN port forwarder for Windows.

Main additions over Part I:

1. Online LAN play for 2–4 players in rooms with codes.
2. AI opponent for 1 vs 1.
3. Phone-friendly layout that fits the device screen.
4. 20-second turn timer.
5. +4 stacking and no Wild Draw Four challenge.
6. Podman container delivery and LAN access.

---

## 21. Scope and Rule Changes

### 21.1 Scope added (replaces the Part I non-goals for the Web Edition)

- Online play on the local network (LAN). No internet matchmaking.
- Computer opponent in a 1 vs 1 room.
- Phone browser support.
- Podman container and a LAN port forwarder.
- SQLite database with `users`, `games`, `game_players`, and `game_history` tables. REST endpoints use it (`/api/users`, `/api/games`, `/api/games/:roomCode/join`). Live rooms are held in server memory and are lost when the server stops.

Still out of scope: public internet play, a login/account screen, leaderboards, voice chat, purchases or ads, multi-round scoring, saving and resuming a room after a server restart, and a challenge for Wild Draw Four.

### 21.2 Rule changes from Part I

| Topic | Part I (Java desktop) | Part II (Web Edition) |
|---|---|---|
| Turn timer | None | 20 seconds per player per turn. On timeout the player draws 1 card (if not already drawn) and the turn passes. If a +4 chain is pending, the player takes the chain instead. |
| Wild Draw Four | Always playable; no challenge | Always playable, even with a card of the active colour. No accept/challenge prompt. |
| +4 stacking | None | A +4 adds 4 to a pending penalty. The next player can play a +4 to add 4 more. Only +4 is playable while a penalty is pending. A player without +4 takes all cards and is skipped. Taking from the draw pile or timing out also takes all cards and passes the turn. The turn label shows `+4 chain: N cards`. |
| Drawing | Draw only when no playable card; a drawn playable card may be played or kept | A player may draw even if they hold a playable card. They draw one card per turn. After the draw, if any card in the hand is playable, they can play a playable card or press **Next** to keep it. If no card is playable, the turn passes at once. |
| UNO | Catch window for the next player; 2-card penalty | After a play leaves 1 card, the game pauses in the UNO prompt for 5 seconds. The player presses **Say UNO** to continue. If not declared in 5 seconds, the player draws 2 cards and the turn passes. Other players can press **Catch UNO** while the prompt is open. |
| Setup | Player count 2–4 and unique names | Host creates a room or starts an AI game. Others join with a 6-character room code. Names are trimmed and 1–20 characters long. Minimum 2 players, maximum 4. |
| Disconnect | Not applicable | The seat stays in the game and shows "left". If it is their turn, the turn passes to the next connected player. If they were choosing a colour, RED is chosen. During the UNO prompt, the 5-second timer resolves the turn. |
| Rematch | Any player can press Play Again | Only the room host can press Play Again. A new round starts with the same players and seats. Other players see a waiting message. |

Deck, start card, matching, Skip, Reverse (2 players = Skip), Draw Two, Wild, winner detection, and pending effects not applied on a winning play stay the same as Part I.

---

## 22. Functional Requirements

### FR-W01: Welcome and New Game

- `index.html` shows the Welcome screen: title "UNO", a one-line description, New Game, How to Play, and Exit. The screen is centered on the page.
- New Game opens `setup.html` ("New Game" page) with a name field, Create Room, a room code field with Join Room, and Play vs AI (1 vs 1).
- Buttons stay disabled until a name is entered. Join Room also needs a room code of at least 4 characters. The room code field converts letters to upper case and keeps only A–Z and 0–9.
- How to Play shows the current rules summary, including the 20-second timer, +4 stacking, and "First to 0 cards wins."
- Back returns to the Welcome screen. Exit calls `window.close()`; some browsers block scripts from closing a tab.
- The keyboard focus starts in the name field.

### FR-W02: Room and Lobby

- Create Room opens the lobby and creates a room with a random 6-character code (A–Z, 0–9).
- Join Room joins an open room with the entered code. Errors: "Room not found. Check the code.", "This game has already started.", "This room is full.", "You are already in this room."
- The lobby shows the room code, the list of players, the host-only Start Game button, and Leave.
- The host can start when at least 2 players are in the room. The host leaving the lobby passes host to the next player. If the lobby becomes empty, the room is deleted.
- During a game, a new player cannot join.

### FR-W03: Game Screen and Device Fit

- The game screen shows the top discard card, the draw pile, the turn label with countdown, the active colour, all players with card counts and card backs for other players, the player's own hand, and the UNO, Catch UNO, and Main Menu buttons.
- Only the player's own hand is sent to the device. Other devices receive card counts only.
- The screen fits the device height (`100dvh`). The hand area scrolls when it is too tall. A small-screen rule applies for widths up to 600 px or heights up to 700 px.
- The Welcome, New Game, Lobby, and Game Over screens are centered vertically and horizontally.
- Animations: a 1.5-second shuffle overlay before cards are dealt, a deal animation for cards, a card pop on play, and confetti on the Game Over screen.

### FR-W04: Turn Timer (20 seconds)

- Each turn has 20 seconds. The server sends `turnSecondsLeft`. The turn label shows the remaining seconds and updates 4 times per second.
- On timeout the server does this: if a +4 chain is pending, the player takes all cards; otherwise, if the player has not drawn this turn, the player draws 1 card. Then the turn passes and `turn_timeout` is broadcast.

### FR-W05: Drawing and Playing

- The draw pile is clickable only on the player's turn while the game is in progress.
- One draw per turn. After drawing, if any card in the hand is playable, the player keeps the turn, the hand is updated, and **Next** becomes enabled. The player can play any playable card or press Next to keep it and end the turn.
- If no card is playable after the draw, the turn passes at once.
- Playing a card is a click on a playable card in the hand. While a +4 chain is pending, only Wild Draw Four cards are active.

### FR-W06: Wild and +4 Stacking

- Wild and Wild Draw Four open the colour picker with Red, Yellow, Green, and Blue.
- A winning Wild or Wild Draw Four ends the round at once; no colour choice is needed.
- A Wild Draw Four adds 4 to the pending penalty. The next player sees the chain count and can play their own +4 (colour picker opens first) or take all cards by clicking the draw pile or by timing out. A player with no +4 takes the cards automatically and is skipped. The draw pile click while a chain is pending means "take the cards"; it is not a normal draw.

### FR-W07: UNO Declaration and Catch

- When a play leaves exactly one card, the game pauses in the UNO prompt and starts a 5-second timer.
- The player can press **Say UNO**. The turn then passes normally.
- Other players can press **Catch UNO** while the prompt is open. The player who did not declare draws 2 cards.
- If nobody declares within 5 seconds, the player draws 2 cards and the turn passes.
- A player who plays their last card wins at once; UNO is not needed.

### FR-W08: Game Over and Rematch

- The Game Over screen shows the winner's name, a trophy, confetti, Play Again, Change Players, and Main Menu.
- Only the host can press Play Again. It starts a new round with the same players and seats. Non-hosts see "Waiting for the room host to start a new round."
- Change Players closes the connection and opens the New Game page. Main Menu closes the connection and opens the Welcome screen.

### FR-W09: AI 1 vs 1

- The New Game page has a **Play vs AI (1 vs 1)** button. It is enabled after a name is entered.
- The AI sits in seat 1. The human sits in seat 0 and is the host. No lobby is shown; the game starts at once.
- AI timing: the AI acts after about 1.1 seconds; for UNO it waits about 1.8 seconds so the human can catch it.
- AI choice order: playable DRAW_TWO first, then SKIP, REVERSE, NUMBER, WILD, and finally WILD_DRAW_FOUR. When it must choose a colour, it picks the colour with the most cards in its hand (ties go to Red, Yellow, Green, Blue order).
- Facing a +4 chain, the AI plays a +4 if it has one; otherwise it takes the cards.
- The AI room still uses the normal room, turn timer, +4 stacking, and UNO rules.

### FR-W10: Error Handling and Messages

- Invalid plays, wrong turns, and server errors show a temporary notification in the center of the screen for about 3 seconds.
- The browser tries 3 WebSocket connections, 800 ms apart. If all fail, it shows a message that the server cannot be reached and asks the player to check the server and the same Wi-Fi.
- A lost connection during a game shows "Connection to the server closed." Another player leaving shows "<Name> left the game."

---

## 23. Web Screen Flow and Layout

Welcome (`index.html`) → New Game (`setup.html`):

- Create Room → Lobby → host presses Start Game → shuffle overlay → Game.
- Join Room → Lobby → wait for host → shuffle overlay → Game.
- Play vs AI → shuffle overlay → Game.

Game → colour picker (for Wild/+4) → Game.

Game → Game Over → Play Again (Game, host only) / Change Players (New Game page) / Main Menu (Welcome).

---

## 24. Web Acceptance Criteria and Verification

Items below were checked by engine tests, a WebSocket test script, and HTTP checks against the container and the LAN forwarder. The visual layout was not viewed in a browser or on a phone.

- [x] Server serves the frontend, `/api` works, and responses carry `Cache-Control: no-store`.
- [x] `TURN_TIME_MS = 20000`; the engine check prints `turnSecondsLeft = 20` (`TIMER OK`).
- [x] Wild Draw Four is legal at any time and challenge code is removed.
- [x] +4 stacking: a +4 adds 4 to the chain; only +4 is legal while the chain is pending; a player without +4 takes all cards and is skipped. Checked with 4 engine cases.
- [x] AI room: start, AI turns, AI colour choice, AI stacking +4, AI taking the chain, human win, Play Again into a second round, and no server errors (WebSocket test).
- [x] Room create/join, lobby update, and host-only Start Game.
- [x] Container `/api` and static files work. Container test: room `NOG7T6`, players `PodTester vs AI`.
- [x] LAN access through the forwarder on port 3001: WebSocket test with room `2UG09V` (`LanTester vs AI`) and page returns HTTP 200.
- [x] Served CSS contains the `100dvh` layout rules and pages link `?v=5`.
- [x] `node --check` passes for `gameLogic.js` and `game.js`.
- [ ] UNO 5-second prompt and Catch UNO flow in a live game (timer code is present; not covered by the automated run).
- [ ] Disconnect handling in a live multi-device game.
- [ ] Visual check of the centered Welcome/New Game/Lobby screens and the device-fit Game screen on a phone.

---

## 25. Web Deployment (Podman)

- Image build: `podman build -t uno-web -f web/Containerfile web`.
- Container run: `podman run -d --name uno-web -p 0.0.0.0:3000:3000 -v uno-web-data:/app/web/database uno-web`.
- The image is multi-stage: build stage is `node:24-bookworm-slim` with `python3`, `make`, and `g++` to compile `better-sqlite3` from source; runtime stage copies the compiled `node_modules`, backend, frontend, and database folder, exposes port 3000, and runs `node server.js`.
- The database folder is stored in the named volume `uno-web-data` at `/app/web/database`, so data survives container replacement.
- Podman on Windows publishes ports on 127.0.0.1 only. To let phones connect, `web/tools/lan-proxy.js` listens on `0.0.0.0:3001` and forwards to `127.0.0.1:3000`. Ports can be changed with `LISTEN_PORT` and `TARGET_PORT`.
- Start the forwarder with `node web/tools/lan-proxy.js`. It is a normal process, not a service; start it again after a reboot.
- On the PC: `http://localhost:3000/?v=5`. On phones: `http://10.50.64.102:3001/?v=5` (PC LAN address and forwarder port).
- The forwarder is needed because the shell has no admin rights to add a Windows `netsh portproxy` rule. An admin can instead forward `0.0.0.0:3000` to `127.0.0.1:3000`.

---

## 26. Web Risks and Known Limits

| Item | Current behaviour / limit |
|---|---|
| Live games on server stop | Rooms are in memory. A server restart ends all open rooms. |
| SQLite in the live flow | Tables exist and REST endpoints use them, but live game results are not written by the WebSocket server. |
| Phone access | Depends on the user-space forwarder on port 3001 and on the phone being on the same Wi-Fi. Windows Firewall must allow Node on that port. |
| Cache on devices | Responses use `no-store`; asset links carry `?v=5`. Bump the version after frontend changes and rebuild the image. |
| Image rebuild | Backend and frontend changes need a rebuild and container restart. |
| Exit button | `window.close()` is blocked by some browsers. |
| Challenge rule | Removed by design. Wild Draw Four is always legal. |

---

## 27. Change Log (Part II)

- **2.0** — Added Web Edition: Node.js WebSocket server, browser frontend, SQLite database, LAN rooms, 1 vs 1 AI, +4 stacking, no Wild Draw Four challenge, 20-second turn timer, 5-second UNO prompt, mobile-fit layouts, no-store caching, Podman container, and Windows LAN forwarder.

---

**End of Document**