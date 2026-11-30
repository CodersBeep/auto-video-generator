import java.awt.*;
import java.awt.geom.*;
import java.awt.image.BufferedImage;
import java.util.Random;

final class WoodlandScene {
    /** Shot IDs this drawer handles; reported by StickmanFrames --capabilities. */
    static final java.util.Set<String> SHOTS = java.util.Set.of("woods-wide", "woods-food", "woods-basket",
            "woods-wood", "woods-branch", "woods-dusk", "woods-shelter", "woods-fire", "woods-embers", "woods-night",
            "woods-flood-river", "woods-flood-cache", "woods-flood-mira", "woods-flood-ren", "woods-flood-path",
            "woods-flood-rain", "woods-flood-camp", "woods-flood-memory", "woods-flood-strap", "woods-flood-ridge",
            "woods-flood-slope", "woods-flood-loss", "woods-flood-lookback", "woods-flood-layers", "woods-flood-morning");
    private static final Color INK = new Color(39, 43, 39);
    private static final Color PINE = new Color(44, 76, 66);
    private static final Color MOSS = new Color(120, 141, 101);
    private static final Color OCHRE = new Color(214, 157, 77);
    private static final Color RUST = new Color(172, 80, 51);
    private static final Color SKIN = new Color(229, 173, 127);
    private static final Color CLOAK = new Color(60, 113, 112);
    private static final Color WOOL = new Color(230, 206, 153);
    private static final Color BARK = new Color(113, 74, 50);
    private static final double[] GRAIN = new Random(15).doubles(2400).toArray();

    private WoodlandScene() {}

    static void draw(Graphics2D g, String action, double time, double progress, BufferedImage foliage) {
        if (action.startsWith("woods-flood-")) {
            flood(g, action.substring("woods-flood-".length()), time, progress, foliage);
            return;
        }
        boolean evening = switch (action) {
            case "woods-dusk", "woods-shelter", "woods-fire", "woods-embers", "woods-night" -> true;
            default -> false;
        };
        g.setPaint(new GradientPaint(0, 0, evening ? new Color(47, 53, 85) : new Color(238, 189, 120),
                0, 450, evening ? new Color(185, 106, 91) : new Color(250, 231, 169)));
        g.fillRect(0, 0, 1280, 720);

        var world = (Graphics2D) g.create();
        Camera camera = switch (action) {
            case "woods-wide" -> new Camera(640, 470, 1 + progress * .045);
            case "woods-food" -> new Camera(365, 456, 1.51 + progress * .08);
            case "woods-basket" -> new Camera(447, 503, 2.42 + progress * .1);
            case "woods-wood" -> new Camera(792 + progress * 101, 442, 1.65 + progress * .06);
            case "woods-branch" -> new Camera(760 + progress * 112, 392, 2.33 + progress * .06);
            case "woods-dusk" -> new Camera(670, 435, 1.12 + progress * .12);
            case "woods-shelter" -> new Camera(814, 450, 1.35 + progress * .11);
            case "woods-fire" -> new Camera(709, 531, 1.67 + progress * .10);
            case "woods-embers" -> new Camera(708, 565, 2.85 + progress * .20);
            case "woods-night" -> new Camera(655, 451, 1.12 - progress * .06);
            default -> throw new IllegalArgumentException("Unknown woodland shot " + action);
        };
        world.translate(640, 470);
        world.scale(camera.zoom(), camera.zoom());
        world.translate(-camera.x(), -camera.y());

        if (evening) {
            oval(world, new Color(237, 204, 158), 470, 132, 92, 92);
            for (int i = 0; i < 35; i++) {
                double x = GRAIN[1700 + i * 2] * 1420 - 80;
                double y = GRAIN[1701 + i * 2] * 245;
                oval(world, WOOL, x, y, 2, 2);
            }
        } else {
            oval(world, new Color(252, 218, 140), 477, 94, 153, 153);
        }
        hills(world, foliage, (int) ((camera.x() - 640) * -.12));
        tree(world, 120, 450, 1.05, OCHRE);
        tree(world, 1060, 440, .94, RUST);
        tree(world, 671, 418, .65, new Color(194, 126, 66));

        for (int i = 0; i < 150; i++) {
            double x = GRAIN[i * 3] * 1510 - 100;
            double y = 463 + GRAIN[i * 3 + 1] * 290;
            double size = 2 + GRAIN[i * 3 + 2] * 13;
            oval(world, i % 4 == 0 ? new Color(179, 143, 78) : new Color(196, 160, 89),
                    x, y, size, size * .22);
            if (i % 7 == 0) {
                line(world, MOSS, 2, x, y, x - 6, y - 12);
                line(world, MOSS, 2, x, y, x + 5, y - 10);
            }
        }

        double cycle = time * 2.6;
        double reach = .5 - .5 * Math.cos(cycle);
        if (evening) {
            world.setColor(new Color(28, 37, 62, 115));
            world.fill(new Rectangle2D.Double(-430, 250, 2170, 600));
            camp(world, time, action);
        } else {
            berryBush(world, 270, 531, reach);
            picker(world, 423, 555, reach, Math.sin(cycle) < 0);
            double walk = Math.sin(time * 7);
            carrier(world, 760 + (action.equals("woods-wood") ? 116 : 140) * progress, 561, walk);
        }

        for (int i = 0; i < 17; i++) {
            double x = (GRAIN[600 + i * 2] * 1490 + time * (12 + i % 4)) % 1490 - 105;
            double y = (GRAIN[601 + i * 2] * 640 + time * (13 + i % 3)) % 640;
            leaf(world, x, y, Math.sin(time * 1.8 + i), i % 2 == 0 ? OCHRE : RUST);
        }
        world.dispose();

        g.setColor(new Color(85, 56, 28, 24));
        for (int i = 0; i < 360; i++) {
            g.fill(new Ellipse2D.Double(GRAIN[1000 + i * 3] * 1280, GRAIN[1001 + i * 3] * 720,
                    1 + GRAIN[1002 + i * 3] * 2, 1.4));
        }
    }

