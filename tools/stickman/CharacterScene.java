import java.awt.*;
import java.awt.geom.*;

final class CharacterScene {
    /** Shot IDs this drawer handles; reported by StickmanFrames --capabilities. */
    static final java.util.Set<String> SHOTS = java.util.Set.of("cast-arrive", "cast-debate", "cast-demo",
            "cast-reaction", "cast-choice", "cast-investigate", "cast-resolution");
    private static final Color INK = new Color(39, 48, 47);
    private static final Color TEAL = new Color(54, 121, 122);
    private static final Color RUST = new Color(183, 88, 65);
    private static final Color GOLD = new Color(223, 170, 87);
    private static final Color CREAM = new Color(241, 223, 185);
    private static final Color GREEN = new Color(100, 139, 115);
    private static final Color TINT = new Color(167, 193, 174);

    private CharacterScene() { }

    static void draw(Graphics2D screen, String action, String prop, double time, double progress) {
        boolean outdoor = prop.equals("truck") || prop.equals("basket");
        screen.setPaint(new GradientPaint(0, 0, outdoor ? new Color(218, 228, 191) : new Color(241, 212, 156),
                950, 720, outdoor ? new Color(178, 206, 190) : new Color(230, 184, 132)));
        screen.fillRect(0, 0, 1280, 720);

        Graphics2D g = (Graphics2D) screen.create();
        double ease = progress * progress * (3 - 2 * progress);
        Point2D.Double focus = switch (action) {
            case "cast-reaction" -> new Point2D.Double(815, 452);
            case "cast-investigate" -> new Point2D.Double(550, 454);
            case "cast-demo" -> new Point2D.Double(625, 450);
            default -> new Point2D.Double(640, 438);
        };
        double scale = switch (action) {
            case "cast-reaction" -> 1.53 + .08 * ease;
            case "cast-investigate" -> 1.34 + .07 * ease;
            case "cast-demo" -> 1.18 + .06 * ease;
            case "cast-debate" -> 1.16;
            case "cast-choice" -> 1.13;
            default -> 1.00 + .04 * ease;
        };
        g.translate(640, 315);
        g.scale(scale, scale);
        g.translate(-focus.x, -focus.y);

        scenery(g, outdoor, time);
        double left = action.equals("cast-arrive") ? 315 + 105 * ease : 419;
        double right = action.equals("cast-arrive") ? 986 - 94 * ease : 892;
        if (action.equals("cast-demo") || action.equals("cast-investigate")) {
            left += 44;
        } else if (action.equals("cast-resolution")) {
            left += 53 * progress;
            right -= 49 * progress;
        }
        double gesture = Math.sin(time * 2.1) * .6 + Math.sin(time * 4.6) * .22;
        double response = Math.sin(time * 1.6 + 1.8) * .66;
        if (outdoor && prop.equals("truck")) {
            prop(g, prop, 652, 515, 1.35, time, ease, action);
        } else {
            desk(g, 640, 529);
            prop(g, prop, action.equals("cast-choice") ? 565 : 644, 493, 1, time, ease, action);
            if (action.equals("cast-choice")) {
                prop(g, prop, 724, 493, .76, time, ease, action);
            }
        }
        if (!action.equals("cast-reaction")) person(g, left, 613, 1, TEAL, true, action, gesture, time);
        if (!action.equals("cast-investigate")) person(g, right, 600, -1, RUST, false, action, response, time);
        g.dispose();
        float[] stops = {0, .65f, 1};
        var vignette = new RadialGradientPaint(new Point2D.Double(620, 380), 770, stops,
                new Color[]{new Color(31, 43, 49, 0), new Color(31, 43, 49, 0), new Color(31, 43, 49, 39)});
        screen.setPaint(vignette);
        screen.fillRect(0, 0, 1280, 720);
    }

