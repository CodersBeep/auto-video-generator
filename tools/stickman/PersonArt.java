import java.awt.*;
import java.awt.geom.*;
import java.util.Map;
import java.util.Set;

/**
 * Topic characters (Pandora, a farmer, an astronaut) drawn with the same rig proportions and ink as the
 * presenters, dressed from a {@link Look}. Feet rest on the origin; an adult is about 300 units tall.
 */
final class PersonArt {
    static final Set<String> OUTFITS = Set.of("jacket", "robe", "dress", "armour", "suit", "coat", "tunic",
            "spacesuit", "uniform", "sari");
    static final Set<String> HAIR = Set.of("short", "curly", "long", "bun", "bald", "ponytail");
    static final Set<String> HEADWEAR = Set.of("none", "crown", "helmet", "laurel", "hat", "headscarf", "turban",
            "hood", "cap");
    static final Set<String> POSES = Set.of("idle", "point", "cheer", "walk", "surprised", "think");
    static final Map<String, Color> SKIN = Map.of("light", new Color(240, 200, 166), "medium", new Color(222, 170, 128),
            "tan", new Color(196, 140, 98), "dark", new Color(132, 88, 62));
    private static final Color INK = new Color(39, 48, 47);
    private static final Set<String> LONG = Set.of("robe", "dress", "coat", "sari", "spacesuit");

    record Look(String skin, String hair, Color hairColor, String outfit, Color outfitColor, String headwear,
                boolean beard, boolean glasses, boolean child) {
        static Look fromJson(Map<?, ?> json) {
            Look look = new Look((String) json.get("skin"), (String) json.get("hair"), color((String) json.get("hair_color")),
                    (String) json.get("outfit"), color((String) json.get("outfit_color")), (String) json.get("headwear"),
                    Boolean.TRUE.equals(json.get("beard")), Boolean.TRUE.equals(json.get("glasses")),
                    Boolean.TRUE.equals(json.get("child")));
            if (!SKIN.containsKey(look.skin) || !HAIR.contains(look.hair) || !OUTFITS.contains(look.outfit)
                    || !HEADWEAR.contains(look.headwear)) {
                throw new IllegalArgumentException("Cannot draw character look " + json);
            }
            return look;
        }

        private static Color color(String hex) {
            if (hex == null || !hex.matches("#[0-9a-fA-F]{6}")) throw new IllegalArgumentException("Bad colour " + hex);
            return new Color(Integer.parseInt(hex.substring(1), 16));
        }
    }

    private PersonArt() { }