    private static void flood(Graphics2D g, String shot, double time, double progress, BufferedImage foliage) {
        boolean clear = shot.equals("memory") || shot.equals("morning");
        boolean high = shot.equals("slope") || shot.equals("ridge") || shot.equals("lookback");
        g.setPaint(new GradientPaint(0, 0, clear ? new Color(188, 148, 116) : new Color(38, 61, 80),
                0, 720, clear ? WOOL : new Color(157, 178, 163)));
        g.fillRect(0, 0, 1280, 720);

        if (shot.equals("layers")) {
            strata(g, progress);
            return;
        }

        Camera camera = switch (shot) {
            case "cache", "loss" -> new Camera(557 + progress * 12, 546, 2.1);
            case "strap" -> new Camera(668, 520, 2.6);
            case "mira" -> new Camera(500, 468, 2.00 + progress * .09);
            case "ren" -> new Camera(747, 462, 1.95 + progress * .10);
            case "river" -> new Camera(350 + progress * 45, 555, 1.56);
            case "path" -> new Camera(988, 451, 1.51 + progress * .11);
            case "rain" -> new Camera(616, 384, 1.22);
            case "ridge" -> new Camera(1080, 360, 1.48 + progress * .08);
            case "slope" -> new Camera(941 + progress * 123, 439 - progress * 61, 1.53);
            case "memory" -> new Camera(590, 540, 1.65);
            case "lookback" -> new Camera(695, 465, 1.12);
            case "camp", "morning" -> new Camera(655, 457, 1.00 + progress * .05);
            default -> throw new IllegalArgumentException("Unknown flood shot " + shot);
        };
        var world = (Graphics2D) g.create();
        world.translate(640, 440);
        world.scale(camera.zoom(), camera.zoom());
        world.translate(-camera.x(), -camera.y());
        if (clear) {
            oval(world, new Color(255, 223, 158), 390, 103, 110, 110);
            for (int i = 0; i < 4; i++) {
                double x = 660 + i * 43 + progress * 105;
                double y = 156 + Math.sin(i * 2.2) * 22;
                double wing = 4 + Math.sin(time * 7 + i) * 3;
                line(world, PINE, 2, x - 9, y - wing, x, y, x + 9, y - wing);
            }
        }
        hills(world, foliage, (int) ((640 - camera.x()) * .15));
        world.setColor(new Color(32, 67, 73, clear ? 72 : 139));
        world.fill(new Rectangle2D.Double(-450, 370, 2200, 510));
        tree(world, 238, 446, .82, new Color(98, 121, 90));
        tree(world, 870, 439, .55, new Color(105, 125, 92));
        tree(world, 1170, 392, .78, new Color(89, 112, 83));

        shape(world, new Color(102, 121, 103), 2, p -> {
            p.moveTo(820, 583); p.quadTo(921, 483, 995, 402);
            p.quadTo(1090, 340, 1195, 370); p.lineTo(1660, 488);
            p.lineTo(1660, 900); p.lineTo(885, 870);
        });
        line(world, new Color(181, 166, 124), 13, 810, 562, 898, 518, 961, 455, 1050, 411, 1175, 392);
        if (shot.equals("path")) {
            for (int i = 0; i < 5; i++) {
                double x = 827 + 52 * i;
                double y = 551 - 35 * i;
                double pulse = .5 + .5 * Math.sin(time * 2 - i);
                oval(world, new Color(252, 211, 129, (int) (65 + pulse * 145)), x, y, 10, 8);
            }
        }

        double water = clear ? 614 : shot.equals("loss") || high ? 530 : 572 - progress * 25;
        var river = new Path2D.Double();
        river.moveTo(-450, water - 91);
        river.curveTo(45, water - 61, 138, water + 12, 379, water - 20);
        river.curveTo(615, water - 63, 727, water + 42, 947, water + 30);
        river.lineTo(1740, water + 165);
        river.lineTo(1740, 950);
        river.lineTo(-450, 950);
        river.closePath();
        var flow = (Graphics2D) world.create();
        flow.setColor(new Color(58, 112, 126));
        flow.fill(river);
        flow.clip(river);
        for (int i = 0; i < 61; i++) {
            double x = (GRAIN[i * 2] * 1710 + time * (52 + i % 15)) % 1710 - 140;
            double y = water - 65 + GRAIN[i * 2 + 1] * 250;
            line(flow, i % 3 == 0 ? new Color(171, 207, 198, 155) : new Color(104, 158, 165, 160),
                    2 + i % 3, x, y, x + 23 + i % 41, y - 1, x + 48 + i % 41, y + 1);
        }
        if (!clear) {
            flow.setStroke(stroke(1.2f));
            for (int i = 0; i < 26; i++) {
                double phase = (time * 2.7 + GRAIN[900 + i * 3] * 4) % 1;
                double x = GRAIN[901 + i * 3] * 1400 - 45;
                double y = water + GRAIN[902 + i * 3] * 143;
                flow.setColor(new Color(195, 220, 204, (int) (110 * (1 - phase))));
                flow.draw(new Ellipse2D.Double(x - phase * 15, y, 30 * phase, 8 * phase));
            }
        }
        flow.dispose();
        if (shot.equals("river")) {
            double drift = 222 + progress * 360;
            double floatY = water + 34 + Math.sin(time * 3) * 4;
            line(world, INK, 11, drift - 35, floatY + 7, drift + 41, floatY - 5);
            line(world, BARK, 7, drift - 35, floatY + 7, drift + 41, floatY - 5);
            line(world, BARK, 5, drift - 5, floatY + 2, drift + 10, floatY - 14);
        }
        double wobble = clear ? 0 : Math.sin(time * 3) * 3 + progress * 7;
        var rack = (Graphics2D) world.create();
        rack.rotate(Math.toRadians(wobble), 549, 575);
        line(rack, new Color(173, 156, 115), 5, 451, 571, 653, 571);
        line(rack, BARK, 9, 459, 527, 451, 611);
        line(rack, BARK, 9, 631, 514, 645, 613);
        line(rack, BARK, 10, 451, 548, 640, 534);
        if (!shot.equals("loss") && !shot.equals("morning")) {
            basket(rack, 525, 523);
            basket(rack, 591, 520);
        }
        rack.dispose();
        if (shot.equals("loss")) {
            basket(world, 572 + progress * 133, water + 38 + Math.sin(time * 4) * 7);
        }

        if (high) {
            double travel = shot.equals("slope") ? progress : 1;
            floodPerson(world, 855 + travel * 231, 523 - travel * 115, CLOAK, false, time, shot.equals("slope"));
            floodPerson(world, 925 + travel * 227, 488 - travel * 125, RUST, true, time, shot.equals("slope"));
        } else if (!shot.equals("river") && !shot.equals("loss") && !shot.equals("path")) {
            floodPerson(world, 503, 574, CLOAK, false, time, false);
            floodPerson(world, 747, 564, RUST, true, time, false);
            if (shot.equals("strap")) {
                basket(world, 674, 544);
            }
        }

        if (!clear) {
            for (int i = 0; i < 125; i++) {
                double x = GRAIN[300 + i * 2] * 1430 - 80 - (time * 90) % 80;
                double y = (GRAIN[301 + i * 2] * 760 + time * (260 + i % 17)) % 760;
                line(g, new Color(216, 229, 219, i % 5 == 0 ? 115 : 50), 1.25f,
                        x, y, x - 10 - i % 10, y + 28 + i % 15);
            }
        }
        world.dispose();
        if (shot.equals("memory")) {
            g.setColor(new Color(251, 206, 142, 42));
            g.fillRect(0, 0, 1280, 720);
        }
    }

