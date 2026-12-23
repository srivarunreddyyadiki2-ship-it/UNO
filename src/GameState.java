import java.util.List;

/**
 * Mutable state for one round (TRD 3.6). The {@link Game} class owns this and
 * is the only thing allowed to mutate it; the UI only reads it.
 *
 * UNO / catch tracking:
 *  - unoPendingIndex: the player sitting on exactly one card who has NOT
 *    declared UNO (-1 when there is no such obligation).
 *  - unoDeclared: whether that player has declared UNO.
 *  - catchOpen: the current player may Catch UNO for unoPendingIndex. The
 *    window is open only from the start of the next player's turn until that
 *    player's first action (PRD 6.7).
 */
public final class GameState {

    private final List<Player> players;
    private int currentPlayerIndex;
    private Direction direction;
    private CardColor activeColour;
    private int unoPendingIndex = -1;
    private boolean unoDeclared;
    private boolean catchOpen;
    private boolean roundOver;
    private Player winner;

    public GameState(List<Player> players, int currentPlayerIndex, Direction direction,
                     CardColor activeColour) {
        this.players = players;
        this.currentPlayerIndex = currentPlayerIndex;
        this.direction = direction;
        this.activeColour = activeColour;
    }

    public List<Player> getPlayers() {
        return players;
    }

    public int getCurrentPlayerIndex() {
        return currentPlayerIndex;
    }

    public Player getCurrentPlayer() {
        return players.get(currentPlayerIndex);
    }

    public Direction getDirection() {
        return direction;
    }

    public void setDirection(Direction direction) {
        this.direction = direction;
    }

    public CardColor getActiveColour() {
        return activeColour;
    }

    public void setActiveColour(CardColor activeColour) {
        this.activeColour = activeColour;
    }

    public void setCurrentPlayerIndex(int index) {
        this.currentPlayerIndex = index;
    }

    public boolean isRoundOver() {
        return roundOver;
    }

    public void setRoundOver(boolean roundOver) {
        this.roundOver = roundOver;
    }

    public Player getWinner() {
        return winner;
    }

    public void setWinner(Player winner) {
        this.winner = winner;
    }

    public int getUnoPendingIndex() {
        return unoPendingIndex;
    }

    public boolean isUnoDeclared() {
        return unoDeclared;
    }

    public boolean isCatchOpen() {
        return catchOpen;
    }

    public void setUnoPendingIndex(int index) {
        this.unoPendingIndex = index;
    }

    public void setUnoDeclared(boolean declared) {
        this.unoDeclared = declared;
    }

    public void setCatchOpen(boolean open) {
        this.catchOpen = open;
    }

    public int playerCount() {
        return players.size();
    }
}
