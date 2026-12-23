import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;

/**
 * Manages the draw pile and the discard pile for one round.
 *
 * Pure logic: no Swing imports. Cards are moved between collections by
 * reference; the invariant "all hands + draw pile + discard pile == 108"
 * is maintained here and checked by {@link #verifyInvariant}.
 */
public final class Deck {

    public static final int DECK_SIZE = 108;
    public static final int CARDS_PER_PLAYER = 7;

    private final List<Card> drawPile = new ArrayList<>();
    private final List<Card> discardPile = new ArrayList<>(); // last element is the top

    public Deck() {
        // empty piles; use startRound(...) to fill the draw pile
    }

    /**
     * Builds the exact 108-card deck defined in PRD 6.1 / TRD 4.1:
     * per colour: one 0, two each of 1-9, two Skip, two Reverse, two Draw Two
     * (25 cards); plus 4 Wild and 4 Wild Draw Four.
     */
    public static List<Card> createStandardDeck() {
        List<Card> deck = new ArrayList<>(DECK_SIZE);
        for (CardColor color : CardColor.values()) {
            // Number 0: 1 copy
            deck.add(new Card(color, CardType.NUMBER, 0));
            // Numbers 1-9: 2 copies each (18 cards)
            for (int i = 1; i <= 9; i++) {
                deck.add(new Card(color, CardType.NUMBER, i));
                deck.add(new Card(color, CardType.NUMBER, i));
            }
            // Action cards: 2 copies each (6 cards)
            for (CardType action : new CardType[]{CardType.SKIP, CardType.REVERSE, CardType.DRAW_TWO}) {
                deck.add(new Card(color, action, 0));
                deck.add(new Card(color, action, 0));
            }
        }
        // Wilds: 4 + 4
        for (int i = 0; i < 4; i++) {
            deck.add(new Card(null, CardType.WILD, 0));
            deck.add(new Card(null, CardType.WILD_DRAW_FOUR, 0));
        }
        return deck;
    }

    /** Prepares a fresh round: new shuffled deck, 7 cards per player, start card revealed. */
    public void startRound(List<Player> players, Random random) {
        drawPile.clear();
        discardPile.clear();
        drawPile.addAll(createStandardDeck());
        Collections.shuffle(drawPile, random);
        deal(players);
        // Reveal the start card: reveal until a Number appears (PRD 6.2).
        revealStartCard();
    }

    private void deal(List<Player> players) {
        for (Player p : players) {
            p.clearHand();
        }
        for (int i = 0; i < CARDS_PER_PLAYER; i++) {
            for (Player p : players) {
                if (drawPile.isEmpty()) {
                    throw new IllegalStateException("Draw pile exhausted while dealing");
                }
                p.addCard(drawPile.remove(0));
            }
        }
    }

    /**
     * Moves cards from the top of the draw pile to the discard until a Number
     * card is found. Non-number cards are rotated to the bottom of the draw
     * pile (PRD 6.2: "return it to the draw pile and reveal the next card").
     * With a standard deck this always terminates (at least 48 number cards
     * remain in the draw pile after dealing).
     */
    private void revealStartCard() {
        int guard = 0;
        while (drawPile.isEmpty() || drawPile.get(0).getType() != CardType.NUMBER) {
            if (drawPile.isEmpty()) {
                // Documented as unreachable with a standard 108-card deck; the
                // PRD fallback (reshuffle and retry) needs cards, so surface it.
                throw new IllegalStateException("Could not find a Number start card");
            }
            // Rotate the top card to the bottom of the draw pile.
            drawPile.add(drawPile.remove(0));
            if (++guard > DECK_SIZE * 2) {
                throw new IllegalStateException("Start card search did not terminate");
            }
        }
        // The top card is the start card; move it face up to the discard pile.
        discardPile.add(drawPile.remove(0));
    }

    /** Draws one card, reshuffling the discard (keeping its top) if the draw pile is empty. */
    public Card drawOne() {
        if (drawPile.isEmpty()) {
            reshuffleDiscardKeepingTop();
        }
        if (drawPile.isEmpty()) {
            // Only reachable if the discard was just emptied by the documented
            // exception above; shuffle the whole discard as a last resort.
            reshuffleDiscardEntirely();
        }
        return drawPile.remove(0);
    }

    /** Draws n cards one at a time, reshuffling whenever the draw pile empties. */
    public List<Card> drawNCards(int n) {
        List<Card> drawn = new ArrayList<>(n);
        for (int i = 0; i < n; i++) {
            drawn.add(drawOne());
        }
        return drawn;
    }

    /** Moves a card from a player's hand to the top of the discard pile (by reference). */
    public void playToDiscard(Player player, Card card) {
        if (!player.removeCard(card)) {
            throw new IllegalStateException("Card not in player's hand: " + card);
        }
        discardPile.add(card);
    }

    /**
     * Reshuffles the discard pile into the draw pile, KEEPING the top discard
     * card on the discard pile. If the discard has only its top card, the
     * documented unreachable exception applies: the whole discard (including
     * the top) becomes the draw pile so the game never gets stuck.
     */
    public void reshuffleDiscardKeepingTop() {
        if (discardPile.size() <= 1) {
            reshuffleDiscardEntirely();
            return;
        }
        Card top = discardPile.remove(discardPile.size() - 1);
        Collections.shuffle(discardPile);
        drawPile.addAll(discardPile);
        discardPile.clear();
        discardPile.add(top); // restore the top card
    }

    private void reshuffleDiscardEntirely() {
        if (discardPile.isEmpty()) {
            return;
        }
        Collections.shuffle(discardPile);
        drawPile.addAll(discardPile);
        discardPile.clear();
    }

    public Card topDiscard() {
        return discardPile.isEmpty() ? null : discardPile.get(discardPile.size() - 1);
    }

    public int drawPileSize() {
        return drawPile.size();
    }

    public int discardPileSize() {
        return discardPile.size();
    }

    public List<Card> getDrawPile() {
        return Collections.unmodifiableList(drawPile);
    }

    public List<Card> getDiscardPile() {
        return Collections.unmodifiableList(discardPile);
    }

    /**
     * Invariant check: hands + draw + discard == 108, and no Card *object
     * (by identity) appears in more than one place. Value-equality duplicates
     * are legitimate in this deck (two copies of each 1-9 and each action),
     * so identity is used, not equals/hashCode.
     */
    public boolean verifyInvariant(List<Player> players) {
        int total = drawPile.size() + discardPile.size();
        List<Card> all = new ArrayList<>(drawPile);
        all.addAll(discardPile);
        for (Player p : players) {
            total += p.handSize();
            all.addAll(p.getHand());
        }
        if (total != DECK_SIZE) {
            return false;
        }
        // No card object may exist in two places at once (reference identity).
        // NOTE: use an identity set, because value-equal cards are legitimate
        // (two copies of each 1-9 and each action); equals/hashCode would
        // wrongly collapse them.
        java.util.Set<Card> seen = java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<>());
        for (Card c : all) {
            if (!seen.add(c)) {
                return false;
            }
        }
        return true;
    }
}
