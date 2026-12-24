import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 * Owns one round's state and orchestrates turns, effects, UNO and round end
 * (TRD 11 / PRD 6.5-6.8). No Swing imports: results are plain values or
 * message strings for the UI to display.
 *
 * Resolution order for a legal play (PRD 6.5):
 *  1. validate (illegal -> false / error, no state change)
 *  2. move the card to the top of the discard
 *  3. if it is a wild and the round is not over -> require a colour choice
 *     (a winning wild needs none)
 *  4. apply the immediate effect (draws / skips / direction)
 *  5. empty hand -> round ends now, pending effects NOT applied
 *  6. otherwise advance to the next eligible player
 *  7. one card left -> UNO obligation (declare before the next player acts)
 */
public final class Game {

    public enum Status {
        IN_PROGRESS,
        AWAITING_COLOUR,        // a wild was played; needs a colour choice
        AWAITING_UNO,           // the current player has 1 card; may declare UNO
        AWAITING_DRAW_DECISION, // drew a playable card; may play it or keep it
        ROUND_OVER
    }

    private final List<Player> players;
    private final Deck deck;
    private final GameState state;
    private final Random random;

    private Status status = Status.IN_PROGRESS;
    private Card pendingWild;                 // wild awaiting a colour choice
    private int pendingNextIndex = -1;        // next player once UNO is resolved
    private boolean pendingDirectionChanged;  // set when Reverse toggled direction

    public Game(List<Player> players, Random random) {
        if (players == null || players.size() < 2 || players.size() > 4) {
            throw new IllegalArgumentException("A round needs 2-4 players");
        }
        this.players = new ArrayList<>(players);
        this.random = random;
        this.deck = new Deck();
        this.state = new GameState(players, 0, Direction.CLOCKWISE, null);
        startRoundInternal();
    }

    private void startRoundInternal() {
        deck.startRound(players, random);
        state.setActiveColour(deck.topDiscard().getColor());
        state.setCurrentPlayerIndex(0);
        state.setDirection(Direction.CLOCKWISE);
        state.setRoundOver(false);
        state.setWinner(null);
        state.setUnoPendingIndex(-1);
        state.setUnoDeclared(false);
        state.setCatchOpen(false);
        status = Status.IN_PROGRESS;
        pendingWild = null;
        pendingNextIndex = -1;
        pendingDirectionChanged = false;
    }

    public List<Player> getPlayers() {
        return players;
    }

    public GameState getState() {
        return state;
    }

    public Deck getDeck() {
        return deck;
    }

    public Status getStatus() {
        return status;
    }

    public boolean isRoundOver() {
        return state.isRoundOver();
    }

    public Player getWinner() {
        return state.getWinner();
    }

    public Card getPendingWild() {
        return pendingWild;
    }

    /** Starts a fresh independent round with the same players (PRD 6.8 replay). */
    public void restartRound() {
        startRoundInternal();
    }

    public List<Card> getCurrentHand() {
        return state.getCurrentPlayer().getHand();
    }

    // ------------------------------------------------------------------
    // Playing cards
    // ------------------------------------------------------------------

    /** Plays the card at handIndex for the current player. */
    public PlayResult playCard(int handIndex) {
        if (state.isRoundOver()) {
            return PlayResult.error("The round is already over.");
        }
        if (status == Status.AWAITING_COLOUR) {
            return PlayResult.error("Choose a colour first.");
        }
        if (status == Status.AWAITING_DRAW_DECISION) {
            return PlayResult.error("Finish the drawn-card choice first.");
        }
        closeCatchWindowOnFirstAction();
        Player current = state.getCurrentPlayer();
        if (handIndex < 0 || handIndex >= current.handSize()) {
            return PlayResult.error("That card is not in your hand.");
        }
        Card card = current.getHand().get(handIndex);
        return playCardInternal(current, card, handIndex);
    }

