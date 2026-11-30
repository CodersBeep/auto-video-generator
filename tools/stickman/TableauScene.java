import java.awt.*;
import java.awt.geom.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Full-frame scene shots that show the topic itself: one to three subjects (icons or costumed characters)
 * in the scene's setting, without the presenters. Records come from graphics.build_tableau.
 */
final class TableauScene {
    static final Set<String> TYPES = Set.of("wide", "focus", "reveal", "journey");
    private static final double FEET = 610;

    private TableauScene() { }

    /** A thing to draw: an icon name, or a character look, with an optional on-screen name. */
    record Subject(String name, String icon, PersonArt.Look look) {
        void draw(Graphics2D g, double size, String pose, int facing, double time) {
            if (look != null) {
                Graphics2D person = (Graphics2D) g.create();
                person.scale(size / 300, size / 300);
                PersonArt.draw(person, look, pose, facing, time);
                person.dispose();
            } else {
                Graphics2D art = (Graphics2D) g.create();
                art.translate(0, -size / 2);
                IconArt.get(icon).drawAnimated(art, size, time);
                art.dispose();
            }
        }
    }

    record Tableau(String type, List<Subject> subjects) {
        static Tableau fromJson(Map<?, ?> json) {
            String type = (String) json.get("type");
            if (!TYPES.contains(type)) throw new IllegalArgumentException("Unknown scene shot " + type);
            List<Subject> subjects = new ArrayList<>();
            for (Object row : (List<?>) json.get("subjects")) {
                var subject = (Map<?, ?>) row;
                String icon = (String) subject.get("icon");
                PersonArt.Look look = subject.get("look") instanceof Map<?, ?> m ? PersonArt.Look.fromJson(m) : null;
                if (look == null) IconArt.get(icon);
                subjects.add(new Subject((String) subject.get("name"), icon, look));
            }
            if (subjects.isEmpty() || subjects.size() > 3) throw new IllegalArgumentException("A scene shows 1-3 subjects");
            return new Tableau(type, subjects);
        }
    }

    static void draw(Graphics2D screen, StoryboardScene scene, Tableau tableau, double t, double p) {
        double e = p * p * (3 - 2 * p);
        boolean push = tableau.type().equals("focus") || scene.move().equals("push");
        double pan = scene.move().equals("pan") || tableau.type().equals("wide") ? 36 * (e - .5) : 0;
        Graphics2D bg = (Graphics2D) screen.create();
        bg.translate(pan * .4, 0);
        scene.backdrop(bg, t);
        bg.dispose();
        Graphics2D g = (Graphics2D) screen.create();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        double zoom = push ? 1 + .07 * e : 1;
        g.translate(640, 400);
        g.scale(zoom, zoom);
        g.translate(-640 + pan, -400);
        List<Subject> subjects = tableau.subjects();
        int n = subjects.size();
        switch (tableau.type()) {
            case "focus" -> {
                for (int i = 1; i < n; i++) place(g, subjects.get(i), i == 1 ? 190 : 1090, 170, "idle", i == 1 ? 1 : -1, t, .5 + i * .3);
                place(g, subjects.get(0), 640, 420, "point", 1, t, .1);
            }
            case "reveal" -> {
                Subject source = subjects.get(0);
                place(g, source, n == 1 ? 640 : 470, 300, "surprised", 1, t, .1);
                for (int i = 1; i < n; i++) {
                    double k = reveal(t, .9 + (i - 1) * .35, .8);
                    if (k <= 0) continue;
                    double fromX = 470, toX = n == 2 ? 860 : 780 + (i - 1) * 260, lift = Math.sin(Math.PI * k) * 120;
                    Graphics2D burst = (Graphics2D) g.create();
                    burst.setComposite(AlphaComposite.SrcOver.derive((float) Math.min(1, k * 2)));
                    double x = fromX + (toX - fromX) * ease(k), size = 90 + 150 * ease(k);
                    burst.translate(x, FEET - lift);
                    subjects.get(i).draw(burst, size, "cheer", -1, t);
                    burst.dispose();
                    if (k < 1) sparks(g, fromX, FEET - 140, k);
                    tag(g, subjects.get(i), x, FEET + 34, k);
                }
            }
            case "journey" -> {
                for (int i = 1; i < n; i++) place(g, subjects.get(i), i == 1 ? 520 : 900, 200, "idle", -1, t, .3 + i * .3);
                double x = 140 + 1000 * e;
                Graphics2D traveller = (Graphics2D) g.create();
                traveller.translate(x, FEET - (subjects.get(0).look() == null ? 30 + 10 * Math.sin(t * 3) : 0));
                subjects.get(0).draw(traveller, 260, "walk", 1, t);
                traveller.dispose();
                tag(g, subjects.get(0), x, FEET + 34, 1);
            }
            default -> {
                double size = n == 1 ? 340 : n == 2 ? 290 : 250;
                for (int i = 0; i < n; i++) {
                    double x = n == 1 ? 640 : 360 + i * 560.0 / (n - 1);
                    String pose = subjects.get(i).look() != null && i == 0 ? "point" : "idle";
                    place(g, subjects.get(i), x, size, pose, x < 640 ? 1 : -1, t, .15 + i * .3);
                }
            }
        }
        g.dispose();
    }

    private static void place(Graphics2D g, Subject subject, double x, double size, String pose, int facing,
                              double t, double start) {
        double k = reveal(t, start, .45);
        if (k <= 0) return;
        Graphics2D at = (Graphics2D) g.create();
        at.setComposite(AlphaComposite.SrcOver.derive((float) Math.min(1, k * 1.8)));
        at.translate(x, FEET + 24 * (1 - ease(k)));
        subject.draw(at, size, pose, facing, t - start);
        at.dispose();
        tag(g, subject, x, FEET + 34, k);
    }

    private static void tag(Graphics2D g, Subject subject, double x, double y, double k) {
        if (subject.name() == null || subject.name().isEmpty() || k <= .3) return;
        Graphics2D pill = (Graphics2D) g.create();
        pill.setComposite(AlphaComposite.SrcOver.derive((float) Math.min(1, (k - .3) * 2)));
        pill.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 26));
        int w = pill.getFontMetrics().stringWidth(subject.name()) + 30;
        int left = (int) Math.max(16, Math.min(1264 - w, x - w / 2.0));
        StoryboardScene.box(pill, StoryboardScene.INK, left, (int) y, w, 44, 22);
        pill.setColor(StoryboardScene.PAPER);
        pill.drawString(subject.name(), left + 15, (int) y + 31);
        pill.dispose();
    }

    private static void sparks(Graphics2D g, double x, double y, double k) {
        for (int i = 0; i < 10; i++) {
            double a = i * Math.PI / 5, r1 = 40 + 120 * k, r2 = r1 + 30;
            g.setColor(new Color(StoryboardScene.GOLD.getRed(), StoryboardScene.GOLD.getGreen(),
                    StoryboardScene.GOLD.getBlue(), (int) (220 * (1 - k))));
            g.setStroke(new BasicStroke(6, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
            g.draw(new Line2D.Double(x + r1 * Math.cos(a), y + r1 * Math.sin(a), x + r2 * Math.cos(a), y + r2 * Math.sin(a)));
        }
    }

    private static double reveal(double t, double start, double duration) {
        return Math.max(0, Math.min(1, (t - start) / duration));
    }

    private static double ease(double x) {
        return x * x * (3 - 2 * x);
    }
}
