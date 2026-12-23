public enum CardType {
    NUMBER,
    SKIP,
    REVERSE,
    DRAW_TWO,
    WILD,
    WILD_DRAW_FOUR;

    public String getDisplayName() {
        switch (this) {
            case NUMBER:
                return "Number";
            case SKIP:
                return "Skip";
            case REVERSE:
                return "Reverse";
            case DRAW_TWO:
                return "Draw Two";
            case WILD:
                return "Wild";
            case WILD_DRAW_FOUR:
                return "Wild Draw Four";
            default:
                return name();
        }
    }

    public boolean isAction() {
        return this != NUMBER;
    }

    public boolean isWild() {
        return this == WILD || this == WILD_DRAW_FOUR;
    }
}
