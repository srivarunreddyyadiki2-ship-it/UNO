# Graph Report - UNO  (2026-12-31)

## Corpus Check
- 43 files · ~73,119 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .log 2, .bak 1)

## Summary
- 923 nodes · 1907 edges · 54 communities (46 shown, 8 thin omitted)
- Extraction: 82% EXTRACTED · 18% INFERRED · 0% AMBIGUOUS · INFERRED: 338 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2d61dc4d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Game
- UIStyle
- UNOGame
- Game
- Direction
- UNOChat
- Technical Requirements Document (TRD)
- Part II — Web Edition (v2.0)
- GameUI
- server.js
- 22. Functional Requirements
- package.json
- storage.js
- Product Requirements Document (PRD)
- Product Requirements Document (PRD)
- CardColor
- ws
- Technical Requirements Document (TRD)
- UNOMusic
- 4. Core Algorithms and Logic
- SettingsPage
- test_chat.js
- CardType
- 7. Functional Requirements
- 7. Functional Requirements
- 4. Core Algorithms and Logic
- handleWsMessage
- ProfilePage
- 3. Data Models
- Phase 1: Java Setup and Card Model
- 6. Game Rules and Card Types
- 6. Game Rules and Card Types
- 8. User Interface Requirements
- 8. User Interface Requirements
- 5. User Interface Specifications
- .createStandardDeck
- 14. Development Phases
- 14. Development Phases
- ai.js
- 9. Non-Functional Requirements
- 9. Non-Functional Requirements
- 6. Implementation Plan (Phases)
- lan-proxy.js
- db.js
- 7. Unit Testing Recommendations
- test_ws_temp.js
- 5. Scope
- 5. Scope
- Verified Gameplay Mechanics
- 2. System Architecture
- AGENTS.md
- Bug Fixes (v1.5)

## God Nodes (most connected - your core abstractions)
1. `Game` - 45 edges
2. `UNOGame` - 45 edges
3. `Card` - 43 edges
4. `Player` - 42 edges
5. `UNOChat` - 42 edges
6. `Game` - 29 edges
7. `PlayResult` - 26 edges
8. `GameState` - 26 edges
9. `CardColor` - 24 edges
10. `CardType` - 23 edges

## Surprising Connections (you probably didn't know these)
- `6.1 Deck` --references--> `CardType`  [INFERRED]
  UNO_Game_PRD_v1.1.md → src/CardType.java
- `Maintainability` --references--> `CardType`  [INFERRED]
  UNO_Game_PRD_v1.1.md → src/CardType.java
- `6.1 Deck` --references--> `CardType`  [INFERRED]
  UNO_Game_PRD_v1.2.md → src/CardType.java
- `Maintainability` --references--> `CardType`  [INFERRED]
  UNO_Game_PRD_v1.2.md → src/CardType.java
- `10. Suggested Technology Stack` --references--> `Main`  [INFERRED]
  UNO_Game_PRD_v1.1.md → src/Main.java

## Import Cycles
- None detected.

## Communities (54 total, 8 thin omitted)

### Community 0 - "Game"
Cohesion: 0.06
Nodes (13): Card, CardPanel, Deck, Game, PlayResult, Status, AWAITING_COLOUR, AWAITING_DRAW_DECISION (+5 more)

### Community 1 - "UIStyle"
Cohesion: 0.05
Nodes (13): Main, GameUI.GameStatusListener, PlayerSetupUI, BackHandler, StartHandler, UIStyle, WelcomeUI, StartGameHandler (+5 more)

### Community 2 - "UNOGame"
Cohesion: 0.09
Nodes (7): AVATAR_TONES, avatarInfo(), AVATARS, cardKey(), game, SoundFX, UNOGame

### Community 3 - "Game"
Cohesion: 0.10
Nodes (24): 14.1 Constants and Deck, 14.2 Setup (`init()`), 14.3 Matching, 14.4 Turn Flow and Effects, 14.5 +4 Stacking (`pendingDrawCount`), 14.6 Turn Timer, 14.7 Drawing Flow, 14.8 UNO Flow (+16 more)

### Community 4 - "Direction"
Cohesion: 0.12
Nodes (11): Direction, CLOCKWISE, COUNTER_CLOCKWISE, GameRules, TurnStep, SmokeTest, 9.1 Performance, 9.2 Maintainability (+3 more)

