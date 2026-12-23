import javax.swing.*;
import java.awt.*;

/**
 * Centralized styling configuration for the UNO game UI.
 * Provides a high-configuration theme system for all frontend components.
 * All colors, fonts, dimensions, and effects are defined here for easy customization.
 */
public final class UIStyle {

    private UIStyle() {
        // static utility class
    }

    // === Color Palette ===
    public static final Color BG_DARK = new Color(30, 30, 45);       // Dark navy background
    public static final Color BG_PANEL = new Color(40, 40, 60);      // Panel background
    public static final Color BG_CARD = new Color(240, 240, 240);    // Card background
    public static final Color TITLE_GOLD = new Color(255, 215, 0);   // Gold title text
    public static final Color TEXT_LIGHT = new Color(200, 200, 220); // Light text
    public static final Color TEXT_MUTED = new Color(200, 150, 150); // Muted/disclaimer text
    public static final Color TEXT_DARK = new Color(20, 20, 20);     // Dark text on light backgrounds
    public static final Color ACCENT_GREEN = new Color(0, 100, 0);   // Current player highlight
    public static final Color ERROR_RED = new Color(170, 0, 0);      // Error messages
    public static final Color HOVER_GOLD = new Color(255, 255, 0);   // Hover highlight
    public static final Color SELECTED_YELLOW = Color.YELLOW;        // Selected card border
    public static final Color PLAYABLE_BORDER = Color.WHITE;         // Playable card border
    public static final Color NONPLAYABLE_BORDER = new Color(40, 40, 40); // Non-playable card border

    // Card color swatches
    public static final Color CARD_RED = new Color(214, 60, 60);
    public static final Color CARD_YELLOW = new Color(240, 200, 60);
    public static final Color CARD_GREEN = new Color(60, 170, 90);
    public static final Color CARD_BLUE = new Color(60, 110, 220);
    public static final Color CARD_WILD_GREY = new Color(240, 240, 240);
    public static final Color CARD_BACK = new Color(30, 60, 140);
    public static final Color CARD_BACK_BORDER = new Color(220, 220, 240);

    // === Fonts ===
    public static final Font TITLE_FONT = new Font("SansSerif", Font.BOLD, 56);
    public static final Font SUBTITLE_FONT = new Font("SansSerif", Font.PLAIN, 18);
    public static final Font HEADING_FONT = new Font("SansSerif", Font.BOLD, 24);
    public static final Font BODY_FONT = new Font("SansSerif", Font.PLAIN, 14);
    public static final Font BODY_BOLD_FONT = new Font("SansSerif", Font.BOLD, 14);
    public static final Font BUTTON_FONT = new Font("SansSerif", Font.BOLD, 16);
    public static final Font BUTTON_LARGE_FONT = new Font("SansSerif", Font.BOLD, 18);
    public static final Font CARD_SYMBOL_FONT = new Font("SansSerif", Font.BOLD, 18);
    public static final Font CARD_LABEL_FONT = new Font("SansSerif", Font.PLAIN, 11);
    public static final Font CARD_HINT_FONT = new Font("SansSerif", Font.ITALIC, 10);
    public static final Font TURN_FONT = new Font("SansSerif", Font.BOLD, 22);
    public static final Font ACTIVE_COLOR_FONT = new Font("SansSerif", Font.BOLD, 16);
    public static final Font OPPONENT_FONT = new Font("SansSerif", Font.PLAIN, 15);
    public static final Font OPPONENT_BOLD_FONT = new Font("SansSerif", Font.BOLD, 15);
    public static final Font MESSAGE_FONT = new Font("SansSerif", Font.PLAIN, 14);
    public static final Font DISCLAIMER_FONT = new Font("SansSerif", Font.PLAIN, 12);

    // === Dimensions ===
    public static final int CARD_WIDTH = 96;
    public static final int CARD_HEIGHT = 140;
    public static final int CARD_ARC = 14;
    public static final int CARD_BORDER_THICKNESS = 2;
    public static final int CARD_HOVER_BORDER_THICKNESS = 3;
    public static final int CARD_SELECTED_BORDER_THICKNESS = 4;
    public static final int FRAME_DEFAULT_WIDTH = 1000;
    public static final int FRAME_DEFAULT_HEIGHT = 640;
    public static final int WELCOME_FRAME_WIDTH = 560;
    public static final int WELCOME_FRAME_HEIGHT = 480;
    public static final int SETUP_FRAME_WIDTH = 460;
    public static final int SETUP_FRAME_HEIGHT = 440;
    public static final int COLOR_DIALOG_WIDTH = 460;
    public static final int COLOR_DIALOG_HEIGHT = 170;

