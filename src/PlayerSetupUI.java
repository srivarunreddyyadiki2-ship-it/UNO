import javax.swing.*;
import java.awt.*;
import java.util.ArrayList;
import java.util.List;

/**
 * Player Setup Screen (FR-02 / TRD 5.3): choose 2-4 players, enter names,
 * validate (non-empty after trim, unique case-insensitive), then start.
 */
public final class PlayerSetupUI {

    public interface StartHandler {
        void start(List<String> names);
    }

    private final JFrame frame;
    private final JComboBox<Integer> countBox;
    private final JPanel namePanel;
    private final List<JTextField> nameFields = new ArrayList<>();
    private final JLabel errorLabel;

    private final StartHandler onStart;
    private final BackHandler onBack;

    public PlayerSetupUI(StartHandler onStart, BackHandler onBack) {
        this.onStart = onStart;
        this.onBack = onBack;
        frame = new JFrame("UNO - Player Setup");
        frame.setDefaultCloseOperation(JFrame.DISPOSE_ON_CLOSE);
        frame.setLayout(new BorderLayout(UIStyle.GAP_MEDIUM, UIStyle.GAP_MEDIUM));
        UIStyle.applyDarkTheme(frame);

        JLabel heading = new JLabel("Set up your players", SwingConstants.CENTER);
        heading.setFont(UIStyle.HEADING_FONT);
        heading.setForeground(UIStyle.TITLE_GOLD);
        heading.setBorder(UIStyle.createEmptyBorder(UIStyle.MARGIN_LARGE, UIStyle.MARGIN_SMALL, UIStyle.MARGIN_SMALL, UIStyle.MARGIN_SMALL));
        frame.add(heading, BorderLayout.NORTH);

        JPanel top = new JPanel(new FlowLayout(FlowLayout.LEFT));
        top.add(new JLabel("Number of players:"));
        countBox = new JComboBox<>(new Integer[]{2, 3, 4});
        countBox.setSelectedItem(2);
        top.add(countBox);
        frame.add(top, BorderLayout.CENTER);

        namePanel = new JPanel();
        namePanel.setLayout(new BoxLayout(namePanel, BoxLayout.Y_AXIS));
        namePanel.setBorder(BorderFactory.createEmptyBorder(10, 40, 10, 40));
        frame.add(new JScrollPane(namePanel), BorderLayout.CENTER);

        errorLabel = new JLabel(" ");
        errorLabel.setForeground(new Color(170, 0, 0));
        frame.add(errorLabel, BorderLayout.SOUTH);

        JPanel buttons = new JPanel(new FlowLayout(FlowLayout.CENTER, 20, 10));
        JButton start = new JButton("Start Game");
        JButton back = new JButton("Back");
        start.setFont(new Font("SansSerif", Font.BOLD, 16));
        back.setFont(new Font("SansSerif", Font.PLAIN, 16));
        start.addActionListener(e -> attemptStart());
        back.addActionListener(e -> onBack.handleBack());
        buttons.add(start);
        buttons.add(back);
        frame.add(buttons, BorderLayout.SOUTH);

        countBox.addActionListener(e -> rebuildNameFields());

        rebuildNameFields();

        frame.setSize(460, 440);
        frame.setLocationRelativeTo(null);
        frame.setVisible(true);
    }

    public void dispose() {
        frame.dispose();
    }

    public interface BackHandler {
        void handleBack();
    }

    private void rebuildNameFields() {
        namePanel.removeAll();
        nameFields.clear();
        int count = (Integer) countBox.getSelectedItem();
        for (int i = 0; i < count; i++) {
            int index = i;
            JPanel row = new JPanel(new BorderLayout(8, 8));
            JLabel label = new JLabel("Player " + (index + 1) + " Name:");
            JTextField field = new JTextField(18);
            field.setMaximumSize(new Dimension(Integer.MAX_VALUE, 30));
            field.setName("player-field-" + index);
            row.add(label, BorderLayout.WEST);
            row.add(field, BorderLayout.CENTER);
            namePanel.add(row);
            nameFields.add(field);
        }
        namePanel.revalidate();
        namePanel.repaint();
    }

    private void attemptStart() {
        int count = (Integer) countBox.getSelectedItem();
        List<String> names = new ArrayList<>();
        StringBuilder errors = new StringBuilder();

        for (int i = 0; i < count; i++) {
            JTextField field = nameFields.get(i);
            String trimmed = field.getText().trim();
            if (trimmed.isEmpty()) {
                errors.append("Player ").append(i + 1).append(" name cannot be empty.\n");
            } else {
                names.add(trimmed);
            }
        }
        // Duplicate check (case-insensitive)
        for (int i = 0; i < names.size(); i++) {
            for (int j = i + 1; j < names.size(); j++) {
                if (names.get(i).equalsIgnoreCase(names.get(j))) {
                    errors.append("Player names must be unique (case-insensitive): '")
                            .append(names.get(i)).append("' and '")
                            .append(names.get(j)).append("' are the same.\n");
                }
            }
        }
        // Also catch duplicates when some fields are empty (already reported).
        if (errors.length() > 0) {
            errorLabel.setText(errors.toString());
            return;
        }
        errorLabel.setText(" ");
        onStart.start(names);
    }
}
