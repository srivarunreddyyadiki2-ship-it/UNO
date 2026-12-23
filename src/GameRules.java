import java.util.List;

/**
 * Pure rule checking and turn-step helpers (TRD 4.5-4.8).
 *
 * No Swing, no UI state: unit-testable headlessly. The UI delegates all
 * validation here and never re-implements the rules.
 */
public final class GameRules {

    private GameRules() {
        // static utility
    }

    /**
     * A card is playable if (PRD 6.4):
     *  1. it is a Wild / Wild Draw Four (always playable), or
     *  2. its colour matches the active colour, or
     *  3. it is a Number and the top discard is a Number with the same value, or
     *  4. it is an action card and the top discard is the same action type.
     * Matching is never cross-type (a Number does not match an action symbol).
     */
    public static boolean isPlayable(Card card, CardColor activeColour, Card topDiscard) {
        if (card == null) {
            return false;
        }
        if (card.isWild()) {
            return true;
        }
        if (topDiscard == null) {
            // No start card yet; only wilds would be playable (should not occur).
            return false;
        }
        if (card.getColor() != null && card.getColor() == activeColour) {
            return true;
        }
        if (card.isNumber() && topDiscard.isNumber()) {
            return card.getValue() == topDiscard.getValue();
        }
        if (card.getType() == topDiscard.getType()) {
            return true;
        }
        return false;
    }

    public static boolean hasPlayableCard(Player player, CardColor activeColour, Card topDiscard) {
        if (player == null) {
            return false;
        }
        for (Card c : player.getHand()) {
            if (isPlayable(c, activeColour, topDiscard)) {
                return true;
            }
        }
        return false;
    }

    /** Advances one step in the given direction, wrapping around. */
    public static int nextPlayerIndex(int current, Direction direction, int listSize) {
        if (listSize <= 0) {
            throw new IllegalArgumentException("listSize must be positive");
        }
        int step = direction == Direction.CLOCKWISE ? 1 : -1;
        int result = current + step;
        if (result < 0) {
            result = listSize - 1;
        }
        if (result >= listSize) {
            result = 0;
        }
        return result;
    }

    /**
     * The player who plays after a Skip: one step past the next player.
     * Direction is unchanged.
     */
    public static int applySkip(int currentIndex, Direction direction, int playerCount) {
        return nextPlayerIndex(nextPlayerIndex(currentIndex, direction, playerCount), direction, playerCount);
    }

    /**
     * The result of playing a Reverse, including the direction that applies
     * from the next turn on.
     *
     * PRD 6.3: with 3+ players the direction toggles and the turn advances one
     * step in the NEW direction; with exactly 2 players Reverse acts like Skip
     * (next player loses their turn) and the direction is unchanged.
     */
    public static TurnStep applyReverse(int currentIndex, Direction direction, int playerCount) {
        if (playerCount == 2) {
            int next = applySkip(currentIndex, direction, playerCount);
            return new TurnStep(next, direction);
        }
        Direction newDirection = direction.toggled();
        int next = nextPlayerIndex(currentIndex, newDirection, playerCount);
        return new TurnStep(next, newDirection);
    }

    /**
     * The player who plays after a Draw Two / Wild Draw Four: the next player
     * is penalized (draws and loses their turn), so the turn advances two
     * steps from the current player. Direction is unchanged by these cards.
     */
    public static int applyDrawTwoSkip(int currentIndex, Direction direction, int playerCount) {
        return applySkip(currentIndex, direction, playerCount);
    }

    /**
     * The index of the player who plays after a Wild (no penalty): one step
     * ahead in the current direction.
     */
    public static int applyWild(int currentIndex, Direction direction, int playerCount) {
        return nextPlayerIndex(currentIndex, direction, playerCount);
    }

    /** Immutable result of a direction-dependent effect. */
    public static final class TurnStep {
        public final int nextIndex;
        public final Direction newDirection;

        public TurnStep(int nextIndex, Direction newDirection) {
            this.nextIndex = nextIndex;
            this.newDirection = newDirection;
        }
    }
}