    private PlayResult playCardInternal(Player player, Card card, int handIndex) {
        if (state.isRoundOver()) {
            return PlayResult.error("The round is already over.");
        }
        if (status != Status.IN_PROGRESS) {
            return PlayResult.error("Resolve the current prompt first.");
        }
        if (player != state.getCurrentPlayer()) {
            return PlayResult.error("It is not your turn.");
        }
        // Catching is a separate action; any other first action while the
        // Catch UNO window is open closes it with no penalty (PRD 6.7).
        closeCatchWindowOnFirstAction();

        if (handIndex < 0 || handIndex >= player.handSize()) {
            return PlayResult.error("That card is not in your hand.");
        }
        if (player.getHand().get(handIndex) != card) {
            return PlayResult.error("That card is not in your hand.");
        }
        if (!GameRules.isPlayable(card, state.getActiveColour(), deck.topDiscard())) {
            return PlayResult.error("This card does not match the active colour or the top card.");
        }

        // 2. Move the card to the discard (by reference).
        deck.playToDiscard(player, card);

        // 5a. Playing the last card wins immediately; no colour choice and no
        //     pending effects (PRD 6.5 step 5 / 6.8).
        if (player.handSize() == 0) {
            endRound(player);
            return PlayResult.win(player);
        }
        // Set the active colour to the played card's colour for non-wild cards.
        // For wild cards, the active colour is set after the player chooses a colour.
        if (!card.isWild()) {
            state.setActiveColour(card.getColor());
        }
        // 3. A wild needs a colour choice before its effect/advance.
        if (card.isWild()) {
            pendingWild = card;
            status = Status.AWAITING_COLOUR;
            return PlayResult.awaitingColour(card, player);
        }
        // 4-7. Non-wild: apply effect, then win/UNO/advance.
        resolvePlay(player, card);
        return result();
    }

    /** Applies the effect, then handles win / UNO / advance (PRD 6.5 steps 4-7). */
    private void resolvePlay(Player played, Card card) {
        applyEffect(played, card);

        if (played.handSize() == 0) {
            // Should not happen (win handled earlier) but keep it safe.
            endRound(played);
            return;
        }
        if (played.handSize() == 1) {
            // 7. UNO obligation: the current player declares before the next
            //    player acts. Keep them current so the UNO button is enabled.
            state.setUnoPendingIndex(players.indexOf(played));
            state.setUnoDeclared(false);
            state.setCatchOpen(false);
            status = Status.AWAITING_UNO;
        } else {
            clearUnoState();
            applyPendingAdvance();
            status = Status.IN_PROGRESS;
        }
    }

    /**
     * Applies a card's immediate effect (PRD 6.5 table) and records where the
     * turn should go (pendingNextIndex), without setting the current player
     * yet so a UNO prompt can pause the turn first. Penalty draws are applied
     * immediately (they are not pending turns).
     */
    private void applyEffect(Player played, Card card) {
        int playedIdx = players.indexOf(played);
        Direction dir = state.getDirection();
        switch (card.getType()) {
            case NUMBER:
            case WILD: {
                pendingNextIndex = GameRules.nextPlayerIndex(playedIdx, dir, players.size());
                break;
            }
            case SKIP: {
                pendingNextIndex = GameRules.applySkip(playedIdx, dir, players.size());
                break;
            }
            case REVERSE: {
                if (players.size() == 2) {
                    // 2-player Reverse acts like Skip; direction unchanged.
                    pendingNextIndex = GameRules.applySkip(playedIdx, dir, players.size());
                } else {
                    Direction newDir = dir.toggled();
                    state.setDirection(newDir);
                    pendingNextIndex = GameRules.nextPlayerIndex(playedIdx, newDir, players.size());
                }
                break;
            }
            case DRAW_TWO: {
                int nextIdx = GameRules.nextPlayerIndex(playedIdx, dir, players.size());
                players.get(nextIdx).addCards(deck.drawNCards(2));
                pendingNextIndex = GameRules.applySkip(playedIdx, dir, players.size());
                break;
            }
            case WILD_DRAW_FOUR: {
                int nextIdx = GameRules.nextPlayerIndex(playedIdx, dir, players.size());
                players.get(nextIdx).addCards(deck.drawNCards(4));
                pendingNextIndex = GameRules.applySkip(playedIdx, dir, players.size());
                break;
            }
            default:
                pendingNextIndex = GameRules.nextPlayerIndex(playedIdx, dir, players.size());
                break;
        }
    }

    private void applyPendingAdvance() {
        if (pendingNextIndex >= 0) {
            state.setCurrentPlayerIndex(pendingNextIndex);
        }
        pendingNextIndex = -1;
    }

    private void clearUnoState() {
        state.setUnoPendingIndex(-1);
        state.setUnoDeclared(false);
        state.setCatchOpen(false);
    }

    /** Builds the result message for the current status. */
    private PlayResult result() {
        switch (status) {
            case ROUND_OVER:
                return PlayResult.win(state.getWinner());
            case AWAITING_COLOUR:
                return PlayResult.awaitingColour(pendingWild, state.getCurrentPlayer());
            case AWAITING_UNO:
                return new PlayResult("You have one card. Declare UNO!", Status.AWAITING_UNO, false);
            case AWAITING_DRAW_DECISION:
                return new PlayResult("You drew a playable card. Play it or keep it?",
                        Status.AWAITING_DRAW_DECISION, false);
            default:
                return new PlayResult(state.getCurrentPlayer().getName() + "'s turn.",
                        Status.IN_PROGRESS, false);
        }
    }