    private static void floodPerson(Graphics2D base, double x, double y, Color coat,
                                    boolean worried, double time, boolean moving) {
        var g = (Graphics2D) base.create();
        g.translate(x, y);
        double pace = moving ? Math.sin(time * 8) * 24 : 0;
        line(g, INK, 18, -10, -67, -23 + pace / 2, -28, -26 + pace, -7);
        line(g, INK, 18, 12, -67, 23 - pace / 2, -23, 24 - pace, -7);
        boot(g, -26 + pace, -5, 1);
        boot(g, 24 - pace, -5, 1);
        tunic(g, -23, -151, coat);
        double gesture = Math.sin(time * 2.4) * 12;
        arm(g, coat, 19, -137, 46, -118, 49 + gesture, worried ? -130 : -96);
        arm(g, coat, -19, -137, -34, -103, -27, -89);
        var face = (Graphics2D) g.create();
        face.translate(worried ? 3 : -3, -175);
        face.rotate(worried ? -.12 : .08);
        head(face, worried);
        if (!worried) {
            line(face, OCHRE, 3, -30, -5, -27, 9);
            oval(face, WOOL, -30, 8, 7, 7);
        }
        face.dispose();
        g.dispose();
    }

    private static void strata(Graphics2D g, double progress) {
        g.setColor(new Color(228, 221, 199));
        g.fillRect(0, 0, 1280, 720);
        Color[] bands = {MOSS, new Color(147, 113, 85), new Color(188, 158, 112), BARK};
        for (int i = 0; i < bands.length; i++) {
            int y = 215 + i * 86;
            shape(g, bands[i], 2, p -> {
                p.moveTo(170, y); p.quadTo(514, y - 26, 1105, y + 13);
                p.lineTo(1105, y + 106); p.lineTo(170, y + 100);
            });
        }
        for (int i = 0; i < 48; i++) {
            double x = 180 + GRAIN[i * 2] * 910;
            double y = 243 + GRAIN[i * 2 + 1] * 289;
            oval(g, new Color(244, 222, 175, 110), x, y, 5, 3);
        }
        shape(g, INK, 2, p -> {
            p.moveTo(585, 471); p.lineTo(650, 450); p.lineTo(681, 485); p.lineTo(622, 501);
        });
        line(g, WOOL, 4, 602, 476, 650, 462);
        g.setColor(new Color(251, 224, 148, (int) (145 + progress * 80)));
        g.setStroke(stroke(4));
        g.draw(new Ellipse2D.Double(559, 431, 148, 83));
        g.setColor(INK);
        g.setFont(new Font("SansSerif", Font.BOLD, 33));
        g.drawString("Traces left in the ground", 169, 156);
    }