### Community 5 - "UNOChat"
Cohesion: 0.13
Nodes (3): CHAT_EMOJIS, UNOChat, VOICE_MIME_CANDIDATES

### Community 6 - "Technical Requirements Document (TRD)"
Cohesion: 0.05
Nodes (36): 10. Build and Run Instructions (for README), 11. Change Log, 1. Introduction, 2.1 Layered Design, 2.2 Dependency Direction, 2. System Architecture, 3.1 CardColor Enum, 3.2 CardType Enum (+28 more)

### Community 7 - "Part II — Web Edition (v2.0)"
Cohesion: 0.08
Nodes (26): 12.1 File Map, 12. Web Edition Architecture, 13.1 Card, 13.2 Game Object (`gameLogic.js`), 13.3 Room Object (`server.js`), 13. Web Data Models, 16.1 REST API, 16.2 WebSocket Messages: Client → Server (+18 more)

### Community 8 - "GameUI"
Cohesion: 0.11
Nodes (4): GameUI, MouseAdapter, GameStatusListener, MouseAdapter

### Community 9 - "server.js"
Cohesion: 0.10
Nodes (20): 13.4 Public State and Private Hand, COLORS, app, broadcastLobby(), broadcastState(), cleanName(), cors, crypto (+12 more)

### Community 10 - "22. Functional Requirements"
Cohesion: 0.09
Nodes (21): 20. Web Edition Overview, 21.1 Scope added (replaces the Part I non-goals for the Web Edition), 21.2 Rule changes from Part I, 21. Scope and Rule Changes, 22. Functional Requirements, 23. Web Screen Flow and Layout, 24. Web Acceptance Criteria and Verification, 25. Web Deployment (Podman) (+13 more)

### Community 12 - "package.json"
Cohesion: 0.12
Nodes (19): better-sqlite3, cors, express, uuid, dependencies, better-sqlite3@^13.2.0, cors@^2.8.6, express@^5.3.0 (+11 more)

### Community 13 - "storage.js"
Cohesion: 0.17
Nodes (16): applyAnimations(), applyTheme(), avatarForName(), avatarToneFor(), effectiveVolume(), getProfile(), getSettings(), recordGameResult() (+8 more)

### Community 14 - "Product Requirements Document (PRD)"
Cohesion: 0.11
Nodes (18): 10. Suggested Technology Stack, 12. High-Level Game Flow, 13. Acceptance Criteria, 15. Risks and Mitigation, 16. Final Deliverables, 17. Assumptions, Dependencies, and Constraints, 18. Decisions and Open Items, 19. Change Log (+10 more)

### Community 15 - "Product Requirements Document (PRD)"
Cohesion: 0.12
Nodes (16): 10. Suggested Technology Stack, 12. High-Level Game Flow, 13. Acceptance Criteria, 15. Risks and Mitigation, 16. Final Deliverables, 17. Assumptions, Dependencies, and Constraints, 18. Decisions and Open Items, 19. Change Log (+8 more)

### Community 16 - "CardColor"
Cohesion: 0.14
Nodes (6): CardColor, BLUE, GREEN, RED, YELLOW, ColourSelectionDialog

### Community 17 - "ws"
Cohesion: 0.15
Nodes (8): ws, WebSocket, ws, timer, WebSocket, ws, connect(), WebSocket

### Community 18 - "Technical Requirements Document (TRD)"
Cohesion: 0.14
Nodes (14): 10. Build and Run Instructions (for README), 11. Change Log, 1. Introduction, 8. Edge Cases and Exceptions, Bug Fixes (v1.5), Card Matching (Colour OR Number), Frontend Styling (v1.5), Game.java (+6 more)

### Community 20 - "4. Core Algorithms and Logic"
Cohesion: 0.15
Nodes (13): 4.10 Wild and Wild Draw Four, 4.11 Reshuffle Discard Pile into Draw Pile, 4.12 UNO Catch Window, 4.13 Turn Progression (Full Orchestration), 4.2 Shuffle, 4.3 Deal, 4.4 Start Card Determination, 4.5 Card Matching (isPlayable) (+5 more)

### Community 22 - "test_chat.js"
Cohesion: 0.20
Nodes (4): connect(), http, results, WebSocket

### Community 23 - "CardType"
Cohesion: 0.18
Nodes (9): CardType, DRAW_TWO, NUMBER, REVERSE, SKIP, WILD, WILD_DRAW_FOUR, 11. Suggested Object-Oriented Design (+1 more)

