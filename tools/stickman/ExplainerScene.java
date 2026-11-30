import java.awt.*;
import java.awt.geom.*;

final class ExplainerScene {
    /** Shot IDs this drawer handles; reported by StickmanFrames --capabilities. */
    static final java.util.Set<String> SHOTS = java.util.Set.of("explain-hook", "explain-compare", "explain-process",
            "explain-network", "explain-focus", "explain-change", "explain-takeaway");
    private static final Color PAPER = new Color(239, 244, 242);
    private static final Color TEAL = new Color(91, 222, 191);
    private static final Color GOLD = new Color(252, 191, 113);
    private static final Color GRID = new Color(172, 204, 210, 23);

    private ExplainerScene() { }

    static void draw(Graphics2D g, String shot, String label, double time, double progress) {
        g.setPaint(new GradientPaint(0, 0, new Color(21, 29, 46), 1280, 720, new Color(34, 65, 79)));
        g.fillRect(0, 0, 1280, 720);
        g.setColor(GRID);
        for (int x = 34; x < 1280; x += 38) {
            for (int y = 34; y < 720; y += 38) {
                g.fillOval(x, y, 3, 3);
            }
        }
        double reveal = Math.min(1, time * 2.2);
        switch (shot) {
            case "explain-compare" -> {
                String[] sides = label.split("(?i) vs ", 2);
                card(g, 174, TEAL, sides.length == 2 ? sides[0] : "One side");
                card(g, 696, GOLD, sides.length == 2 ? sides[1] : "Other side");
                title(g, "VS", 640, 380, 26, PAPER, 88);
            }
            case "explain-process" -> {
                for (int i = 0; i < 3; i++) {
                    int x = 390 + 250 * i;
                    if (i > 0) arrow(g, x - 184, 374, x - 66, 374, TEAL);
                    dot(g, x, 374, 55, progress * 3 >= i ? TEAL : PAPER);
                    title(g, Integer.toString(i + 1), x, 387, 33, new Color(22, 32, 48), 60);
                }
            }
            case "explain-network" -> {
                for (int i = 0; i < 6; i++) {
                    double angle = i * Math.PI / 3;
                    int dx = (int) (Math.cos(angle) * 190);
                    int dy = (int) (Math.sin(angle) * 102);
                    line(g, PAPER, 2, 640, 376, 640 + dx, 376 + dy);
                    dot(g, 640 + dx, 376 + dy, 19, TEAL);
                    double pulse = (time * .8 + i / 6.0) % 1;
                    dot(g, 640 + dx * pulse, 376 + dy * pulse, 7, GOLD);
                }
                dot(g, 640, 376, 46, TEAL);
            }
            case "explain-focus" -> {
                double x = 595 + Math.sin(time * 1.3) * 40;
                g.setColor(TEAL);
                g.setStroke(new BasicStroke(11));
                g.draw(new Ellipse2D.Double(x - 89, 272, 178, 178));
                line(g, TEAL, 19, x + 65, 422, x + 143, 498);
                dot(g, x, 360, 29, GOLD);
            }
            case "explain-change" -> {
                dot(g, 411, 376, 47, TEAL);
                arrow(g, 489, 376, 794, 376, PAPER);
                g.setColor(GOLD);
                double side = 74 + reveal * 46;
                g.fill(new RoundRectangle2D.Double(871 - side / 2, 376 - side / 2, side, side, 24, 24));
            }
            case "explain-hook", "explain-takeaway" -> {
                double radius = 85 + 46 * reveal + 6 * Math.sin(time * 2);
                dot(g, 640, 374, radius, shot.equals("explain-hook") ? TEAL : GOLD);
                title(g, shot.equals("explain-hook") ? "?" : "✓", 640, 416, 112, new Color(22, 32, 48), 200);
            }
            default -> throw new IllegalArgumentException("Unknown explainer shot " + shot);
        }
        title(g, label, 640, 159, 52, PAPER, 1110);
        g.setColor(TEAL);
        g.fillRoundRect(74, 653, (int) (1132 * progress), 5, 5, 5);
    }

    private static void card(Graphics2D g, int x, Color color, String text) {
        g.setColor(new Color(39, 66, 79));
        g.fillRoundRect(x, 267, 412, 218, 26, 26);
        g.setColor(color);
        g.fillRoundRect(x + 32, 300, 72, 10, 10, 10);
        title(g, text, x + 206, 398, 39, PAPER, 350);
    }

    private static void dot(Graphics2D g, double x, double y, double radius, Color color) {
        g.setColor(color);
        g.fill(new Ellipse2D.Double(x - radius, y - radius, radius * 2, radius * 2));
    }

    private static void arrow(Graphics2D g, double x, double y, double targetX, double targetY, Color color) {
        line(g, color, 5, x, y, targetX, targetY);
        line(g, color, 5, targetX - 13, targetY - 10, targetX, targetY);
        line(g, color, 5, targetX, targetY, targetX - 13, targetY + 10);
    }

    private static void line(Graphics2D g, Color color, float width, double x, double y, double endX, double endY) {
        g.setColor(color);
        g.setStroke(new BasicStroke(width, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
        g.draw(new Line2D.Double(x, y, endX, endY));
    }

    private static void title(Graphics2D g, String text, int x, int y, int size, Color color, int width) {
        g.setFont(new Font("SansSerif", Font.BOLD, size));
        int actual = g.getFontMetrics().stringWidth(text);
        if (actual > width) {
            g.setFont(g.getFont().deriveFont((float) size * width / actual));
        }
        g.setColor(color);
        g.drawString(text, x - g.getFontMetrics().stringWidth(text) / 2, y);
    }
}