    private static void camp(Graphics2D g, double time, String action) {
        boolean glow = !action.equals("woods-dusk") && !action.equals("woods-shelter");
        shape(g, new Color(84, 61, 57), 5, p -> {
            p.moveTo(774, 557); p.quadTo(802, 477, 885, 393);
            p.quadTo(958, 459, 982, 560); p.quadTo(889, 573, 774, 557);
        });
        shape(g, new Color(133, 98, 70), 4, p -> {
            p.moveTo(885, 393); p.quadTo(965, 429, 1022, 530);
            p.lineTo(982, 560); p.quadTo(949, 470, 885, 393);
        });
        shape(g, new Color(40, 42, 49), 3, p -> {
            p.moveTo(831, 557); p.quadTo(841, 495, 881, 456);
            p.quadTo(918, 497, 926, 556); p.quadTo(880, 565, 831, 557);
        });
        for (int i = 0; i < 7; i++) {
            double x = 916 + i * 12;
            line(g, BARK, 3, 904 + i * 3, 425 + i * 8, x, 511 + i * 3);
        }
        basket(g, 586, 566);
        for (int i = 0; i < 4; i++) {
            line(g, INK, 11, 784 + i * 9, 572, 841 + i * 7, 601);
            line(g, BARK, 7, 784 + i * 9, 572, 841 + i * 7, 601);
        }
        if (glow && !action.equals("woods-embers")) {
            camper(g, 605, 551, CLOAK, 1, time);
            camper(g, 790, 554, RUST, -1, time);
        }
        if (glow) {
            double pulse = Math.sin(time * 12) * 4 + Math.sin(time * 21) * 3;
            double radius = 108 + pulse;
            g.setPaint(new RadialGradientPaint(new Point2D.Double(708, 564), (float) radius,
                    new float[]{0, 1}, new Color[]{new Color(255, 180, 87, 105), new Color(255, 180, 87, 0)}));
            g.fill(new Ellipse2D.Double(708 - radius, 564 - radius, radius * 2, radius * 2));
            for (int i = 0; i < 9; i++) {
                double a = i * Math.PI * 2 / 9;
                ellipse(g, new Color(112, 101, 90), 700 + Math.cos(a) * 53, 568 + Math.sin(a) * 17,
                        24, 13, 2);
            }
            line(g, BARK, 11, 678, 579, 739, 557);
            line(g, BARK, 11, 682, 555, 742, 579);
            flame(g, 708, 573, pulse, action.equals("woods-embers") ? .55 : 1);
            for (int i = 0; i < 12; i++) {
                double rise = (time * (23 + i) + i * 13) % 125;
                oval(g, new Color(247, 183, 91, (int) (210 - rise * 1.5)),
                        703 + Math.sin(time * 2 + i) * 18 + i, 549 - rise, 4, 4);
            }
        }
    }

