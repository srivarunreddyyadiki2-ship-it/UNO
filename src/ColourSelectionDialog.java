import javax.swing.*;
import java.awt.*;
import java.util.function.Consumer;

/**
 * Modal dialog for choosing the active colour after a Wild / Wild Draw Four
 * (PRD 8.4). Four labelled buttons with swatches. A winning wild never opens
 * this dialog (the round ends first).
 */
public final class ColourSelectionDialog extends JDialog {

    public ColourSelectionDialog(Frame owner, String message, Consumer<CardColor> onChoose) {
        super(owner, true);
        setTitle("Choose a colour");
        setLayout(new BorderLayout(10, 10));

        JLabel msg = new JLabel(message, SwingConstants.CENTER);
        msg.setFont(new Font("SansSerif", Font.PLAIN, 14));
        add(msg, BorderLayout.NORTH);

        JPanel buttons = new JPanel(new GridLayout(1, 4, 10, 10));
        buttons.setBorder(BorderFactory.createEmptyBorder(10, 10, 10, 10));

        String[] names = {"Red", "Yellow", "Green", "Blue"};
        CardColor[] colors = {CardColor.RED, CardColor.YELLOW, CardColor.GREEN, CardColor.BLUE};
        for (int i = 0; i < colors.length; i++) {
            final CardColor color = colors[i];
            JButton b = new JButton(names[i]);
            b.setBackground(swatch(color));
            b.setForeground(Color.WHITE);
            b.setFocusPainted(false);
            b.setMargin(new Insets(10, 10, 10, 10));
            b.addActionListener(e -> {
                dispose();
                onChoose.accept(color);
            });
            buttons.add(b);
        }
        add(buttons, BorderLayout.CENTER);

        setSize(460, 170);
        setLocationRelativeTo(owner);
        setDefaultCloseOperation(DISPOSE_ON_CLOSE);
        // Block until a choice is made (modal) - the caller's callback runs after.
        setVisible(true);
    }

    private static Color swatch(CardColor c) {
        switch (c) {
            case RED: return new Color(200, 50, 50);
            case YELLOW: return new Color(200, 180, 40);
            case GREEN: return new Color(50, 160, 70);
            case BLUE: return new Color(50, 90, 200);
            default: return Color.GRAY;
        }
    }
}
