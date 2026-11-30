import java.awt.*;
import java.awt.geom.*;
import java.util.Set;

/** Topic settings drawn behind scene shots and presenters, in the 1280 x 720 storyboard design space. */
final class SettingArt {
    static final Set<String> SETTINGS = Set.of("ancient", "sky", "sea", "forest", "desert", "city", "space",
            "mountains", "village");
    private static final Color INK = StoryboardScene.INK, PAPER = StoryboardScene.PAPER, GOLD = StoryboardScene.GOLD;

    private SettingArt() { }

    /** Draws {@code setting} and returns true, or returns false for settings StoryboardScene draws itself. */
    static boolean draw(Graphics2D g, String setting, Color sky, double t) {
        if (!SETTINGS.contains(setting)) return false;
        boolean night = setting.equals("space");
        g.setPaint(new GradientPaint(0, 0, night ? new Color(20, 26, 52) : sky, 0, 560,
                night ? new Color(48, 44, 84) : PAPER));
        g.fillRect(-100, -50, 1480, 820);
        switch (setting) {
            case "ancient" -> ancient(g);
            case "sky" -> sky(g, t);
            case "sea" -> sea(g, t);
            case "forest" -> forest(g);
            case "desert" -> desert(g);
            case "city" -> city(g, t);
            case "space" -> space(g, t);
            case "mountains" -> mountains(g);
            case "village" -> village(g);
            default -> throw new IllegalArgumentException("Unknown setting " + setting);
        }
        return true;
    }

    private static void sun(Graphics2D g, int x, int y, int r, Color c) {
        g.setColor(c);
        g.fillOval(x - r, y - r, 2 * r, 2 * r);
    }

    private static void ground(Graphics2D g, Color c, int top) {
        g.setColor(c);
        g.fillRect(-100, top, 1480, 820 - top);
    }

    private static void ancient(Graphics2D g) {
        sun(g, 1040, 130, 52, new Color(255, 236, 190));
        g.setColor(new Color(196, 178, 146));
        g.fillOval(-260, 330, 900, 260);
        g.fillOval(700, 340, 900, 240);
        ground(g, new Color(222, 196, 150), 455);
        Color stone = new Color(239, 226, 200), shade = new Color(205, 186, 152);
        int left = 300, right = 980;
        g.setColor(shade);
        g.fill(new Polygon(new int[]{left - 30, 640, right + 30}, new int[]{190, 98, 190}, 3));
        g.setColor(stone);
        g.fill(new Polygon(new int[]{left - 12, 640, right + 12}, new int[]{184, 112, 184}, 3));
        StoryboardScene.box(g, shade, left - 30, 186, right - left + 60, 26, 4);
        for (int i = 0; i < 6; i++) {
            int x = left + 10 + i * (right - left - 60) / 5;
            StoryboardScene.box(g, stone, x, 212, 40, 196, 6);
            StoryboardScene.stroke(g, shade, 3, x + 13, 220, x + 13, 400);
            StoryboardScene.stroke(g, shade, 3, x + 27, 220, x + 27, 400);
        }
        for (int step = 0; step < 3; step++) {
            StoryboardScene.box(g, step % 2 == 0 ? stone : shade, left - 40 - step * 22, 408 + step * 16,
                    right - left + 80 + step * 44, 18, 3);
        }
    }

    private static void sky(Graphics2D g, double t) {
        sun(g, 980, 150, 60, new Color(255, 240, 200));
        for (int i = 0; i < 7; i++) {
            double x = (i * 230 + t * (12 + i % 3 * 6)) % 1600 - 160;
            double y = 120 + (i * 97) % 420;
            cloud(g, x, y, .7 + (i % 3) * .25);
        }
    }

    private static void cloud(Graphics2D g, double x, double y, double s) {
        g.setColor(new Color(255, 252, 244, 230));
        g.fill(new Ellipse2D.Double(x - 70 * s, y - 20 * s, 140 * s, 50 * s));
        g.fill(new Ellipse2D.Double(x - 40 * s, y - 50 * s, 80 * s, 70 * s));
        g.fill(new Ellipse2D.Double(x + 5 * s, y - 38 * s, 70 * s, 55 * s));
    }

    private static void sea(Graphics2D g, double t) {
        sun(g, 860, 250, 70, new Color(255, 214, 150));
        cloud(g, 260, 140, .9);
        g.setPaint(new GradientPaint(0, 380, new Color(82, 146, 168), 0, 720, new Color(36, 92, 120)));
        g.fillRect(-100, 380, 1480, 440);
        for (int row = 0; row < 7; row++) {
            int y = 410 + row * 46;
            Path2D wave = new Path2D.Double();
            wave.moveTo(-100, y);
            for (int x = -100; x <= 1380; x += 20) wave.lineTo(x, y + 6 * Math.sin(x / 55.0 + t * 1.6 + row));
            g.setColor(new Color(214, 236, 238, 120 - row * 10));
            g.setStroke(new BasicStroke(3));
            g.draw(wave);
        }
    }

    private static void tree(Graphics2D g, int x, int base, int h, Color leaf) {
        StoryboardScene.box(g, new Color(110, 78, 52), x - 8, base - h / 3, 16, h / 3, 4);
        g.setColor(leaf);
        g.fill(new Polygon(new int[]{x - h / 3, x, x + h / 3}, new int[]{base - h / 3, base - h, base - h / 3}, 3));
        g.fill(new Polygon(new int[]{x - h / 4, x, x + h / 4}, new int[]{base - h / 2, base - h - 30, base - h / 2}, 3));
    }