    // === Spacing ===
    public static final int MARGIN_SMALL = 4;
    public static final int MARGIN_MEDIUM = 8;
    public static final int MARGIN_LARGE = 16;
    public static final int PADDING_SMALL = 4;
    public static final int PADDING_MEDIUM = 8;
    public static final int PADDING_LARGE = 12;
    public static final int GAP_SMALL = 4;
    public static final int GAP_MEDIUM = 8;
    public static final int GAP_LARGE = 10;
    public static final int GAP_EXTRA_LARGE = 20;

    // === Cursor ===
    public static final Cursor HAND_CURSOR = new Cursor(Cursor.HAND_CURSOR);

    // === Helper Methods ===

    /**
     * Returns the Swing Color for a given CardColor.
     */
    public static Color colorFor(CardColor c) {
        switch (c) {
            case RED: return CARD_RED;
            case YELLOW: return CARD_YELLOW;
            case GREEN: return CARD_GREEN;
            case BLUE: return CARD_BLUE;
            default: return BG_CARD;
        }
    }

    /**
     * Applies the dark theme to a frame's content pane.
     */
    public static void applyDarkTheme(JFrame frame) {
        frame.getContentPane().setBackground(BG_DARK);
    }

    /**
     * Applies the dark theme to a panel.
     */
    public static void applyDarkTheme(JPanel panel) {
        panel.setBackground(BG_DARK);
        panel.setOpaque(true);
    }

    /**
     * Applies transparent panel styling (for overlay panels).
     */
    public static void applyTransparent(JPanel panel) {
        panel.setOpaque(false);
    }

    /**
     * Creates a standard button with the given text and font.
     */
    public static JButton createButton(String text, Font font) {
        JButton btn = new JButton(text);
        btn.setFont(font);
        return btn;
    }

    /**
     * Creates a large title label with gold styling.
     */
    public static JLabel createTitleLabel(String text) {
        JLabel label = new JLabel(text, SwingConstants.CENTER);
        label.setFont(TITLE_FONT);
        label.setForeground(TITLE_GOLD);
        label.setBorder(BorderFactory.createEmptyBorder(MARGIN_LARGE, MARGIN_LARGE, MARGIN_SMALL, MARGIN_LARGE));
        return label;
    }

    /**
     * Creates a subtitle label with light text styling.
     */
    public static JLabel createSubtitleLabel(String text) {
        JLabel label = new JLabel(text, SwingConstants.CENTER);
        label.setFont(SUBTITLE_FONT);
        label.setForeground(TEXT_LIGHT);
        label.setBorder(BorderFactory.createEmptyBorder(MARGIN_SMALL, MARGIN_LARGE, MARGIN_SMALL, MARGIN_LARGE));
        return label;
    }

    /**
     * Creates a disclaimer label with muted text styling.
     */
    public static JLabel createDisclaimerLabel(String text) {
        JLabel label = new JLabel(text, SwingConstants.CENTER);
        label.setFont(DISCLAIMER_FONT);
        label.setForeground(TEXT_MUTED);
        label.setBorder(BorderFactory.createEmptyBorder(MARGIN_LARGE, MARGIN_LARGE, MARGIN_SMALL, MARGIN_LARGE));
        return label;
    }

    /**
     * Creates a message label with standard styling.
     */
    public static JLabel createMessageLabel() {
        JLabel label = new JLabel(" ", SwingConstants.CENTER);
        label.setFont(MESSAGE_FONT);
        label.setForeground(TEXT_LIGHT);
        return label;
    }

    /**
     * Creates a turn indicator label with bold styling.
     */
    public static JLabel createTurnLabel() {
        JLabel label = new JLabel(" ", SwingConstants.CENTER);
        label.setFont(TURN_FONT);
        label.setForeground(TEXT_LIGHT);
        return label;
    }

    /**
     * Creates an active color label with bold styling.
     */
    public static JLabel createActiveColorLabel() {
        JLabel label = new JLabel(" ", SwingConstants.CENTER);
        label.setFont(ACTIVE_COLOR_FONT);
        label.setForeground(TEXT_LIGHT);
        return label;
    }

    /**
     * Creates an empty border with the given margins.
     */
    public static javax.swing.border.Border createEmptyBorder(int top, int left, int bottom, int right) {
        return BorderFactory.createEmptyBorder(top, left, bottom, right);
    }

    /**
     * Returns the swatch color name for a CardColor.
     */
    public static String colorName(CardColor c) {
        return c.name().charAt(0) + c.name().substring(1).toLowerCase();
    }
}