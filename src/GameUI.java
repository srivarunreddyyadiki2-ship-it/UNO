import javax.swing.*;
import java.awt.*;
import java.awt.event.MouseAdapter;
import java.awt.event.MouseEvent;
import java.util.List;
import java.util.Random;

/**
 * Game Screen (FR-04 / TRD 5.4). Renders the state returned by {@link Game}
 * and delegates every action to it. The UI does not re-implement rules: it
 * queries canX()/isPlayable and shows Game's result messages.
 */
public final class GameUI {

    public interface GameStatusListener {
        void onRoundOver(Player winner);

        void onChangePlayers();

        void onMainMenu();
    }

    private final JFrame frame;
    private final Game game;
    private final GameStatusListener listener;

    private final JLabel turnLabel = new JLabel(" ", SwingConstants.CENTER);
    private final JLabel activeColorLabel = new JLabel(" ", SwingConstants.CENTER);
    private final JPanel opponentPanel = new JPanel();
    private final JPanel handPanel = new JPanel();
    private final JLabel messageLabel = new JLabel(" ", SwingConstants.CENTER);
    private final JLabel centeredMessageLabel = new JLabel(" ", SwingConstants.CENTER);
    private transient Timer messageTimer;
    private transient Timer unoTimer;
    private transient JLabel flashingLabel = null;
    private static final long MESSAGE_DISPLAY_TIME = 3000;
    private static final int UNO_TIME_LIMIT = 5000;
    private JLabel activeMessageLabel = null;

    private final JButton playButton = UIStyle.createButton("Play", UIStyle.BUTTON_FONT);
    private final JButton unoButton = UIStyle.createButton("UNO", UIStyle.BUTTON_FONT);
    private final JButton catchButton = UIStyle.createButton("Catch UNO", UIStyle.BUTTON_FONT);
    private final JButton menuButton = UIStyle.createButton("Main Menu", UIStyle.BUTTON_FONT);

    private CardPanel topCardPanel;
    private CardPanel drawPilePanel;
    private JPanel topCardContainer;

    public GameUI(List<String> names, GameStatusListener listener) {
        this.listener = listener;
        this.game = new Game(toPlayers(names), new Random());

        frame = new JFrame("UNO - Game");
        frame.setDefaultCloseOperation(JFrame.DISPOSE_ON_CLOSE);
        frame.setLayout(new BorderLayout(UIStyle.GAP_MEDIUM, UIStyle.GAP_MEDIUM));
        UIStyle.applyDarkTheme(frame);

        // NORTH: combine header (turn/colour), top bar (top card) and draw pile into one panel
        JPanel northPanel = new JPanel(new BorderLayout());
        northPanel.setBorder(BorderFactory.createEmptyBorder(4, 8, 0, 8));
        northPanel.add(buildHeader(), BorderLayout.NORTH);
        northPanel.add(buildTopAndDrawBar(), BorderLayout.SOUTH);
        frame.add(northPanel, BorderLayout.NORTH);

        // CENTER: opponents list
        opponentPanel.setLayout(new FlowLayout(FlowLayout.CENTER, 20, 4));
        opponentPanel.setBorder(BorderFactory.createEmptyBorder(4, 8, 0, 8));
        opponentPanel.setOpaque(false);

        // Create a center wrapper panel for opponents and centered message
        JPanel centerWrapper = new JPanel(new BorderLayout());
        centerWrapper.setOpaque(false);
        centerWrapper.add(opponentPanel, BorderLayout.CENTER);

        // Add centered message label overlay
        centeredMessageLabel.setFont(new Font("SansSerif", Font.BOLD, 16));
        centeredMessageLabel.setForeground(new Color(255, 255, 255));
        centeredMessageLabel.setOpaque(true);
        centeredMessageLabel.setBackground(new Color(0, 0, 0, 180));
        centeredMessageLabel.setBorder(BorderFactory.createEmptyBorder(10, 20, 10, 20));
        centeredMessageLabel.setVisible(false);
        centeredMessageLabel.setHorizontalAlignment(SwingConstants.CENTER);
        centerWrapper.add(centeredMessageLabel, BorderLayout.SOUTH);

        frame.add(centerWrapper, BorderLayout.CENTER);

        // SOUTH: combine hand panel and bottom bar (buttons) into one panel
        JPanel southPanel = new JPanel(new BorderLayout());
        southPanel.setBorder(BorderFactory.createEmptyBorder(4, 8, 8, 8));
        handPanel.setLayout(new FlowLayout(FlowLayout.CENTER, 8, 8));
        handPanel.setBorder(BorderFactory.createEmptyBorder(8, 8, 8, 8));
        handPanel.setOpaque(false);
        southPanel.add(handPanel, BorderLayout.NORTH);
        JPanel bottomBar = new JPanel(new BorderLayout());
        bottomBar.setBorder(BorderFactory.createEmptyBorder(4, 8, 8, 8));
        bottomBar.add(messageLabel, BorderLayout.NORTH);
        JPanel buttons = new JPanel(new FlowLayout(FlowLayout.CENTER, 10, 4));
        buttons.add(playButton);
        buttons.add(unoButton);
        buttons.add(catchButton);
        buttons.add(menuButton);
        bottomBar.add(buttons, BorderLayout.CENTER);
        southPanel.add(bottomBar, BorderLayout.SOUTH);
        frame.add(southPanel, BorderLayout.SOUTH);

        playButton.addActionListener(e -> handleResult(playSelected()));
        unoButton.addActionListener(e -> handleResult(game.declareUno()));
        catchButton.addActionListener(e -> handleResult(game.catchUno()));
        menuButton.addActionListener(e -> {
            frame.dispose();
            if (listener != null) {
                listener.onMainMenu();
            }
        });

        frame.pack();
        frame.setSize(1000, 640);
        frame.setLocationRelativeTo(null);
        frame.setVisible(true);

        refresh();
    }

