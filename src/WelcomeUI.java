import javax.swing.*;
import java.awt.*;

/**
 * Welcome Screen (FR-01 / TRD 5.2): title, one-line description, unofficial
 * disclaimer, New Game / How to Play / Exit.
 */
public final class WelcomeUI {

    public interface StartGameHandler {
        void startGame(); // opens Player Setup
    }

    private final JFrame frame;

    public WelcomeUI(StartGameHandler onNewGame) {
        frame = new JFrame("UNO - Local Card Game (unofficial)");
        frame.setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
        frame.setLayout(new BorderLayout());
        frame.getContentPane().setBackground(new Color(30, 30, 45));

        JLabel title = new JLabel("UNO", SwingConstants.CENTER);
        title.setFont(new Font("SansSerif", Font.BOLD, 56));
        title.setForeground(new Color(255, 215, 0));
        title.setBorder(BorderFactory.createEmptyBorder(30, 20, 0, 20));

        JLabel subtitle = new JLabel("A local 2-4 player card game", SwingConstants.CENTER);
        subtitle.setFont(new Font("SansSerif", Font.PLAIN, 18));
        subtitle.setForeground(new Color(200, 200, 220));
        subtitle.setBorder(BorderFactory.createEmptyBorder(4, 20, 0, 20));

        JLabel disclaimer = new JLabel("<html><div style='text-align:center; width:420px'>"
                + "This is an unofficial, UNO-style educational project, "
                + "not affiliated with Mattel. Uses original artwork.</div></html>",
                SwingConstants.CENTER);
        disclaimer.setFont(new Font("SansSerif", Font.PLAIN, 12));
        disclaimer.setForeground(new Color(200, 150, 150));
        disclaimer.setBorder(BorderFactory.createEmptyBorder(12, 20, 0, 20));

        JPanel buttons = new JPanel(new GridLayout(0, 1, 10, 10));
        buttons.setBorder(BorderFactory.createEmptyBorder(20, 120, 30, 120));

        JButton newGame = new JButton("New Game");
        newGame.setFont(new Font("SansSerif", Font.BOLD, 18));
        newGame.addActionListener(e -> onNewGame.startGame());

        JButton howTo = new JButton("How to Play");
        howTo.setFont(new Font("SansSerif", Font.PLAIN, 16));
        howTo.addActionListener(e -> showHowToPlay());

        JButton exit = new JButton("Exit");
        exit.setFont(new Font("SansSerif", Font.PLAIN, 16));
        exit.addActionListener(e -> System.exit(0));

        buttons.add(newGame);
        buttons.add(howTo);
        buttons.add(exit);

        JPanel center = new JPanel(new BorderLayout());
        center.add(title, BorderLayout.NORTH);
        center.add(subtitle, BorderLayout.CENTER);
        center.add(disclaimer, BorderLayout.SOUTH);

        frame.add(center, BorderLayout.CENTER);
        frame.add(buttons, BorderLayout.SOUTH);

        frame.setSize(560, 480);
        frame.setLocationRelativeTo(null);
        frame.setVisible(true);
    }

    public void dispose() {
        frame.dispose();
    }

    private void showHowToPlay() {
        JTextArea area = new JTextArea(buildRulesText());
        area.setEditable(false);
        area.setLineWrap(true);
        area.setWrapStyleWord(true);
        area.setFont(new Font("SansSerif", Font.PLAIN, 13));

        JScrollPane scroll = new JScrollPane(area);
        scroll.setPreferredSize(new Dimension(620, 480));

        JOptionPane.showMessageDialog(frame, scroll, "How to Play",
                JOptionPane.INFORMATION_MESSAGE);
    }

    private String buildRulesText() {
        return "OBJECT: Be the first player to get rid of all the cards in your hand.\n\n"
                + "SETUP: A 108-card deck is shuffled. Each player is dealt 7 cards. "
                + "One card is turned face up to start the discard pile; if it is not a "
                + "number card it is reshuffled back and another card is turned up.\n\n"
                + "TURN: On your turn, either play a card from your hand that matches the "
                + "top discard card (same colour, or same number for number cards, or the "
                + "same action symbol for action cards), or draw one card. If the card you "
                + "draw is playable you may play it or keep it. If you cannot play anything, "
                + "you must draw.\n\n"
                + "SPECIAL CARDS:\n"
                + "  SKIP      - the next player loses their turn.\n"
                + "  REVERSE   - with 3+ players the direction reverses and play continues; "
                + "with exactly 2 players it acts like Skip.\n"
                + "  DRAW TWO  - the next player draws 2 cards and loses their turn.\n"
                + "  WILD      - choose the active colour; play continues.\n"
                + "  WILD +4   - choose the active colour; the next player draws 4 and loses "
                + "their turn.\n\n"
                + "UNO: When you have one card left, you must say \"UNO\" before the next "
                + "player acts. The next player may catch you (draw 2 for you) within their "
                + "first action. If you play your last card you win immediately.\n\n"
                + "UNO is an unofficial, unaffiliated UNO-style game. Not affiliated with Mattel.\n\n"
                + "You may play a Wild/Wild Draw Four at any time; there is no challenge rule.";
    }
}