    private static void camper(Graphics2D base, double x, double y, Color coat,
                               int direction, double time) {
        var g = (Graphics2D) base.create();
        g.translate(x, y);
        g.scale(direction * .76, .76);
        line(g, BARK, 20, -2, 9, 36, -4, 54, 27);
        line(g, BARK, 17, 9, 14, 31, 13, 42, 28);
        boot(g, 54, 29, 1);
        tunic(g, -27, -65, coat);
        arm(g, coat, 10, -48, 23, -19, 47, -19 + Math.sin(time * 2) * 3);
        g.translate(-1, -91);
        g.rotate(.08);
        head(g, false);
        g.dispose();
    }

    private static void flame(Graphics2D g, double x, double y, double sway, double scale) {
        Graphics2D fire = (Graphics2D) g.create();
        fire.translate(x, y);
        fire.scale(scale, scale);
        shape(fire, new Color(224, 95, 54), 0, p -> {
            p.moveTo(-31, 0); p.quadTo(-46, -31, -19, -60);
            p.quadTo(-24, -31, -6, -32); p.quadTo(9 + sway, -45, 2 + sway, -85);
            p.quadTo(47, -58, 30, -27); p.quadTo(52, -31, 34, 0);
        });
        shape(fire, new Color(255, 204, 104), 0, p -> {
            p.moveTo(-13, 0); p.quadTo(-23, -21, -2, -36);
            p.quadTo(-4, -21, 8, -21); p.quadTo(17 + sway, -30, 17 + sway, -53);
            p.quadTo(38, -23, 22, 0);
        });
        fire.dispose();
    }

    private record Camera(double x, double y, double zoom) {}

