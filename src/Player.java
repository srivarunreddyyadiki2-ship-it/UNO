import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * A player in the round. Holds the player's name and the cards in their hand.
 *
 * Cards are moved between collections by reference (TRD 3.5) - no copies.
 * The invariant "hands + draw pile + discard pile == 108" is maintained by
 * whoever moves the cards (the Deck / Game), not by this class.
 */
public final class Player {

    private final String name;
    private final List<Card> hand = new ArrayList<>();

    public Player(String name) {
        this.name = name;
    }

    public String getName() {
        return name;
    }

    public List<Card> getHand() {
        return Collections.unmodifiableList(hand);
    }

    public int handSize() {
        return hand.size();
    }

    public boolean isEmpty() {
        return hand.isEmpty();
    }

    public void addCard(Card card) {
        hand.add(card);
    }

    public Card removeCardAt(int index) {
        return hand.remove(index);
    }

    public boolean removeCard(Card card) {
        return hand.remove(card);
    }

    public void addCards(List<Card> cards) {
        hand.addAll(cards);
    }

    public void clearHand() {
        hand.clear();
    }

    public boolean hasCard(Card card) {
        return hand.contains(card);
    }
}