    // ------------------------------------------------------------------
    // Colour choice for a wild
    // ------------------------------------------------------------------

    /** Supplies the colour for the pending wild and resolves its effect. */
    public PlayResult chooseColour(CardColor chosen) {
        if (status != Status.AWAITING_COLOUR) {
            return PlayResult.error("There is no pending colour choice.");
        }
        if (chosen == null) {
            return PlayResult.error("Please choose a colour.");
        }
        Player current = state.getCurrentPlayer();
        Card wild = pendingWild;
        if (wild == null) {
            return PlayResult.error("No wild is pending.");
        }
        wild.setCardColour(chosen);
        state.setActiveColour(chosen);
        pendingWild = null;
        resolvePlay(current, wild);
        return result();
    }

    // ------------------------------------------------------------------
    // Drawing (PRD 6.6)
    // ------------------------------------------------------------------

    /**
     * Draws one card when the current player has no playable card. If the drawn
     * card is playable they may play it (turn then ends) or keep it (turn ends).
     */
    public PlayResult drawCard() {
        if (state.isRoundOver()) {
            return PlayResult.error("The round is already over.");
        }
        if (status != Status.IN_PROGRESS) {
            return PlayResult.error("Resolve the current prompt first.");
        }
        closeCatchWindowOnFirstAction();

        Player current = state.getCurrentPlayer();

        // Must-play rule (PRD 6.6): if the player has any playable card, they
        // must play one; drawing is not a substitute.
        if (GameRules.hasPlayableCard(current, state.getActiveColour(), deck.topDiscard())) {
            return PlayResult.error("You have a playable card; you must play it.");
        }

        Card drawn = deck.drawOne();
        current.addCard(drawn);

        // If the drawn card is playable, the player may play it now or keep it.
        if (GameRules.isPlayable(drawn, state.getActiveColour(), deck.topDiscard())) {
            status = Status.AWAITING_DRAW_DECISION;
            return PlayResult.awaitingDrawDecision(current, drawn);
        }

        // Not playable: it stays in hand and the turn passes.
        clearUnoState();
        applyPendingAdvanceForCurrent();
        status = Status.IN_PROGRESS;
        return PlayResult.fromStatus(status, state.getCurrentPlayer());
    }

    /**
     * Plays the card drawn on the previous draw (a playable card). Resolves it
     * as a normal play; the drawn player's turn then ends (it advances).
     */
    public PlayResult playDrawnCard(int handIndex) {
        if (status != Status.AWAITING_DRAW_DECISION) {
            return PlayResult.error("There is no pending drawn-card decision.");
        }
        closeCatchWindowOnFirstAction();
        Player current = state.getCurrentPlayer();
        if (handIndex < 0 || handIndex >= current.handSize()) {
            return PlayResult.error("That card is not in your hand.");
        }
        Card card = current.getHand().get(handIndex);
        if (!GameRules.isPlayable(card, state.getActiveColour(), deck.topDiscard())) {
            return PlayResult.error("That card is not playable.");
        }
        // playCardInternal requires IN_PROGRESS status; temporarily allow it.
        Status previous = status;
        status = Status.IN_PROGRESS;
        PlayResult r = playCardInternal(current, card, handIndex);
        if (r.isError()) {
            status = previous;
        }
        return r;
    }

    /** Keeps the drawn playable card; it stays in hand and the turn ends. */
    public PlayResult keepDrawnCard() {
        if (status != Status.AWAITING_DRAW_DECISION) {
            return PlayResult.error("There is no pending drawn-card decision.");
        }
        closeCatchWindowOnFirstAction();
        clearUnoState();
        applyPendingAdvanceForCurrent();
        status = Status.IN_PROGRESS;
        return PlayResult.fromStatus(status, state.getCurrentPlayer());
    }

    /**
     * Advances the turn from the current player using a no-op effect (used when
     * a drawn card is kept or was not playable). The current player does not
     * play a card, so the next player is one step away.
     */
    private void applyPendingAdvanceForCurrent() {
        int currentIdx = state.getCurrentPlayerIndex();
        pendingNextIndex = GameRules.nextPlayerIndex(currentIdx, state.getDirection(), players.size());
        applyPendingAdvance();
    }

    // ------------------------------------------------------------------
    // UNO declaration and catch (PRD 6.7)
    // ------------------------------------------------------------------