    private static List<Player> toPlayers(List<String> names) {
        List<Player> players = new java.util.ArrayList<>();
        for (String n : names) {
            players.add(new Player(n));
        }
        return players;
    }

    private JPanel buildHeader() {
        turnLabel.setFont(UIStyle.TURN_FONT);
        activeColorLabel.setFont(UIStyle.ACTIVE_COLOR_FONT);
        JPanel header = new JPanel(new GridLayout(2, 1));
        header.add(turnLabel);
        header.add(activeColorLabel);
        header.setBorder(BorderFactory.createEmptyBorder(8, 8, 0, 8));
        return header;
    }

    private JPanel buildTopAndDrawBar() {
        JPanel bar = new JPanel(new BorderLayout());
        bar.setBorder(BorderFactory.createEmptyBorder(4, 8, 0, 8));

        JPanel left = new JPanel(new FlowLayout(FlowLayout.LEFT));
        left.add(new JLabel("Top card:"));
        // Create the top card panel - will be updated in refresh()
        topCardPanel = new CardPanel(game.getDeck().topDiscard(), false, false, false, false);
        topCardPanel.setPreferredSize(new Dimension(CardPanel.WIDTH, CardPanel.HEIGHT));
        left.add(topCardPanel);
        bar.add(left, BorderLayout.WEST);

        // Draw pile: a visible stack of cards; clicking it draws a card.
        JPanel right = new JPanel(new FlowLayout(FlowLayout.RIGHT));
        right.add(new JLabel("Draw pile:"));
        drawPilePanel = new CardPanel(null, true, false, false, false);
        drawPilePanel.setPreferredSize(new Dimension(CardPanel.WIDTH, CardPanel.HEIGHT));
        drawPilePanel.addMouseListener(new MouseAdapter() {
            @Override
            public void mouseClicked(MouseEvent e) {
                if (!game.canDraw()) {
                    if (game.getStatus() == Game.Status.AWAITING_DRAW_DECISION) {
                        messageLabel.setText("Play or keep the drawn card first.");
                    } else {
                        messageLabel.setText("You have a playable card; play one instead.");
                    }
                    return;
                }
                handleResult(game.drawCard());
            }
            @Override
            public void mouseEntered(MouseEvent e) {
                drawPilePanel.setHovered(true);
            }
            @Override
            public void mouseExited(MouseEvent e) {
                drawPilePanel.setHovered(false);
            }
        });
        right.add(drawPilePanel);
        bar.add(right, BorderLayout.EAST);

        return bar;
    }