    /** Draws a character facing right (facing 1) or left (-1) with feet on the origin. */
    static void draw(Graphics2D base, Look look, String pose, int facing, double time) {
        if (!POSES.contains(pose)) throw new IllegalArgumentException("Unknown pose " + pose);
        Graphics2D g = (Graphics2D) base.create();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        if (look.child()) g.scale(.74, .74);
        g.scale(facing, 1);
        boolean walking = pose.equals("walk");
        double phase = time * 7, stride = walking ? Math.sin(phase) * 27 : 0;
        double bob = walking ? Math.abs(stride) * .14 : Math.sin(time * 2) * 1.8;
        Color skin = PersonArt.SKIN.get(look.skin()), cloth = look.outfitColor();
        boolean longGarment = LONG.contains(look.outfit());

        g.setColor(new Color(40, 44, 40, 46));
        g.fillOval(-86, -4, 172, 20);
        // Legs, then a long garment over them when the outfit reaches the ankles.
        Color legs = look.outfit().equals("armour") ? new Color(120, 128, 138)
                : look.outfit().equals("spacesuit") ? new Color(232, 234, 236) : INK;
        line(g, legs, 21, -22, -84 - bob, -26 + stride * .5, -44, -34 + stride, -10);
        line(g, legs, 21, 22, -84 - bob, 26 - stride * .5, -44, 34 - stride, -10);
        line(g, INK, 14, -44 + stride, -9, -20 + stride, -9);
        line(g, INK, 14, 30 - stride, -9, 54 - stride, -9);
        if (longGarment) {
            g.setColor(cloth);
            g.fill(new Polygon(new int[]{-46, 46, 64 + (int) (stride * .2), -64 + (int) (stride * .2)},
                    new int[]{-178 - (int) bob, -178 - (int) bob, -26, -26}, 4));
            g.setColor(cloth.darker());
            g.setStroke(new BasicStroke(3));
            g.drawLine(-14, -150 - (int) bob, -24, -30);
            g.drawLine(16, -150 - (int) bob, 26, -30);
        }
        torso(g, look, cloth, bob);

        // Arms: shoulder -> elbow -> hand, per pose.
        double sway = Math.sin(time * 2.1) * .6;
        double[][] hands = switch (pose) {
            case "point" -> new double[][]{{-58, -96 + sway * 6}, {124 + sway * 4, -156}};
            case "cheer" -> new double[][]{{-70, -262 + sway * 8}, {70, -262 - sway * 8}};
            case "surprised" -> new double[][]{{-40, -214}, {44, -214}};
            case "think" -> new double[][]{{-58, -100}, {22, -192 + sway * 2}};
            case "walk" -> new double[][]{{-52 - stride * .6, -96}, {56 + stride * .6, -96}};
            default -> new double[][]{{-60, -94 + sway * 4}, {62, -94 - sway * 4}};
        };
        Color sleeve = look.outfit().equals("sari") || look.outfit().equals("dress") ? skin : cloth;
        for (int side = 0; side < 2; side++) {
            double sx = side == 0 ? -38 : 36, hx = hands[side][0], hy = hands[side][1];
            double ex = (sx + hx) / 2 + (side == 0 ? -12 : 12), ey = (-154 - bob + hy) / 2 + 14;
            line(g, INK, 18, sx, -154 - bob, ex, ey, hx, hy);
            line(g, sleeve, 12, sx, -154 - bob, ex, ey, hx, hy);
            dot(g, hx, hy, 10, look.outfit().equals("spacesuit") ? new Color(220, 222, 226) : skin);
        }

        g.translate(2, -212 - bob);
        g.rotate(pose.equals("think") ? -.12 : .04 * sway);
        head(g, look, skin, pose, time);
        g.dispose();
    }

