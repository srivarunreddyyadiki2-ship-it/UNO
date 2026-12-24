import javax.swing.*;
import java.awt.*;

/**
 * Renders a single Card as a coloured rectangle showing the colour name plus
 * the number/action symbol (TRD 5.4: never colour alone). Also supports the
 * standard UNO-style "card back" for hidden hands.
 *
 * All styling is driven by UIStyle for high-configuration theming.
 */
public final class CardPanel extends JPanel {

    public static final int WIDTH = UIStyle.CARD_WIDTH;
    public static final int HEIGHT = UIStyle.CARD_HEIGHT;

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
        setCursor(UIStyle.HAND_CURSOR);
        setOpaque(false);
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
                g2.setColor(UIStyle.CARD_BACK);
                g2.fillRoundRect(0, 0, getWidth(), getHeight(), UIStyle.CARD_ARC, UIStyle.CARD_ARC);
                g2.setColor(UIStyle.CARD_BACK_BORDER);
                g2.setStroke(new BasicStroke(3));
                g2.drawRoundRect(6, 6, getWidth() - 12, getHeight() - 12, 10, 10);
                g2.setFont(UIStyle.CARD_LABEL_FONT);
                String label = "UNO";
                FontMetrics fm = g2.getFontMetrics();
                int x = (getWidth() - fm.stringWidth(label)) / 2;
                int y = (getHeight() - fm.getHeight()) / 2 + fm.getAscent();
                g2.drawString(label, x, y);
                return;
            }

            if (card == null) {
                g2.setColor(UIStyle.BG_CARD);
                g2.fillRoundRect(0, 0, getWidth(), getHeight(), UIStyle.CARD_ARC, UIStyle.CARD_ARC);
                return;
            }

            // Card face.
            Color bg;
            // Get card color, may be null for Wild / Wild Draw Four
            CardColor color = card.getColor();
            if (card.isWild() && color == null) {
                // Wild card before choice: grey background
                bg = UIStyle.BG_CARD;
            } else {
                switch (color) {
                    case RED: bg = UIStyle.CARD_RED; break;
                    case YELLOW: bg = UIStyle.CARD_YELLOW; break;
                    case GREEN: bg = UIStyle.CARD_GREEN; break;
                    case BLUE: bg = UIStyle.CARD_BLUE; break;
                    default: bg = UIStyle.BG_CARD;
                }
            }
            if (dimmed) {
                bg = bg.darker().darker();
            }

            g2.setColor(bg);
            g2.fillRoundRect(0, 0, getWidth(), getHeight(), UIStyle.CARD_ARC, UIStyle.CARD_ARC);

            // Border: highlight when selected, thin otherwise.
            // Add hover highlight effect
            if (selected) {
                g2.setColor(UIStyle.SELECTED_YELLOW);
                g2.setStroke(new BasicStroke(UIStyle.CARD_SELECTED_BORDER_THICKNESS));
            } else if (hovered) {
                g2.setColor(UIStyle.HOVER_GOLD);
                g2.setStroke(new BasicStroke(UIStyle.CARD_HOVER_BORDER_THICKNESS));
            } else if (playable) {
                g2.setColor(UIStyle.PLAYABLE_BORDER);
                g2.setStroke(new BasicStroke(UIStyle.CARD_BORDER_THICKNESS));
            } else {
                g2.setColor(UIStyle.NONPLAYABLE_BORDER);
                g2.setStroke(new BasicStroke(UIStyle.CARD_BORDER_THICKNESS));
            }
            g2.drawRoundRect(1, 1, getWidth() - 2, getHeight() - 2, UIStyle.CARD_ARC + 1, UIStyle.CARD_ARC + 1);

            // Text: colour name + symbol. Dark text on light backgrounds.
            // Determine if we should use dark text (for light backgrounds)
            boolean lightBg = bg.getRed() > 150 || bg.getGreen() > 150 || bg.getBlue() > 150;
            Color textColor = lightBg ? UIStyle.TEXT_DARK : Color.WHITE;

            Font face = new Font("SansSerif", Font.BOLD, 18);
            g2.setFont(face);
            g2.setColor(textColor);

            FontMetrics fm;
            if (card.isWild()) {
                // Wild cards show all four colours instead of a symbol.
                int d = 14;
                int gap = 4;
                int startX = (getWidth() - (2 * d + gap)) / 2;
                int startY = 22;
                Color[] wildCols = { UIStyle.CARD_RED, UIStyle.CARD_YELLOW, UIStyle.CARD_GREEN, UIStyle.CARD_BLUE };
                for (int i = 0; i < 4; i++) {
                    int col = i % 2;
                    int row = i / 2;
                    g2.setColor(wildCols[i]);
                    g2.fillOval(startX + col * (d + gap), startY + row * (d + gap), d, d);
                }
                if (card.getType() == CardType.WILD_DRAW_FOUR) {
                    g2.setColor(textColor);
                    g2.setFont(face);
                    String plus = "+4";
                    fm = g2.getFontMetrics();
                    g2.drawString(plus, (getWidth() - fm.stringWidth(plus)) / 2, 82);
                }
            } else {
                String symbol = card.getSymbol();
                fm = g2.getFontMetrics();
                int sx = (getWidth() - fm.stringWidth(symbol)) / 2;
                int sy = 46;
                g2.drawString(symbol, sx, sy);
            }

            // Colour label (never colour alone).
            // If color is null (Wild), display "Wild"
            String colorLabel = (color == null ? "Wild" : color.getDisplayName());
            g2.setFont(UIStyle.CARD_LABEL_FONT);
            fm = g2.getFontMetrics();
            int cx = (getWidth() - fm.stringWidth(colorLabel)) / 2;
            g2.drawString(colorLabel, cx, getHeight() - UIStyle.MARGIN_SMALL);

            // Non-playable hint in the hand.
            // Only show hint if card has a color (not a Wild before choice)
            if (!playable && !dimmed && color != null) {
                g2.setFont(UIStyle.CARD_HINT_FONT);
                g2.setColor(Color.WHITE);
                String hint = "not playable";
                fm = g2.getFontMetrics();
                g2.drawString(hint, (getWidth() - fm.stringWidth(hint)) / 2, getHeight() - UIStyle.MARGIN_LARGE);
            }
        } finally {
            g2.dispose();
        }
    }
}