    private static void hills(Graphics2D g, BufferedImage foliage, int offset) {
        var distantHill = new Path2D.Double();
        distantHill.moveTo(-400, 391);
        distantHill.curveTo(0, 185, 208, 286, 478, 365);
        distantHill.curveTo(719, 425, 910, 180, 1660, 338);
        distantHill.lineTo(1660, 800);
        distantHill.lineTo(-400, 800);
        distantHill.closePath();
        g.setColor(new Color(163, 171, 126));
        g.fill(distantHill);
        if (foliage != null) {
            var distance = (Graphics2D) g.create();
            distance.clip(distantHill);
            distance.setComposite(AlphaComposite.SrcOver.derive(.24f));
            distance.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            distance.drawImage(foliage, -240 + offset, 270, 1730, 208, null);
            distance.dispose();
        }
        shape(g, MOSS, 0, p -> {
            p.moveTo(-400, 457); p.curveTo(75, 321, 251, 353, 530, 427);
            p.curveTo(830, 509, 1045, 292, 1660, 401); p.lineTo(1660, 800); p.lineTo(-400, 800);
        });
        shape(g, new Color(223, 181, 100), 0, p -> {
            p.moveTo(-400, 505); p.curveTo(96, 420, 312, 414, 554, 464);
            p.curveTo(875, 535, 1030, 432, 1660, 450); p.lineTo(1660, 900); p.lineTo(-400, 900);
        });
        shape(g, new Color(243, 205, 131), 0, p -> {
            p.moveTo(108, 800); p.curveTo(343, 632, 733, 581, 1280, 490);
            p.curveTo(913, 599, 575, 709, 583, 820); p.lineTo(108, 820);
        });
    }

    private static void tree(Graphics2D base, double x, double y, double scale, Color leaves) {
        var g = (Graphics2D) base.create();
        g.translate(x, y);
        g.scale(scale, scale);
        shape(g, BARK, 3, p -> {
            p.moveTo(-36, 1); p.quadTo(-14, -43, -17, -161); p.lineTo(-65, -238);
            p.lineTo(-47, -248); p.lineTo(-5, -198); p.lineTo(13, -285); p.lineTo(31, -277);
            p.lineTo(28, -198); p.lineTo(80, -242); p.lineTo(94, -231);
            p.lineTo(34, -151); p.quadTo(29, -39, 52, 1); p.quadTo(2, -17, -36, 1);
        });
        line(g, new Color(166, 116, 71), 4, 4, -122, -2, -19);
        line(g, INK, 2, 19, -104, 14, -60);
        shape(g, leaves, 3, p -> {
            p.moveTo(-117, -229); p.curveTo(-173, -225, -171, -273, -137, -280);
            p.curveTo(-172, -312, -105, -345, -76, -327);
            p.curveTo(-76, -376, -12, -380, 9, -349);
            p.curveTo(33, -388, 88, -369, 94, -337);
            p.curveTo(152, -352, 172, -308, 148, -286);
            p.curveTo(189, -251, 141, -221, 104, -228);
            p.curveTo(91, -192, 51, -200, 43, -223);
            p.curveTo(18, -191, -21, -207, -33, -228);
            p.curveTo(-57, -199, -96, -201, -117, -229);
        });
        for (int i = 0; i < 17; i++) {
            leaf(g, -110 + GRAIN[200 + i * 2] * 220, -334 + GRAIN[201 + i * 2] * 99,
                    GRAIN[i] * 4, new Color(255, 218, 135, 110));
        }
        g.dispose();
    }

    private static void berryBush(Graphics2D g, double x, double y, double reach) {
        oval(g, new Color(82, 87, 48, 65), x - 91, y + 13, 186, 24);
        shape(g, PINE, 3, p -> {
            p.moveTo(x - 91, y + 19); p.quadTo(x - 115, y - 16, x - 72, y - 20);
            p.quadTo(x - 77, y - 55, x - 36, y - 49);
            p.quadTo(x - 25, y - 86, x + 2, y - 52);
            p.quadTo(x + 39, y - 82, x + 50, y - 47);
            p.quadTo(x + 96, y - 53, x + 85, y - 18);
            p.quadTo(x + 122, y - 12, x + 96, y + 17);
            p.quadTo(x + 22, y + 32, x - 91, y + 19);
        });
        for (int i = 0; i < 23; i++) {
            double lx = x - 72 + GRAIN[400 + i * 2] * 147;
            double ly = y - 36 + GRAIN[401 + i * 2] * 49;
            leaf(g, lx, ly, GRAIN[i] * 6, MOSS);
            if (i % 3 == 0 && (i != 0 || reach < .6)) berry(g, lx + 3, ly + 1);
        }
    }