    /** Rebuilds the hand and refreshes labels/buttons from game state. */
    public void refresh() {
        GameState state = game.getState();
        Player current = state.getCurrentPlayer();

        turnLabel.setText(current.getName() + "'s turn");
        activeColorLabel.setText("Active colour: " + state.getActiveColour()
                + "  [" + colorSwatch(colorFor(state.getActiveColour())) + "]");

        // Refresh the top card display in place.
        topCardPanel.setCard(game.getDeck().topDiscard());

        // Opponents + current (counts only for others)
        opponentPanel.removeAll();
        List<Player> players = game.getPlayers();
        for (int i = 0; i < players.size(); i++) {
            Player p = players.get(i);
            boolean isCurrent = (i == state.getCurrentPlayerIndex());
            JLabel label = new JLabel(p.getName() + ": " + p.handSize() + " card(s)"
                    + (isCurrent ? "   <-- YOUR TURN" : ""));
            label.setFont(new Font("SansSerif", isCurrent ? Font.BOLD : Font.PLAIN, 15));
            if (isCurrent) {
                label.setForeground(new Color(0, 100, 0));
            }
            opponentPanel.add(label);
        }
        opponentPanel.revalidate();
        opponentPanel.repaint();

        // Hand
        handPanel.removeAll();
        boolean inProgress = game.getStatus() == Game.Status.IN_PROGRESS
                && !state.isRoundOver();
        for (int i = 0; i < current.handSize(); i++) {
            final int idx = i;
            Card c = current.getHand().get(i);
            boolean playable = inProgress && game.canPlay(idx);
            final CardPanel cp = new CardPanel(c, false, playable, false, false);
            // Add mouse listener to ALL cards - click plays if valid, shows message if not
            cp.addMouseListener(new MouseAdapter() {
                @Override
                public void mouseClicked(MouseEvent e) {
                    if (playable) {
                        handleResult(game.playCard(idx));
                    } else {
                        messageLabel.setText("This card does not match the active colour or the top card.");
                    }
                }
                @Override
                public void mouseEntered(MouseEvent e) {
                    cp.setHovered(true);
                }
                @Override
                public void mouseExited(MouseEvent e) {
                    cp.setHovered(false);
                }
            });
            handPanel.add(cp);
        }
        handPanel.revalidate();
        handPanel.repaint();

        // Buttons
        playButton.setEnabled(false); // cards play by click when playable
        unoButton.setEnabled(game.canDeclareUno());
        catchButton.setEnabled(game.canCatchUno());

        // Wait for the one-card player to declare UNO within 5 seconds.
        if (game.getStatus() == Game.Status.AWAITING_UNO && !state.isRoundOver()) {
            if (unoTimer == null || !unoTimer.isRunning()) {
                unoTimer = new Timer(UNO_TIME_LIMIT, e -> {
                    if (unoTimer != null) {
                        unoTimer.stop();
                        unoTimer = null;
                    }
                    handleResult(game.unoTimeout());
                });
                unoTimer.setRepeats(false);
                unoTimer.start();
            }
        } else if (unoTimer != null) {
            unoTimer.stop();
            unoTimer = null;
        }

        if (state.isRoundOver()) {
            messageLabel.setText("");
        } else if (game.getStatus() == Game.Status.AWAITING_UNO) {
            messageLabel.setText("You have one card left. Press UNO within 5 seconds, or draw 2 cards!");
        } else if (game.getStatus() == Game.Status.AWAITING_COLOUR) {
            messageLabel.setText("Choose the active colour for your Wild card.");
        } else if (game.getStatus() == Game.Status.AWAITING_DRAW_DECISION) {
            messageLabel.setText("You drew a playable card. You may play it (turn ends) or keep it.");
        } else if (game.canCatchUno()) {
            messageLabel.setText("You may Catch UNO - the previous player did not declare!");
        } else if (game.canDraw()) {
            messageLabel.setText("You have no playable card. Draw a card.");
        } else {
            messageLabel.setText("Click a playable card to play it.");
        }
        frame.repaint();
    }