    private static void scenery(Graphics2D g, boolean outdoor, double time) {
        g.setColor(outdoor ? new Color(165, 179, 134) : new Color(206, 163, 111));
        g.fillRect(-450, 569, 2180, 600);
        if (outdoor) {
            g.setColor(new Color(199, 203, 155));
            g.fillOval(-320, 365, 1000, 267);
            g.fillOval(624, 346, 950, 277);
            for (int i = 0; i < 5; i++) {
                int x = 95 + i * 281;
                line(g, INK, 8, x, 514, x, 377);
                dot(g, x - 25, 376, 44, GREEN);
                dot(g, x + 13, 352, 51, GREEN);
                dot(g, x + 46, 380, 42, GREEN);
            }
            line(g, CREAM, 12, 0, 654, 1280, 610);
        } else {
            g.setColor(TINT);
            g.fillRoundRect(764, 112, 343, 245, 20, 20);
            g.setColor(new Color(189, 211, 192));
            g.fillRoundRect(780, 127, 311, 215, 12, 12);
            dot(g, 1013, 192, 29, CREAM);
            line(g, CREAM, 8, 936, 128, 936, 342);
            line(g, CREAM, 8, 780, 234, 1091, 234);
            line(g, INK, 6, 103, 291, 352, 291);
            for (int i = 0; i < 6; i++) {
                panel(g, 117 + i * 32, 224 + i % 3 * 8, 25, 65 - i % 3 * 8, i % 2 == 0 ? TEAL : RUST);
            }
            line(g, INK, 4, 442, 110, 442, 196);
            panel(g, 395, 193, 94, 30, GOLD);
            line(g, new Color(158, 120, 80), 3, -300, 650, 1520, 650);
        }
        for (int i = 0; i < 12; i++) {
            double x = 40 + (i * 115 + time * (i % 3 + 4)) % 1190;
            double y = 160 + (i * 49) % 370;
            dot(g, x, y, 2, new Color(255, 241, 198, 142));
        }
    }

    private static void desk(Graphics2D g, int x, int y) {
        g.setColor(new Color(97, 83, 61, 47));
        g.fillOval(x - 216, y + 75, 460, 31);
        line(g, INK, 14, x - 155, y + 5, x - 150, y + 88);
        line(g, INK, 14, x + 154, y + 5, x + 149, y + 88);
        panel(g, x - 191, y, 382, 30, new Color(156, 101, 66));
    }

    private static void person(Graphics2D base, double x, double y, int facing, Color jacket,
                               boolean glasses, String action, double gesture, double time) {
        actor(base, x, y, facing, jacket, glasses, action, "", "", gesture, time);
    }