    private static void torso(Graphics2D g, Look look, Color cloth, double bob) {
        int top = -178 - (int) bob;
        switch (look.outfit()) {
            case "armour" -> {
                Color steel = new Color(150, 158, 168);
                panel(g, -48, top, 96, 112, steel);
                for (int y = top + 30; y < top + 100; y += 22) line(g, new Color(110, 118, 128), 4, -40, y, 40, y);
                dot(g, -46, top + 10, 20, steel.darker());
                dot(g, 46, top + 10, 20, steel.darker());
                panel(g, -48, top + 96, 96, 12, cloth);
            }
            case "suit" -> {
                panel(g, -46, top, 92, 111, cloth);
                g.setColor(new Color(244, 240, 232));
                g.fill(new Polygon(new int[]{-16, 16, 0}, new int[]{top + 2, top + 2, top + 44}, 3));
                line(g, StoryboardScene.RED, 7, 0, top + 10, 0, top + 52);
            }
            case "coat" -> {
                panel(g, -48, top, 96, 116, cloth);
                line(g, cloth.darker(), 4, 0, top + 10, 0, top + 110);
                line(g, new Color(244, 240, 232), 6, -18, top + 4, 0, top + 30, 18, top + 4);
            }
            case "tunic", "uniform" -> {
                panel(g, -46, top, 92, 116, cloth);
                panel(g, -48, top + 74, 96, 12, look.outfit().equals("uniform") ? INK : new Color(140, 98, 60));
                if (look.outfit().equals("uniform")) {
                    dot(g, -22, top + 24, 6, StoryboardScene.GOLD);
                    for (int y = top + 20; y < top + 70; y += 18) dot(g, 0, y, 4, StoryboardScene.GOLD);
                }
            }
            case "spacesuit" -> {
                panel(g, -52, top - 4, 104, 120, new Color(236, 238, 240));
                panel(g, -26, top + 26, 52, 34, cloth);
                dot(g, -12, top + 43, 5, StoryboardScene.GOLD);
                dot(g, 10, top + 43, 5, new Color(120, 200, 140));
            }
            case "robe" -> {
                panel(g, -46, top, 92, 112, cloth);
                line(g, StoryboardScene.GOLD, 9, -42, top + 8, 40, top + 96);
            }
            case "sari" -> {
                panel(g, -44, top, 88, 104, cloth);
                g.setColor(cloth.darker());
                g.fill(new Polygon(new int[]{-44, -8, 44, 44}, new int[]{top + 4, top, top + 70, top + 100}, 4));
                line(g, StoryboardScene.GOLD, 5, -40, top + 6, 42, top + 96);
            }
            case "dress" -> {
                panel(g, -42, top, 84, 100, cloth);
                panel(g, -44, top + 58, 88, 10, cloth.darker());
            }
            default -> {
                panel(g, -46, top, 90, 111, cloth);
                line(g, new Color(241, 223, 185), 5, -22, top + 10, 0, top + 31, 23, top + 10);
                line(g, INK, 4, 0, top + 32, 0, top + 92);
            }
        }
    }

    private static void head(Graphics2D g, Look look, Color skin, String pose, double time) {
        Color hair = look.hairColor();
        if (look.hair().equals("long") || look.headwear().equals("headscarf") || look.headwear().equals("hood")) {
            Color back = look.headwear().equals("headscarf") || look.headwear().equals("hood") ? look.outfitColor().darker() : hair;
            panel(g, -50, -30, 100, 92, back);
        }
        if (look.hair().equals("ponytail")) dot(g, -50, 0, 18, hair);
        oval(g, -43, -41, 85, 79, skin);
        oval(g, -50, -10, 14, 22, skin);
        switch (look.hair()) {
            case "short", "long", "ponytail" -> {
                for (int i = 0; i < 5; i++) dot(g, -33 + i * 15, -31 - 5 * Math.sin(i), 16, hair);
            }
            case "curly" -> {
                for (int i = 0; i < 7; i++) dot(g, -38 + i * 13, -33 - 6 * Math.abs(Math.sin(i * 1.3)), 15, hair);
                dot(g, -42, -12, 13, hair);
            }
            case "bun" -> {
                for (int i = 0; i < 5; i++) dot(g, -33 + i * 15, -31 - 5 * Math.sin(i), 15, hair);
                dot(g, 0, -56, 18, hair);
            }
            default -> {
                dot(g, -40, -8, 8, hair);
                dot(g, 40, -8, 8, hair);
            }
        }
        if (look.beard()) {
            g.setColor(hair);
            g.fill(new Arc2D.Double(-36, -14, 74, 62, 190, 160, Arc2D.CHORD));
        }
        boolean blink = (time + look.hashCode() % 7) % 4.2 > 4.03;
        line(g, INK, 4, -10, -11, -1, pose.equals("think") ? -17 : -12);
        line(g, INK, 4, 15, -12, 24, -11);
        if (blink) {
            line(g, INK, 2, -7, -3, 1, -3);
            line(g, INK, 2, 17, -3, 25, -3);
        } else {
            dot(g, -3, -3, 4, INK);
            dot(g, 21, -3, 4, INK);
        }
        if (look.glasses()) {
            g.setColor(INK);
            g.setStroke(new BasicStroke(2));
            g.drawRoundRect(-15, -10, 20, 15, 5, 5);
            g.drawRoundRect(11, -10, 21, 15, 5, 5);
        }
        if (pose.equals("surprised") || pose.equals("cheer")) oval(g, 3, 10, 17, 15, StoryboardScene.RED);
        else if (pose.equals("think")) line(g, INK, 3, 2, 19, 12, 18, 21, 18);
        else line(g, INK, 3, 2, 17, 11, 21, 21, 17);
        headwear(g, look);
    }