    /** The current player declares UNO (only when it is applicable). */
    public PlayResult declareUno() {
        if (state.isRoundOver()) {
            return PlayResult.error("The round is already over.");
        }
        if (status != Status.AWAITING_UNO) {
            return PlayResult.error("There is no UNO declaration pending.");
        }
        Player current = state.getCurrentPlayer();
        if (current.handSize() != 1) {
            return PlayResult.error("You can only declare UNO with exactly one card.");
        }
        if (players.indexOf(current) != state.getUnoPendingIndex() || state.isUnoDeclared()) {
            return PlayResult.error("UNO is not applicable right now.");
        }
        state.setUnoDeclared(true);
        state.setCatchOpen(false);
        applyPendingAdvance();
        // Obligation fulfilled; clear pending for the next round of play.
        state.setUnoPendingIndex(-1);
        state.setUnoDeclared(false);
        status = Status.IN_PROGRESS;
        return PlayResult.fromStatus(status, state.getCurrentPlayer());
    }

    /**
     * Called when the UNO time window expires without a declaration.
     * The one-card player draws 2 cards as a penalty, then the turn passes
     * to the next player.
     */
    public PlayResult unoTimeout() {
        if (state.isRoundOver()) {
            return PlayResult.error("The round is already over.");
        }
        if (status != Status.AWAITING_UNO) {
            return PlayResult.error("There is no UNO declaration pending.");
        }
        Player current = state.getCurrentPlayer();
        if (players.indexOf(current) != state.getUnoPendingIndex()) {
            return PlayResult.error("UNO is not applicable right now.");
        }
        current.addCards(deck.drawNCards(2));
        state.setUnoPendingIndex(-1);
        state.setUnoDeclared(false);
        state.setCatchOpen(false);
        applyPendingAdvance();
        status = Status.IN_PROGRESS;
        return new PlayResult(current.getName() + " did not declare UNO and draws 2 cards. "
                + state.getCurrentPlayer().getName() + "'s turn.", Status.IN_PROGRESS, false);
    }

    /** The current player continues without declaring, opening the Catch window. */
    public PlayResult continueWithoutUno() {
        if (state.isRoundOver()) {
            return PlayResult.error("The round is already over.");
        }
        if (status != Status.AWAITING_UNO) {
            return PlayResult.error("There is no UNO declaration pending.");
        }
        Player current = state.getCurrentPlayer();
        if (players.indexOf(current) != state.getUnoPendingIndex()) {
            return PlayResult.error("UNO is not applicable right now.");
        }
        // Do not declare; advance so the next player may catch.
        applyPendingAdvance();
        state.setUnoDeclared(false);
        state.setCatchOpen(true); // next player may catch the pending player
        status = Status.IN_PROGRESS;
        return PlayResult.fromStatus(status, state.getCurrentPlayer());
    }

    /** The current player catches UNO for the pending player; they draw 2. */
    public PlayResult catchUno() {
        if (state.isRoundOver()) {
            return PlayResult.error("The round is already over.");
        }
        if (!state.isCatchOpen()) {
            return PlayResult.error("There is no Catch UNO window open.");
        }
        Player catcher = state.getCurrentPlayer();
        int pendingIdx = state.getUnoPendingIndex();
        if (pendingIdx < 0 || pendingIdx >= players.size()) {
            return PlayResult.error("There is no UNO obligation to catch.");
        }
        Player caught = players.get(pendingIdx);
        if (catcher == caught) {
            return PlayResult.error("You cannot catch UNO for yourself.");
        }
        if (caught.handSize() != 1) {
            return PlayResult.error("The caught player no longer has one card.");
        }
        if (state.isUnoDeclared()) {
            return PlayResult.error("That player already declared UNO.");
        }
        for (int i = 0; i < 2; i++) {
            caught.addCard(deck.drawOne());
        }
        state.setCatchOpen(false);
        state.setUnoPendingIndex(-1);
        state.setUnoDeclared(false);
        // Catcher keeps the turn and plays it normally afterward.
        status = Status.IN_PROGRESS;
        return PlayResult.catchUno(caught, catcher);
    }

    /** Closes the catch window when the catcher takes any first action (no penalty). */
    private void closeCatchWindowOnFirstAction() {
        if (!state.isCatchOpen()) {
            return;
        }
        int pendingIdx = state.getUnoPendingIndex();
        if (pendingIdx < 0 || pendingIdx >= players.size()) {
            state.setCatchOpen(false);
            return;
        }
        if (state.getCurrentPlayer() != players.get(pendingIdx)) {
            // The catcher acted instead of catching: window closes, no penalty.
            state.setCatchOpen(false);
            state.setUnoPendingIndex(-1);
            state.setUnoDeclared(false);
        }
    }

