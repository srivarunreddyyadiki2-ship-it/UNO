import java.util.Objects;

/**
 * A single card in the deck.
 *
 * Invariants (TRD 3.3 / PRD 6.1):
 *  - colour is null only for a Wild / Wild Draw Four that has not been played yet.
 *  - value is only meaningful for NUMBER cards (0-9); it is ignored otherwise.
 *  - When a wild is played with a chosen colour, that colour is stored on the
 *    card (setCardColour) and becomes the active colour. A winning wild needs
 *    no choice and keeps its null colour (the round is over).
 */
public final class Card {

    private CardColor color;
    private final CardType type;
    private final int value;

    public Card(CardColor color, CardType type, int value) {
        this.color = color;
        this.type = Objects.requireNonNull(type, "type");
        this.value = value;
    }

    public CardColor getColor() {
        return color;
    }

    public CardType getType() {
        return type;
    }

    public int getValue() {
        return value;
    }

    public boolean isWild() {
        return type.isWild();
    }

    public boolean isNumber() {
        return type == CardType.NUMBER;
    }

    /**
     * Records the colour chosen by the player when a wild is played. May only be
     * called once, on a wild that has no colour yet. A winning wild is never
     * given a colour (no choice is required, PRD 6.8).
     */
    public void setCardColour(CardColor chosen) {
        if (!isWild()) {
            throw new IllegalStateException("Only wild cards can be assigned a colour: " + this);
        }
        if (color != null) {
            throw new IllegalStateException("Card already has a colour: " + this);
        }
        this.color = Objects.requireNonNull(chosen, "chosen colour");
    }

    public String getSymbol() {
        if (type == CardType.NUMBER) {
            return String.valueOf(value);
        }
        switch (type) {
            case SKIP:
                return "⊘";  // circled division slash - skip symbol
            case REVERSE:
                return "↻";  // anticlockwise circle arrow - reverse symbol
            case DRAW_TWO:
                return "DRAW 2";
            case WILD:
                if (color == null) {
                    return "Wild";  // wild card - choose colour
                }
                return color.getDisplayName().substring(0, 1);  // show colour initial
            case WILD_DRAW_FOUR:
                if (color == null) {
                    return "W+4";  // wild draw four
                }
                return color.getDisplayName().substring(0, 1);  // show colour initial
            default:
                return type.name();
        }
    }

    public String getDisplayName() {
        if (type == CardType.NUMBER) {
            return color == null ? "Number " + value : color + " " + value;
        }
        return (color == null ? "Wild" : color) + " " + type.getDisplayName();
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof Card)) {
            return false;
        }
        Card other = (Card) o;
        return value == other.value
                && type == other.type
                && color == other.color;
    }

    @Override
    public int hashCode() {
        return Objects.hash(color, type, value);
    }

    @Override
    public String toString() {
        return getDisplayName();
    }
}