    private static void headwear(Graphics2D g, Look look) {
        Color cloth = look.outfitColor();
        switch (look.headwear()) {
            case "crown" -> {
                g.setColor(StoryboardScene.GOLD);
                g.fill(new Polygon(new int[]{-32, -32, -18, -6, 6, 18, 32, 32},
                        new int[]{-34, -66, -50, -72, -50, -72, -50, -34}, 8));
                dot(g, 0, -44, 5, StoryboardScene.RED);
            }
            case "helmet" -> {
                g.setColor(new Color(150, 158, 168));
                g.fill(new Arc2D.Double(-46, -64, 92, 76, 0, 180, Arc2D.CHORD));
                panel(g, -6, -84, 12, 26, StoryboardScene.RED);
            }
            case "laurel" -> {
                for (int i = 0; i < 6; i++) {
                    double a = Math.PI * (.15 + i * .14);
                    g.setColor(new Color(96, 150, 90));
                    g.fill(new Ellipse2D.Double(-40 * Math.cos(a) - 8, -30 - 16 * Math.sin(a) - 5, 16, 10));
                    g.fill(new Ellipse2D.Double(40 * Math.cos(a) - 8, -30 - 16 * Math.sin(a) - 5, 16, 10));
                }
            }
            case "hat" -> {
                panel(g, -58, -40, 116, 12, cloth.darker());
                panel(g, -34, -84, 68, 48, cloth.darker());
            }
            case "cap" -> {
                g.setColor(cloth);
                g.fill(new Arc2D.Double(-44, -62, 88, 60, 0, 180, Arc2D.CHORD));
                panel(g, 20, -36, 48, 10, cloth.darker());
            }
            case "headscarf", "hood" -> {
                g.setColor(cloth.darker());
                g.fill(new Arc2D.Double(-52, -62, 104, 84, 0, 180, Arc2D.CHORD));
            }
            case "turban" -> {
                g.setColor(cloth);
                g.fill(new Ellipse2D.Double(-46, -74, 92, 50));
                g.setColor(cloth.darker());
                g.setStroke(new BasicStroke(4));
                g.draw(new Arc2D.Double(-40, -66, 80, 36, 200, 140, Arc2D.OPEN));
            }
            default -> { }
        }
    }

    private static void panel(Graphics2D g, double x, double y, double w, double h, Color fill) {
        g.setColor(INK);
        g.fill(new RoundRectangle2D.Double(x - 3, y - 3, w + 6, h + 6, 22, 22));
        g.setColor(fill);
        g.fill(new RoundRectangle2D.Double(x, y, w, h, 18, 18));
    }

    private static void oval(Graphics2D g, double x, double y, double w, double h, Color fill) {
        g.setColor(INK);
        g.fill(new Ellipse2D.Double(x - 3, y - 3, w + 6, h + 6));
        g.setColor(fill);
        g.fill(new Ellipse2D.Double(x, y, w, h));
    }

    private static void dot(Graphics2D g, double x, double y, double r, Color c) {
        g.setColor(c);
        g.fill(new Ellipse2D.Double(x - r, y - r, 2 * r, 2 * r));
    }

    private static void line(Graphics2D g, Color c, float w, double... p) {
        g.setColor(c);
        g.setStroke(new BasicStroke(w, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
        Path2D path = new Path2D.Double();
        path.moveTo(p[0], p[1]);
        for (int i = 2; i < p.length; i += 2) path.lineTo(p[i], p[i + 1]);
        g.draw(path);
    }
}
