import javax.swing.*;
import java.util.List;

/**
 * Entry point (TRD Phase 1 / PRD 10). Launches Swing on the Event Dispatch
 * Thread and drives the screen flow:
 *
 *   Welcome -> Player Setup -> Game -> Game Over -> (Play Again / Change Players / Main Menu)
 *
 * Each screen is a separate JFrame; navigating disposes the previous one so no
 * windows leak.
 */
public final class Main {

    private static WelcomeUI welcomeFrame;
    private static PlayerSetupUI setupFrame;
    private static GameUI gameFrame;

    public static void main(String[] args) {
        SwingUtilities.invokeLater(Main::start);
    }

    private static void start() {
        try {
            UIManager.setLookAndFeel(UIManager.getSystemLookAndFeelClassName());
        } catch (Exception ignored) {
            // fall back to the default look and feel
        }
        showWelcome();
    }

    private static void showWelcome() {
        disposeAll();
        welcomeFrame = new WelcomeUI(Main::showSetup);
    }

    private static void showSetup() {
        disposeAll();
        setupFrame = new PlayerSetupUI(Main::showGame, Main::showWelcome);
    }

    private static void showGame(List<String> names) {
        disposeAll();
        gameFrame = new GameUI(names, new GameUI.GameStatusListener() {
            @Override
            public void onRoundOver(Player winner) {
                // Play Again is handled inside GameUI; this is only reached
                // when the round is over and the frame is being disposed.
                showWelcome();
            }

            @Override
            public void onChangePlayers() {
                showSetup();
            }

            @Override
            public void onMainMenu() {
                showWelcome();
            }
        });
    }

    private static void disposeAll() {
        if (welcomeFrame != null) {
            welcomeFrame.dispose();
            welcomeFrame = null;
        }
        if (setupFrame != null) {
            setupFrame.dispose();
            setupFrame = null;
        }
        if (gameFrame != null) {
            gameFrame.dispose();
            gameFrame = null;
        }
    }
}