    private void endRound(Player winner) {
        state.setRoundOver(true);
        state.setWinner(winner);
        state.setCatchOpen(false);
        state.setUnoPendingIndex(-1);
        state.setUnoDeclared(false);
        status = Status.ROUND_OVER;
        pendingWild = null;
        pendingNextIndex = -1;
    }

    // ------------------------------------------------------------------
    // UI queries
    // ------------------------------------------------------------------

    public boolean canDraw() {
        if (state.isRoundOver() || status != Status.IN_PROGRESS) {
            return false;
        }
        Player current = state.getCurrentPlayer();
        // Must-play: drawing is only allowed when no playable card exists.
        return !GameRules.hasPlayableCard(current, state.getActiveColour(), deck.topDiscard());
    }

    public boolean canPlay(int handIndex) {
        if (state.isRoundOver() || status != Status.IN_PROGRESS) {
            return false;
        }
        Player current = state.getCurrentPlayer();
        if (handIndex < 0 || handIndex >= current.handSize()) {
            return false;
        }
        Card card = current.getHand().get(handIndex);
        return GameRules.isPlayable(card, state.getActiveColour(), deck.topDiscard());
    }

    public boolean canDeclareUno() {
        return !state.isRoundOver()
                && status == Status.AWAITING_UNO
                && state.getCurrentPlayer().handSize() == 1
                && players.indexOf(state.getCurrentPlayer()) == state.getUnoPendingIndex()
                && !state.isUnoDeclared();
    }

    public boolean canContinueWithoutUno() {
        return canDeclareUno();
    }

    public boolean canCatchUno() {
        return !state.isRoundOver()
                && status == Status.IN_PROGRESS
                && state.isCatchOpen()
                && state.getUnoPendingIndex() >= 0
                && state.getUnoPendingIndex() < players.size()
                && state.getUnoPendingIndex() != players.indexOf(state.getCurrentPlayer());
    }

    public int totalCards() {
        int total = deck.drawPileSize() + deck.discardPileSize();
        for (Player p : players) {
            total += p.handSize();
        }
        return total;
    }

    public boolean verifyInvariant() {
        return deck.verifyInvariant(players);
    }

    // ------------------------------------------------------------------
    // Result value type
    // ------------------------------------------------------------------

    public static final class PlayResult {
        public final String message;
        public final Status status;
        public final boolean error;

        private PlayResult(String message, Status status, boolean error) {
            this.message = message;
            this.status = status;
            this.error = error;
        }

        static PlayResult error(String msg) {
            return new PlayResult(msg, Status.IN_PROGRESS, true);
        }

        static PlayResult awaitingColour(Card wild, Player current) {
            return new PlayResult("You played a Wild. Choose the active colour.",
                    Status.AWAITING_COLOUR, false);
        }

        static PlayResult awaitingDrawDecision(Player current, Card drawn) {
            return new PlayResult("You drew a playable card: " + drawn
                    + ". You may play it now or keep it.",
                    Status.AWAITING_DRAW_DECISION, false);
        }

        static PlayResult catchUno(Player caught, Player catcher) {
            return new PlayResult("Catch UNO! " + caught.getName()
                    + " draws two cards. " + catcher.getName() + "'s turn continues.",
                    Status.IN_PROGRESS, false);
        }

        static PlayResult win(Player winner) {
            return new PlayResult(winner.getName() + " wins the round!", Status.ROUND_OVER, false);
        }

        static PlayResult fromStatus(Status status, Player current) {
            switch (status) {
                case ROUND_OVER:
                    return new PlayResult(current.getName() + " wins the round!", Status.ROUND_OVER, false);
                case AWAITING_COLOUR:
                    return new PlayResult("Choose the active colour for the wild card.",
                            Status.AWAITING_COLOUR, false);
                case AWAITING_UNO:
                    return new PlayResult("You have one card. Declare UNO!", Status.AWAITING_UNO, false);
                case AWAITING_DRAW_DECISION:
                    return new PlayResult("You drew a playable card. Play it or keep it?",
                            Status.AWAITING_DRAW_DECISION, false);
                default:
                    return new PlayResult(current.getName() + "'s turn.", Status.IN_PROGRESS, false);
            }
        }

        public boolean isError() {
            return error;
        }

        public boolean isAwaitingColour() {
            return status == Status.AWAITING_COLOUR;
        }

        public boolean isAwaitingDrawDecision() {
            return status == Status.AWAITING_DRAW_DECISION;
        }

        public boolean isAwaitingUno() {
            return status == Status.AWAITING_UNO;
        }
    }
}