    private static void picker(Graphics2D g, double x, double y, double reach, boolean returning) {
        oval(g, new Color(82, 87, 48, 62), x - 43, y - 9, 138, 19);
        boot(g, x + 30, y - 5, 1);
        boot(g, x - 41, y, -1);
        line(g, BARK, 18, x + 15, y - 58, x + 33, y - 12);
        line(g, BARK, 18, x + 17, y - 56, x - 12, y - 42, x - 38, y - 6);
        tunic(g, x - 40, y - 149, CLOAK);
        var face = (Graphics2D) g.create();
        face.translate(x - 38 - reach * 9, y - 173 + reach * 6);
        face.rotate(-.24 - reach * .08);
        head(face, false);
        face.dispose();

        double handX = x + 39 - reach * 149;
        double handY = y - 76 + reach * 21 - 25 * Math.sin(Math.PI * reach);
        arm(g, CLOAK, x - 33, y - 129, x - 43, y - 94, handX, handY);
        if (returning && reach > .05) berry(g, handX - 5, handY + 7);
        arm(g, CLOAK, x + 4, y - 124, x + 45, y - 110, x + 45, y - 89);
        basket(g, x + 46, y - 59);
    }

    private static void carrier(Graphics2D g, double x, double y, double walk) {
        double bob = 6 * Math.abs(walk);
        oval(g, new Color(82, 87, 48, 65), x - 73, y - 4, 146, 18);
        double stride = walk * 36;
        double leftLift = Math.max(0, walk) * 16;
        double rightLift = Math.max(0, -walk) * 16;
        line(g, BARK, 18, x - 13, y - 69 - bob, x - 22 + stride / 2, y - 40,
                x - 20 + stride, y - 9 - leftLift);
        line(g, BARK, 18, x + 14, y - 69 - bob, x + 19 - stride / 2, y - 38,
                x + 20 - stride, y - 9 - rightLift);
        boot(g, x - 20 + stride, y - 6 - leftLift, 1);
        boot(g, x + 20 - stride, y - 6 - rightLift, 1);
        for (int i = 0; i < 6; i++) {
            double sx = x - 64 - i * 5, sy = y - 104 - bob + i * 2;
            double ex = sx + 25 + i * 7, ey = sy - 110 - i * 7;
            line(g, INK, 12, sx, sy, ex, ey);
            line(g, BARK, 8, sx, sy, ex, ey);
            line(g, BARK, 6, (sx + ex) / 2, (sy + ey) / 2, ex - 16, ey + 14);
        }
        tunic(g, x - 21, y - 157 - bob, RUST);
        line(g, WOOL, 6, x - 77, y - 154 - bob, x - 8, y - 123 - bob, x + 41, y - 121 - bob);
        arm(g, RUST, x + 23, y - 140 - bob, x + 44, y - 112 - bob, x + 28, y - 125 - bob);
        var face = (Graphics2D) g.create();
        face.translate(x + 20, y - 183 - bob);
        face.rotate(.12);
        head(face, true);
        face.dispose();
    }

    private static void tunic(Graphics2D g, double x, double y, Color color) {
        shape(g, color, 3, p -> {
            p.moveTo(x, y); p.quadTo(x + 22, y - 12, x + 46, y + 5);
            p.lineTo(x + 60, y + 72); p.lineTo(x + 47, y + 70); p.lineTo(x + 40, y + 82);
            p.lineTo(x + 27, y + 74); p.lineTo(x + 14, y + 80); p.lineTo(x + 4, y + 71);
            p.lineTo(x - 9, y + 73); p.lineTo(x - 2, y + 32);
        });
        line(g, WOOL, 7, x + 3, y + 4, x + 21, y + 19, x + 41, y + 7);
        line(g, INK, 4, x - 2, y + 45, x + 51, y + 48);
        oval(g, OCHRE, x + 30, y + 43, 12, 11);
    }