### Community 24 - "7. Functional Requirements"
Cohesion: 0.18
Nodes (11): 7. Functional Requirements, FR-01: Welcome Screen, FR-02: Player Setup, FR-03: Deck Management, FR-04: Game Screen, FR-05: Card Selection and Validation, FR-06: Turn Management, FR-07: Special Cards (+3 more)

### Community 25 - "7. Functional Requirements"
Cohesion: 0.18
Nodes (11): 7. Functional Requirements, FR-01: Welcome Screen, FR-02: Player Setup, FR-03: Deck Management, FR-04: Game Screen, FR-05: Card Selection and Validation, FR-06: Turn Management, FR-07: Special Cards (+3 more)

### Community 26 - "4. Core Algorithms and Logic"
Cohesion: 0.18
Nodes (11): 4.11 Reshuffle Discard Pile into Draw Pile, 4.12 UNO Catch Window, 4.13 Turn Progression (Full Orchestration), 4.2 Shuffle, 4.3 Deal, 4.4 Start Card Determination, 4.5 Card Matching (isPlayable), 4.6 Next Player Index (+3 more)

### Community 27 - "handleWsMessage"
Cohesion: 0.38
Nodes (11): broadcastChat(), getContext(), getRoom(), getRoomByWs(), handleChatMessage(), handleVoiceBinary(), handleVoiceMeta(), handleWsMessage() (+3 more)

### Community 29 - "3. Data Models"
Cohesion: 0.22
Nodes (8): 3.1 CardColor Enum, 3.2 CardType Enum, 3.3 Card Class, 3.4 CardColor Swatch (for UI), 3.5 Player Class, 3.6 GameState Class, 3. Data Models, 4.10 Wild Colour Choice

### Community 30 - "Phase 1: Java Setup and Card Model"
Cohesion: 0.36
Nodes (3): Phase 1: Java Setup and Card Model, 4.9 Draw Two and Wild Draw Four Effects, Phase 1: Java Setup and Card Model

### Community 31 - "6. Game Rules and Card Types"
Cohesion: 0.22
Nodes (9): 6.1 Deck, 6.2 Starting a Game, 6.3 Turn Order and Direction, 6.4 Valid Card Play, 6.5 Playing a Card and Resolving Effects, 6.6 Drawing Cards, 6.7 UNO Declaration, 6.8 Winning and Round End (+1 more)

### Community 32 - "6. Game Rules and Card Types"
Cohesion: 0.22
Nodes (9): 6.1 Deck, 6.2 Starting a Game, 6.3 Turn Order and Direction, 6.4 Valid Card Play, 6.5 Playing a Card and Resolving Effects, 6.6 Drawing Cards, 6.7 UNO Declaration, 6.8 Winning and Round End (+1 more)

### Community 33 - "8. User Interface Requirements"
Cohesion: 0.25
Nodes (8): 8.1 Welcome Screen, 8.2 Player Setup Screen, 8.3 Game Screen, 8.4 Colour Selection, 8.5 Game Over Screen, 8.6 Messages and General UI, 8.7 Screen Flow, 8. User Interface Requirements

### Community 34 - "8. User Interface Requirements"
Cohesion: 0.25
Nodes (8): 8.1 Welcome Screen, 8.2 Player Setup Screen, 8.3 Game Screen, 8.4 Colour Selection, 8.5 Game Over Screen, 8.6 Messages and General UI, 8.7 Screen Flow, 8. User Interface Requirements

### Community 35 - "5. User Interface Specifications"
Cohesion: 0.25
Nodes (8): 5.1 Screen Hierarchy, 5.2 Welcome Screen Components, 5.3 Player Setup Screen Components, 5.4 Game Screen Components, 5.5 Colour Selection Dialog, 5.6 Game Over Screen, 5.7 Messages, 5. User Interface Specifications

### Community 36 - ".createStandardDeck"
Cohesion: 0.29
Nodes (6): 4.1 Deck Creation (108-card composition), 4.1 Deck Creation (108-card composition), 9.1 Performance, 9.2 Maintainability, 9.3 Testability, 9. Non-Functional Implementation Notes

### Community 37 - "14. Development Phases"
Cohesion: 0.29
Nodes (7): 14. Development Phases, Phase 1: Java Setup and Card Model, Phase 2: Basic Game Logic, Phase 3: Special Cards, Phase 4: UNO Rules, Phase 5: Graphical Interface, Phase 6: Testing and Finalisation