    static void actor(Graphics2D base, double x, double y, int facing, Color jacket, boolean glasses,
                      String action, String pose, String mood, double gesture, double time) {
        var g = (Graphics2D) base.create();
        g.translate(x, y);
        g.scale(facing, 1);
        boolean moving = action.equals("cast-arrive");
        double phase = time * 7;
        double stride = moving ? Math.sin(phase) * 29 : 0;
        double leftLift = moving ? Math.max(0, Math.cos(phase)) * 16 : 0;
        double rightLift = moving ? Math.max(0, -Math.cos(phase)) * 16 : 0;
        double bob = moving ? Math.abs(stride) * .14 : Math.sin(time * 2) * 1.8;
        g.setColor(new Color(67, 75, 60, 44));
        g.fillOval(-86, -4, 171, 20);
        line(g, INK, 21, -24, -83 - bob, -29 + stride * .55, -44, -38 + stride, -10 - leftLift);
        line(g, INK, 21, 25, -83 - bob, 28 - stride * .55, -42, 36 - stride, -10 - rightLift);
        line(g, INK, 14, -40 + stride, -9 - leftLift, -18 + stride, -9 - leftLift);
        line(g, INK, 14, 34 - stride, -9 - rightLift, 57 - stride, -9 - rightLift);
        panel(g, -46, -178 - (int) bob, 90, 111, jacket);
        line(g, CREAM, 5, -22, -168 - bob, 0, -147 - bob, 23, -168 - bob);
        line(g, INK, 4, 0, -146 - bob, 0, -86 - bob);
        line(g, jacket.brighter(), 5, -32, -148 - bob, -33, -92 - bob);
        line(g, jacket.darker(), 4, 19, -102 - bob, 32, -109 - bob);
        boolean reaches = action.equals("cast-demo") || action.equals("cast-investigate");
        double reach = reaches ? 1 - Math.exp(-time * 2.4) : 0;
        double handX = 66 + reach * 58 + gesture * 13;
        double handY = -139 + reach * 29 - gesture * (reaches ? 7 : 23);
        switch (pose) {
            case "point" -> { handX = 120 + gesture * 5; handY = -152; }
            case "chin" -> { handX = 22; handY = -190 + gesture * 2; }
            case "shrug" -> { handX = 72; handY = -176 + gesture * 5; }
            case "open" -> { handX = 94; handY = -152 + gesture * 8; }
            case "lean" -> { handX = 102; handY = -119 + gesture * 5; }
        }
        line(g, INK, 18, 35, -157 - bob, 59, -126, handX, handY);
        line(g, jacket, 12, 35, -157 - bob, 59, -126, handX, handY);
        dot(g, handX, handY, 10, new Color(218, 163, 124));
        line(g, INK, 12, -38, -154 - bob, pose.equals("open") || pose.equals("shrug") ? -83 : -58,
                pose.equals("shrug") ? -173 : pose.equals("open") ? -138 : -97 + gesture * 6);
        g.translate(2 + (reaches ? 9 : 0), -212 - bob);
        double expression = action.equals("cast-resolution") ? .12 * Math.sin(time * 4) : .04 * gesture;
        g.rotate(reaches || pose.equals("lean") ? .12 : mood.equals("thinking") ? -.13 : expression);
        Color skin = glasses ? new Color(213, 155, 117) : new Color(234, 183, 136);
        oval(g, -43, -41, 85, 79, skin);
        oval(g, -50, -10, 14, 22, skin);
        Color hair = glasses ? new Color(54, 43, 38) : new Color(95, 59, 39);
        for (int i = 0; i < 5; i++) {
            dot(g, -33 + i * 15, -31 - 5 * Math.sin(i), glasses ? 15 : 16, hair);
        }
        boolean blink = (time + (glasses ? .65 : 2.14)) % 4.2 > 4.03;
        line(g, INK, 4, -10, -10, -1, action.equals("cast-reaction") || mood.equals("concerned") || mood.equals("thinking") ? -17 : -11);
        line(g, INK, 4, 15, -11, 24, -10);
        if (!blink) {
            double look = reaches ? 2 : gesture * 2;
            dot(g, -3 + look, -3, 4, INK);
            dot(g, 21 + look, -3, 4, INK);
        } else {
            line(g, INK, 2, -7, -3, 1, -3);
            line(g, INK, 2, 17, -3, 25, -3);
        }
        line(g, skin.darker(), 2, 10, 1, 14, 6, 10, 7);
        if (glasses) {
            g.setColor(INK);
            g.setStroke(new BasicStroke(2));
            g.drawRoundRect(-15, -10, 20, 15, 5, 5);
            g.drawRoundRect(11, -10, 21, 15, 5, 5);
            line(g, INK, 2, 5, -6, 11, -6);
        }
        if (action.equals("cast-reaction") || mood.equals("surprised") || mood.equals("talking")) {
            oval(g, 3, 10, 17, 15, RUST);
        } else if (mood.equals("concerned") || mood.equals("thinking") || mood.equals("neutral")) {
            line(g, INK, 3, 2, 19, 12, mood.equals("concerned") ? 14 : 18, 21, 18);
        } else {
            line(g, INK, 3, 2, 17, 11, 21, 21, 17);
        }
        g.dispose();
    }

