public enum Direction {
    CLOCKWISE,
    COUNTER_CLOCKWISE;

    public boolean isClockwise() {
        return this == CLOCKWISE;
    }

    public Direction toggled() {
        return isClockwise() ? COUNTER_CLOCKWISE : CLOCKWISE;
    }
}