    private static void head(Graphics2D g, boolean effort) {
        ellipse(g, SKIN, -27, -34, 56, 62, 3);
        ellipse(g, SKIN, -33, -10, 15, 19, 2);
        shape(g, INK, 2, p -> {
            p.moveTo(-29, -11); p.quadTo(-48, -40, -24, -44);
            p.quadTo(-14, -60, 3, -50); p.quadTo(21, -62, 31, -44);
            p.quadTo(48, -30, 28, -18); p.lineTo(24, -30);
            p.quadTo(7, -18, 3, -28); p.quadTo(-8, -19, -16, -23); p.lineTo(-21, -10);
        });
        line(g, INK, 2, -3, -11, 5, effort ? -16 : -13);
        line(g, INK, 2, 17, effort ? -15 : -13, 22, -11);
        oval(g, INK, 1, -8, 4, 7);
        oval(g, INK, 19, -8, 4, 7);
        line(g, RUST, 2, 13, -4, 16, 3, 11, 4);
        line(g, INK, 2, 6, 14, 12, effort ? 10 : 16, 19, 13);
    }

    private static void basket(Graphics2D g, double x, double y) {
        g.setColor(INK);
        g.setStroke(stroke(4));
        g.draw(new Arc2D.Double(x - 25, y - 42, 50, 49, 0, 180, Arc2D.OPEN));
        shape(g, OCHRE, 3, p -> {
            p.moveTo(x - 33, y - 13); p.quadTo(x, y - 7, x + 33, y - 13);
            p.quadTo(x + 28, y + 26, x, y + 25); p.quadTo(x - 28, y + 26, x - 33, y - 13);
        });
        for (int i = -2; i <= 2; i++) line(g, BARK, 1.4f, x + i * 10, y - 6, x + i * 7, y + 19);
        line(g, BARK, 1.5f, x - 27, y + 1, x, y + 5, x + 27, y + 1);
        line(g, BARK, 1.5f, x - 22, y + 12, x, y + 16, x + 22, y + 12);
        for (int i = -2; i <= 2; i++) berry(g, x + i * 9, y - 12 - Math.abs(i));
    }

    private static void berry(Graphics2D g, double x, double y) {
        ellipse(g, RUST, x - 4, y - 4, 8, 8, 1.2f);
        oval(g, WOOL, x - 2, y - 2, 2, 2);
    }

    private static void arm(Graphics2D g, Color sleeve, double x, double y,
                            double elbowX, double elbowY, double handX, double handY) {
        line(g, INK, 13, x, y, elbowX, elbowY, handX, handY);
        line(g, sleeve, 8, x, y, elbowX, elbowY, handX, handY);
        ellipse(g, SKIN, handX - 6, handY - 6, 12, 12, 2);
    }

    private static void boot(Graphics2D g, double x, double y, int facing) {
        line(g, INK, 15, x, y - 10, x, y, x + facing * 16, y);
        line(g, BARK, 9, x, y - 10, x, y, x + facing * 16, y);
    }

    private static void leaf(Graphics2D g, double x, double y, double angle, Color color) {
        var leaf = new Ellipse2D.Double(-7, -2.5, 14, 5);
        var transform = AffineTransform.getTranslateInstance(x, y);
        transform.rotate(angle);
        g.setColor(color);
        g.fill(transform.createTransformedShape(leaf));
    }

    private static void oval(Graphics2D g, Color color, double x, double y, double w, double h) {
        g.setColor(color);
        g.fill(new Ellipse2D.Double(x, y, w, h));
    }

    private static void ellipse(Graphics2D g, Color color, double x, double y, double w, double h, float outline) {
        var ellipse = new Ellipse2D.Double(x, y, w, h);
        g.setColor(color);
        g.fill(ellipse);
        g.setColor(INK);
        g.setStroke(stroke(outline));
        g.draw(ellipse);
    }

    private static void shape(Graphics2D g, Color color, float outline, java.util.function.Consumer<Path2D.Double> draw) {
        var path = new Path2D.Double();
        draw.accept(path);
        path.closePath();
        g.setColor(color);
        g.fill(path);
        if (outline > 0) {
            g.setColor(INK);
            g.setStroke(stroke(outline));
            g.draw(path);
        }
    }

    private static BasicStroke stroke(float width) {
        return new BasicStroke(width, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND);
    }

    private static void line(Graphics2D g, Color color, float width, double... points) {
        var path = new Path2D.Double();
        path.moveTo(points[0], points[1]);
        for (int i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
        g.setColor(color);
        g.setStroke(stroke(width));
        g.draw(path);
    }
}