    static void prop(Graphics2D base, String prop, int x, int y, double scale,
                             double time, double progress, String action) {
        var g = (Graphics2D) base.create();
        g.translate(x, y);
        g.scale(scale, scale);
        switch (prop) {
            case "computer" -> {
                panel(g, -86, -84, 172, 97, TEAL);
                panel(g, -76, -73, 152, 71, new Color(183, 218, 187));
                line(g, INK, 5, -18, 15, -18, 30, 41, 30);
                line(g, GREEN, 5, -54, -32, -20, -32, -10, -54, 12, -21, 52, -21);
            }
            case "phone" -> {
                panel(g, -29, -80, 58, 108, INK);
                panel(g, -21, -69, 42, 79, TINT);
                dot(g, 0, 18, 4, CREAM);
            }
            case "truck" -> {
                oval(g, -150, 34, 287, 18, new Color(98, 111, 80, 75));
                line(g, INK, 5, -145, 21, -116, -6);
                panel(g, -129, -19, 189, 39, TEAL);
                panel(g, 52, -40, 82, 62, GOLD);
                panel(g, 80, -36, 40, 26, TINT);
                line(g, INK, 3, 77, -6, 77, 13);
                line(g, RUST, 3, 80, 1, 88, 1);
                for (int i = 0; i < 7; i++) {
                    int marker = -117 + 22 * i;
                    line(g, CREAM, 2, marker, 8, marker + 7, 8);
                }
                oval(g, -101, 5, 46, 46, INK);
                oval(g, 73, 5, 46, 46, INK);
                dot(g, -78, 28, 8, CREAM);
                dot(g, 96, 28, 8, CREAM);
                double load = action.equals("cast-demo") ? -19 + 65 * progress : 17;
                var car = (Graphics2D) g.create();
                car.translate(load, -21);
                car.rotate(action.equals("cast-demo") ? -.085 * Math.sin(time * 2) * (1 - progress) : 0);
                panel(car, -106, -32, 135, 29, RUST);
                panel(car, -82, -54, 72, 29, RUST);
                panel(car, -73, -50, 53, 21, TINT);
                line(car, INK, 3, -46, -50, -46, -31);
                dot(car, -83, -5, 13, INK);
                dot(car, 5, -5, 13, INK);
                dot(car, -83, -5, 5, CREAM);
                dot(car, 5, -5, 5, CREAM);
                car.dispose();
            }
            case "cash" -> {
                for (int i = 0; i < 4; i++) panel(g, -56 + i * 8, -2 - i * 12, 110, 40, GREEN);
                dot(g, 26, -19, 11, CREAM);
            }
            case "gear" -> {
                for (int i = 0; i < 8; i++) {
                    double angle = i * Math.PI / 4;
                    dot(g, 43 * Math.cos(angle), -27 + 43 * Math.sin(angle), 11, INK);
                }
                oval(g, -42, -69, 84, 84, GOLD);
                oval(g, -13, -40, 26, 26, CREAM);
            }
            case "flask" -> {
                panel(g, -14, -84, 28, 63, TINT);
                oval(g, -39, -39, 78, 66, TEAL);
                line(g, CREAM, 3, -21, -5, 21, -5);
            }
            case "basket" -> {
                g.setColor(INK);
                g.setStroke(new BasicStroke(5));
                g.draw(new Arc2D.Double(-43, -62, 86, 77, 0, 180, Arc2D.OPEN));
                panel(g, -55, -24, 110, 53, GOLD);
                for (int i = -2; i <= 2; i++) line(g, RUST, 2, i * 18, -18, i * 17, 22);
                line(g, RUST, 2, -46, -2, 46, -2);
            }
            case "box" -> {
                panel(g, -55, -44, 110, 76, GOLD);
                line(g, RUST, 4, 0, -44, 0, 31);
                line(g, INK, 3, -36, -20, -18, -20);
            }
            default -> throw new IllegalArgumentException("Unknown character prop " + prop);
        }
        g.dispose();
    }

    private static void panel(Graphics2D g, int x, int y, int width, int height, Color fill) {
        g.setColor(fill);
        g.fillRoundRect(x, y, width, height, 14, 14);
        g.setColor(INK);
        g.setStroke(new BasicStroke(3));
        g.drawRoundRect(x, y, width, height, 14, 14);
    }

    private static void oval(Graphics2D g, int x, int y, int width, int height, Color fill) {
        g.setColor(fill);
        g.fillOval(x, y, width, height);
        g.setColor(INK);
        g.setStroke(new BasicStroke(3));
        g.drawOval(x, y, width, height);
    }

    private static void dot(Graphics2D g, double x, double y, double radius, Color color) {
        g.setColor(color);
        g.fill(new Ellipse2D.Double(x - radius, y - radius, radius * 2, radius * 2));
    }

    private static void line(Graphics2D g, Color color, float width, double... points) {
        var path = new Path2D.Double();
        path.moveTo(points[0], points[1]);
        for (int i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
        g.setColor(color);
        g.setStroke(new BasicStroke(width, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
        g.draw(path);
    }
}