    public void dispose() {
        if (unoTimer != null) {
            unoTimer.stop();
            unoTimer = null;
        }
        frame.dispose();
    }

    private static java.awt.Color colorFor(CardColor c) {
        switch (c) {
            case RED: return new Color(200, 50, 50);
            case YELLOW: return new Color(220, 190, 50);
            case GREEN: return new Color(50, 170, 80);
            case BLUE: return new Color(50, 90, 210);
            default: return Color.GRAY;
        }
    }

    private static String colorSwatch(java.awt.Color c) {
        return String.format("#%02x%02x%02x", c.getRed(), c.getGreen(), c.getBlue());
    }

    /** Selected hand index via keyboard-free single-click is handled inline; Play is a fallback. */
    private Game.PlayResult playSelected() {
        // If exactly one card is playable, play it; otherwise ask the user to click a card.
        Player current = game.getState().getCurrentPlayer();
        int playableCount = 0;
        int lastPlayable = -1;
        for (int i = 0; i < current.handSize(); i++) {
            if (game.canPlay(i)) {
                playableCount++;
                lastPlayable = i;
            }
        }
        if (playableCount == 1) {
            return game.playCard(lastPlayable);
        }
        return Game.PlayResult.error("Click a highlighted playable card to play it.");
    }

    private void handleResult(Game.PlayResult r) {
        if (r.isError()) {
            showMessage("Cannot play: " + r.message);
            return;
        }
        if (r.isAwaitingColour()) {
            new ColourSelectionDialog(frame, "Choose the active colour for the Wild card:",
                    color -> handleResult(game.chooseColour(color)));
            refresh();
            return;
        }
        if (r.isAwaitingDrawDecision()) {
            // Show decision dialog for play/keep choice
            int choice = JOptionPane.showOptionDialog(frame,
                    r.message + "\n\nPlay it (turn ends) or keep it?",
                    "Drawn playable card", JOptionPane.YES_NO_OPTION,
                    JOptionPane.QUESTION_MESSAGE, null,
                    new String[]{"Play it", "Keep it"}, "Play it");
            if (choice == JOptionPane.YES_OPTION) {
                handleResult(game.playDrawnCard(game.getCurrentHand().size() - 1));
            } else {
                handleResult(game.keepDrawnCard());
            }
            refresh();
            return;
        }
        if (r.isAwaitingUno()) {
            // Wait for the UNO button; the timer in refresh() passes the turn
            // to the next player after 5 seconds if UNO is not declared.
            refresh();
            return;
        }
        if (r.status == Game.Status.ROUND_OVER) {
            showGameOver(r.message);
            return;
        }
        refresh();
    }

    /**
     * Shows a message in the middle of the form for 3 seconds, then clears it.
     * Used for error messages, info messages, and game status updates.
     */
    private void showMessage(String text) {
        centeredMessageLabel.setText(text);
        centeredMessageLabel.setVisible(true);

        // Stop any existing timer
        if (messageTimer != null) {
            messageTimer.stop();
        }

        // Start a timer to clear the message after 3 seconds
        messageTimer = new Timer((int) MESSAGE_DISPLAY_TIME, e -> {
            centeredMessageLabel.setText(" ");
            centeredMessageLabel.setVisible(false);
            messageTimer.stop();
            messageTimer = null;
        });
        messageTimer.start();
    }

    private void showGameOver(String message) {
        Player winner = game.getWinner();
        int choice = JOptionPane.showOptionDialog(frame,
                message + "\n\nPlay Again / Change Players / Main Menu?",
                "Game Over", JOptionPane.YES_NO_CANCEL_OPTION,
                JOptionPane.INFORMATION_MESSAGE, null,
                new String[]{"Play Again", "Change Players", "Main Menu"}, "Play Again");

        switch (choice) {
            case 0:
                game.restartRound();
                refresh();
                break;
            case 1: // Change Players -> return to player setup
                frame.dispose();
                if (listener != null) {
                    listener.onChangePlayers();
                }
                break;
            case 2: // Main Menu -> return to welcome
                frame.dispose();
                if (listener != null) {
                    listener.onMainMenu();
                }
                break;
            default:
                refresh();
                break;
        }
    }
}