    private static void forest(Graphics2D g) {
        ground(g, new Color(122, 156, 104), 440);
        for (int i = 0; i < 12; i++) tree(g, -40 + i * 120, 450, 200 + (i * 37) % 70, new Color(78, 122, 98));
        for (int i = 0; i < 8; i++) tree(g, 20 + i * 180, 500, 280 + (i * 53) % 90, new Color(52, 98, 80));
        ground(g, new Color(140, 170, 110), 520);
    }

    private static void desert(Graphics2D g) {
        sun(g, 990, 150, 74, new Color(255, 223, 150));
        g.setColor(new Color(226, 180, 120));
        g.fillOval(-300, 360, 1000, 300);
        g.setColor(new Color(232, 192, 132));
        g.fillOval(500, 390, 1100, 280);
        ground(g, new Color(238, 204, 150), 500);
        for (int i = 0; i < 3; i++) {
            int x = 160 + i * 470;
            StoryboardScene.stroke(g, new Color(96, 140, 92), 16, x, 520, x, 430);
            StoryboardScene.stroke(g, new Color(96, 140, 92), 12, x, 470, x - 30, 470, x - 30, 445);
        }
    }

    private static void city(Graphics2D g, double t) {
        for (int layer = 0; layer < 2; layer++) {
            Color block = layer == 0 ? new Color(150, 170, 184) : new Color(98, 118, 138);
            for (int i = -1; i < 14; i++) {
                int w = 90 + (i * 37 + layer * 50) % 60, h = 140 + (i * 83 + layer * 40) % 220 - layer * 30;
                int x = i * 104 + layer * 40;
                StoryboardScene.box(g, block, x, 470 - h, w, h, 3);
                if (layer == 1) {
                    for (int wy = 470 - h + 16; wy < 450; wy += 30) {
                        for (int wx = x + 12; wx < x + w - 14; wx += 26) {
                            g.setColor(((wx + wy) / 26 + (int) (t / 2)) % 5 == 0 ? GOLD : new Color(206, 220, 226));
                            g.fillRect(wx, wy, 12, 16);
                        }
                    }
                }
            }
        }
        ground(g, new Color(120, 124, 130), 470);
        StoryboardScene.stroke(g, PAPER, 6, -40, 560, 1320, 560);
        for (int x = 0; x < 1300; x += 110) StoryboardScene.stroke(g, new Color(230, 220, 160), 5, x, 610, x + 50, 610);
    }

    private static void space(Graphics2D g, double t) {
        for (int i = 0; i < 140; i++) {
            double x = (i * 151.7) % 1280, y = (i * 89.3) % 720;
            double twinkle = .5 + .5 * Math.sin(t * 2 + i);
            g.setColor(new Color(255, 250, 230, (int) (90 + 140 * twinkle)));
            double r = 1 + (i % 4) * .6;
            g.fill(new Ellipse2D.Double(x, y, r * 2, r * 2));
        }
        g.setColor(new Color(214, 150, 98));
        g.fillOval(930, 90, 210, 210);
        g.setColor(new Color(190, 120, 80));
        g.fillOval(980, 140, 70, 40);
        g.setColor(new Color(240, 210, 170));
        g.setStroke(new BasicStroke(9));
        g.draw(new Ellipse2D.Double(880, 170, 310, 56));
        g.setColor(new Color(92, 90, 120));
        g.fillOval(-300, 560, 1900, 500);
    }

    private static void mountains(Graphics2D g) {
        Color[] ranges = {new Color(146, 160, 176), new Color(108, 124, 142)};
        for (int layer = 0; layer < 2; layer++) {
            for (int i = -1; i < 7; i++) {
                int x = i * 240 + layer * 110, h = 240 + (i * 71 + layer * 60) % 150, base = 470 + layer * 20;
                g.setColor(ranges[layer]);
                g.fill(new Polygon(new int[]{x - 200, x, x + 200}, new int[]{base, base - h, base}, 3));
                g.setColor(PAPER);
                g.fill(new Polygon(new int[]{x - 52, x, x + 52, x + 20, x - 10}, new int[]{base - h + 66, base - h,
                        base - h + 66, base - h + 52, base - h + 70}, 5));
            }
        }
        ground(g, new Color(132, 162, 114), 488);
    }

    private static void village(Graphics2D g) {
        sun(g, 1030, 140, 56, new Color(255, 232, 180));
        ground(g, new Color(170, 186, 112), 430);
        for (int i = 0; i < 8; i++) {
            g.setColor(i % 2 == 0 ? new Color(196, 192, 112) : new Color(150, 170, 96));
            g.fill(new Polygon(new int[]{-100, 1380, 1380, -100}, new int[]{430 + i * 36, 430 + i * 30,
                    466 + i * 30, 466 + i * 36}, 4));
        }
        for (int i = 0; i < 4; i++) {
            int x = 120 + i * 320, y = 420 - (i % 2) * 18;
            StoryboardScene.box(g, new Color(214, 184, 140), x, y - 80, 130, 80, 4);
            g.setColor(new Color(150, 96, 64));
            g.fill(new Polygon(new int[]{x - 16, x + 65, x + 146}, new int[]{y - 76, y - 140, y - 76}, 3));
            StoryboardScene.box(g, INK, x + 52, y - 46, 26, 46, 3);
        }
    }
}
