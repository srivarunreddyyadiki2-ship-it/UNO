import javax.swing.*;
import java.awt.*;

/**
 * Renders a single Card as a coloured rectangle showing the colour name plus
 * the number/action symbol (TRD 5.4: never colour alone). Also supports the
 * standard UNO-style "card back" for hidden hands.
 */
public final class CardPanel extends JPanel {

    public static final int WIDTH = 96;
    public static final int HEIGHT = 140;

    private Card card;          // may be null for a card back
    private final boolean cardBack;
    private final boolean playable;   // used to highlight playable cards in the hand
    private final boolean selected;
    private final boolean dimmed;
    private transient boolean hovered;

    public CardPanel(Card card, boolean cardBack, boolean playable, boolean selected, boolean dimmed) {
        this.card = card;
        this.cardBack = cardBack;
        this.playable = playable;
        this.selected = selected;
        this.dimmed = dimmed;
        this.hovered = false;
        setPreferredSize(new Dimension(WIDTH, HEIGHT));
        setMinimumSize(new Dimension(WIDTH, HEIGHT));
        setMaximumSize(new Dimension(WIDTH, HEIGHT));
        setCursor(new java.awt.Cursor(java.awt.Cursor.HAND_CURSOR));
    }

    public void setHovered(boolean hovered) {
        this.hovered = hovered;
        repaint();
    }

    /** Updates the card and repaints. Useful for refreshing the top discard card. */
    public void setCard(Card newCard) {
        this.card = newCard;
        repaint();
    }

    @Override
    protected void paintComponent(Graphics g) {
        Graphics2D g2 = (Graphics2D) g.create();
        try {
            g2.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);

            if (cardBack) {
                // Card back: original pattern, not a copyrighted design.
                g2.setColor(new Color(30, 60, 140));
                g2.fillRoundRect(0, 0, getWidth(), getHeight(), 14, 14);
                g2.setColor(new Color(220, 220, 240));
                g2.setStroke(new BasicStroke(3));
                g2.drawRoundRect(6, 6, getWidth() - 12, getHeight() - 12, 10, 10);
                g2.setFont(new Font("SansSerif", Font.BOLD, 12));
                String label = "UNO";
                FontMetrics fm = g2.getFontMetrics();
                int x = (getWidth() - fm.stringWidth(label)) / 2;
                int y = (getHeight() - fm.getHeight()) / 2 + fm.getAscent();
                g2.drawString(label, x, y);
                return;
            }

            if (card == null) {
                g2.setColor(new Color(240, 240, 240));
                g2.fillRoundRect(0, 0, getWidth(), getHeight(), 14, 14);
                return;
            }

            // Card face.
            Color bg;
            // Get card color, may be null for Wild / Wild Draw Four
            CardColor color = card.getColor();
            if (card.isWild() && color == null) {
                // Wild card before choice: grey background
                bg = new Color(240, 240, 240);
            } else {
                switch (color) {
                    case RED: bg = new Color(214, 60, 60); break;
                    case YELLOW: bg = new Color(240, 200, 60); break;
                    case GREEN: bg = new Color(60, 170, 90); break;
                    case BLUE: bg = new Color(60, 110, 220); break;
                    default: bg = new Color(240, 240, 240);
                }
            }
            if (dimmed) {
                bg = bg.darker().darker();
            }

            g2.setColor(bg);
            g2.fillRoundRect(0, 0, getWidth(), getHeight(), 14, 14);

            // Border: highlight when selected, thin otherwise.
            // Add hover highlight effect
            if (selected) {
                g2.setColor(Color.YELLOW);
                g2.setStroke(new BasicStroke(4));
            } else if (hovered) {
                g2.setColor(new Color(255, 255, 0));  // Gold hover
                g2.setStroke(new BasicStroke(3));
            } else if (playable) {
                g2.setColor(new Color(255, 255, 255));
                g2.setStroke(new BasicStroke(2));
            } else {
                g2.setColor(new Color(40, 40, 40));
                g2.setStroke(new BasicStroke(2));
            }
            g2.drawRoundRect(1, 1, getWidth() - 2, getHeight() - 2, 13, 13);

            // Text: colour name + symbol. Dark text on light backgrounds.
            // Determine if we should use dark text (for light backgrounds)
            boolean lightBg = bg.getRed() > 150 || bg.getGreen() > 150 || bg.getBlue() > 150;
            Color textColor = lightBg ? new Color(20, 20, 20) : Color.WHITE;

            Font face = new Font("SansSerif", Font.BOLD, 18);
            g2.setFont(face);
            g2.setColor(textColor);

            String symbol = card.getSymbol();
            FontMetrics fm = g2.getFontMetrics();
            int sx = (getWidth() - fm.stringWidth(symbol)) / 2;
            int sy = 46;
            g2.drawString(symbol, sx, sy);

            // Colour label (never colour alone).
            // If color is null (Wild), display "Wild"
            String colorLabel = (color == null ? "Wild" : color.getDisplayName());
            g2.setFont(new Font("SansSerif", Font.PLAIN, 11));
            fm = g2.getFontMetrics();
            int cx = (getWidth() - fm.stringWidth(colorLabel)) / 2;
            g2.drawString(colorLabel, cx, getHeight() - 18);

            // Non-playable hint in the hand.
            // Only show hint if card has a color (not a Wild before choice)
            if (!playable && !dimmed && color != null) {
                g2.setFont(new Font("SansSerif", Font.ITALIC, 10));
                g2.setColor(new Color(255, 255, 255));
                String hint = "not playable";
                fm = g2.getFontMetrics();
                g2.drawString(hint, (getWidth() - fm.stringWidth(hint)) / 2, getHeight() - 34);
            }
        } finally {
            g2.dispose();
        }
    }
}