### Community 38 - "14. Development Phases"
Cohesion: 0.29
Nodes (7): 14. Development Phases, Phase 1: Java Setup and Card Model, Phase 2: Basic Game Logic, Phase 3: Special Cards, Phase 4: UNO Rules, Phase 5: Graphical Interface, Phase 6: Testing and Finalisation

### Community 39 - "ai.js"
Cohesion: 0.33
Nodes (6): 15. AI Module (`ai.js`), bestColour(), COLOURS, decideAction(), TYPE_RANK, clearAITimer()

### Community 40 - "9. Non-Functional Requirements"
Cohesion: 0.33
Nodes (6): 9. Non-Functional Requirements, Maintainability, Performance, Reliability, Testability, Usability

### Community 41 - "9. Non-Functional Requirements"
Cohesion: 0.33
Nodes (6): 9. Non-Functional Requirements, Maintainability, Performance, Reliability, Testability, Usability

### Community 42 - "6. Implementation Plan (Phases)"
Cohesion: 0.33
Nodes (6): 6. Implementation Plan (Phases), Phase 2: Basic Game Logic, Phase 3: Special Cards, Phase 4: UNO Rules, Phase 5: Graphical Interface, Phase 6: Testing and Finalisation

### Community 43 - "lan-proxy.js"
Cohesion: 0.40
Nodes (3): LISTEN_PORT, net, TARGET_PORT

### Community 44 - "db.js"
Cohesion: 0.40
Nodes (3): Database, db, path

### Community 45 - "7. Unit Testing Recommendations"
Cohesion: 0.40
Nodes (5): 7.1 DeckTest, 7.2 GameRulesTest, 7.3 CardTest, 7.4 PlayerTest, 7. Unit Testing Recommendations

### Community 48 - "5. Scope"
Cohesion: 0.67
Nodes (3): 5.1 Minimum Viable Product (MVP), 5.2 Out of Scope for the First Version, 5. Scope

### Community 49 - "5. Scope"
Cohesion: 0.67
Nodes (3): 5.1 Minimum Viable Product (MVP), 5.2 Out of Scope for the First Version, 5. Scope

### Community 50 - "Verified Gameplay Mechanics"
Cohesion: 0.67
Nodes (3): Card Matching (Colour OR Number), Verified Gameplay Mechanics, Wild Card Play (Player Choice)

### Community 51 - "2. System Architecture"
Cohesion: 0.67
Nodes (3): 2.1 Layered Design, 2.2 Dependency Direction, 2. System Architecture

## Knowledge Gaps
- **17 isolated node(s):** `RED`, `YELLOW`, `GREEN`, `BLUE`, `NUMBER` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 344 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `CardType` connect `CardType` to `Game`, `Direction`, `CardColor`, `3. Data Models`, `Phase 1: Java Setup and Card Model`, `6. Game Rules and Card Types`, `6. Game Rules and Card Types`, `.createStandardDeck`, `9. Non-Functional Requirements`, `9. Non-Functional Requirements`, `.getDisplayName`?**
  _High betweenness centrality (0.231) - this node is a cross-community bridge._
- **What connects `RED`, `YELLOW`, `GREEN` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Game` be split into smaller, more focused modules?**
  _Cohesion score 0.06225868725868726 - nodes in this community are weakly interconnected._
- **Why does `Technical Requirements Document (TRD)` connect `Technical Requirements Document (TRD)` to `UIStyle`, `Part II — Web Edition (v2.0)`, `4. Core Algorithms and Logic`, `3. Data Models`, `5. User Interface Specifications`, `.createStandardDeck`, `6. Implementation Plan (Phases)`, `7. Unit Testing Recommendations`, `2. System Architecture`?**
  _High betweenness centrality (0.182) - this node is a cross-community bridge._
- **Should `UIStyle` be split into smaller, more focused modules?**
  _Cohesion score 0.053551912568306013 - nodes in this community are weakly interconnected._
- **Why does `shuffle()` connect `Game` to `Phase 1: Java Setup and Card Model`?**
  _High betweenness centrality (0.179) - this node is a cross-community bridge._
- **Should `UNOGame` be split into smaller, more focused modules?**
  _Cohesion score 0.09285714285714286 - nodes in this community are weakly interconnected._