import java.awt.*;
import java.awt.geom.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Full-frame animated infographics in the 1280 x 720 storyboard design space; records come from graphics.py. */
final class InfographicScene {
    static final Set<String> TYPES = Set.of("timeline", "bars", "steps", "compare", "map", "stat");
    private static final Color INK = StoryboardScene.INK, PAPER = StoryboardScene.PAPER, TEAL = StoryboardScene.TEAL,
            RED = StoryboardScene.RED, GOLD = StoryboardScene.GOLD, SLATE = new Color(86, 112, 150),
            CARD = new Color(255, 250, 240), LAND = new Color(231, 222, 201), BORDER = new Color(170, 156, 132),
            SEA = new Color(183, 211, 221);
    private static final Color[] SERIES = {TEAL, GOLD, RED, SLATE, INK};
    private static final Pattern NUMBER = Pattern.compile("^(\\D*?)(\\d[\\d,]*(?:\\.\\d+)?)(.*)$");

    private InfographicScene() { }

    record Item(String label, String value, String icon) { }

    record Country(String name, boolean highlight, Path2D outline, Rectangle2D focus) { }

    record Graphic(String type, List<Item> items, List<Country> countries) {
        static Graphic fromJson(Map<?, ?> json) {
            String type = (String) json.get("type");
            if (!TYPES.contains(type)) throw new IllegalArgumentException("Unknown graphic " + type);
            List<Item> items = new ArrayList<>();
            for (Object row : (List<?>) json.get("items")) {
                var item = (Map<?, ?>) row;
                String icon = (String) item.get("icon");
                if (!icon.isEmpty()) IconArt.get(icon);
                items.add(new Item((String) item.get("label"), (String) item.get("value"), icon));
            }
            List<Country> countries = new ArrayList<>();
            if (json.get("countries") instanceof List<?> list) {
                for (Object row : list) {
                    var country = (Map<?, ?>) row;
                    Path2D outline = new Path2D.Double();
                    Rectangle2D largest = null;
                    double largestArea = -1;
                    for (Object ringRow : (List<?>) country.get("rings")) {
                        Path2D ring = new Path2D.Double();
                        boolean first = true;
                        for (Object point : (List<?>) ringRow) {
                            var xy = (List<?>) point;
                            double lon = (Double) xy.get(0), lat = (Double) xy.get(1);
                            if (first) ring.moveTo(lon, lat);
                            else ring.lineTo(lon, lat);
                            first = false;
                        }
                        ring.closePath();
                        outline.append(ring, false);
                        Rectangle2D bounds = ring.getBounds2D();
                        double area = bounds.getWidth() * bounds.getHeight();
                        if (area > largestArea) {
                            largestArea = area;
                            largest = bounds;
                        }
                    }
                    countries.add(new Country((String) country.get("name"), Boolean.TRUE.equals(country.get("highlight")),
                            outline, largest));
                }
            }
            return new Graphic(type, items, countries);
        }
    }

    static void draw(Graphics2D screen, Graphic graphic, String heading, String light, double t) {
        Graphics2D g = (Graphics2D) screen.create();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        if (graphic.type().equals("map")) {
            map(g, graphic, t);
        } else {
            backdrop(g, light);
            switch (graphic.type()) {
                case "timeline" -> timeline(g, graphic.items(), t);
                case "bars" -> bars(g, graphic.items(), t);
                case "steps" -> steps(g, graphic.items(), t);
                case "compare" -> compare(g, graphic.items(), t);
                case "stat" -> stat(g, graphic.items().get(0), t, heading.isEmpty());
                default -> throw new IllegalArgumentException("Unknown graphic " + graphic.type());
            }
        }
        heading(g, heading, t, graphic.type().equals("map"));
        g.dispose();
    }

    private static void backdrop(Graphics2D g, String light) {
        Color tint = switch (light) {
            case "amber" -> new Color(246, 214, 170);
            case "blue" -> new Color(205, 219, 232);
            default -> new Color(214, 232, 224);
        };
        g.setPaint(new GradientPaint(0, 0, PAPER, 1280, 720, tint));
        g.fillRect(-10, -10, 1300, 740);
        g.setColor(new Color(43, 55, 59, 18));
        for (int x = 20; x < 1280; x += 40) for (int y = 20; y < 720; y += 40) g.fillOval(x, y, 4, 4);
    }

    private static void heading(Graphics2D g, String heading, double t, boolean onMap) {
        if (heading.isEmpty()) return;
        double k = ease(reveal(t, 0, .35));
        Graphics2D h = (Graphics2D) g.create();
        h.translate(-40 * (1 - k), 0);
        h.setComposite(AlphaComposite.SrcOver.derive((float) k));
        h.setFont(bold(40));
        int width = h.getFontMetrics().stringWidth(heading);
        if (onMap) StoryboardScene.box(h, new Color(251, 235, 201, 235), 54, 38, width + 66, 70, 18);
        StoryboardScene.box(h, GOLD, 70, 50, 12, 46, 6);
        h.setColor(INK);
        h.drawString(heading, 98, 88);
        h.dispose();
    }

    private static void timeline(Graphics2D g, List<Item> items, double t) {
        int n = items.size(), lineY = 410, left = 170, right = 1110;
        double spacing = (right - left) / (double) (n - 1);
        StoryboardScene.stroke(g, new Color(43, 55, 59, 50), 6, left - 40, lineY, right + 40, lineY);
        double reached = left;
        for (int i = 0; i < n; i++) {
            double start = .25 + i * .5;
            double x = left + i * spacing;
            if (t >= start - .5) reached = i == 0 ? x : x - spacing + spacing * ease(reveal(t, start - .5, .5));
        }
        StoryboardScene.stroke(g, TEAL, 8, left, lineY, (int) Math.round(reached), lineY);
        g.setColor(GOLD);
        g.fill(new Ellipse2D.Double(reached - 9, lineY - 9, 18, 18));
        for (int i = 0; i < n; i++) {
            double k = reveal(t, .25 + i * .5, .35);
            if (k <= 0) continue;
            double x = left + i * spacing, pop = backOut(k);
            Graphics2D node = (Graphics2D) g.create();
            node.setComposite(AlphaComposite.SrcOver.derive((float) Math.min(1, k * 1.6)));
            node.setColor(TEAL);
            node.fill(new Ellipse2D.Double(x - 22 * pop, lineY - 22 * pop, 44 * pop, 44 * pop));
            node.setColor(PAPER);
            node.fill(new Ellipse2D.Double(x - 9 * pop, lineY - 9 * pop, 18 * pop, 18 * pop));
            node.setFont(bold(38));
            node.setColor(INK);
            centered(node, items.get(i).label(), x, lineY - 50);
            node.setFont(plain(27));
            List<String> lines = wrap(node.getFontMetrics(), items.get(i).value(), (int) Math.min(260, spacing - 18), 3);
            for (int j = 0; j < lines.size(); j++) centered(node, lines.get(j), x, lineY + 70 + 33 * j);
            node.dispose();
        }
    }

    private static void bars(Graphics2D g, List<Item> items, double t) {
        int n = items.size();
        double max = items.stream().mapToDouble(item -> numeric(item.value())).max().orElse(1);
        int h = (int) Math.min(72, 400.0 / n - 22), gap = 24, total = n * h + (n - 1) * gap;
        int top = 150 + (540 - total) / 2, barX = 440, barMax = 620;
        for (int i = 0; i < n; i++) {
            Item item = items.get(i);
            double grow = ease(reveal(t, .2 + i * .18, .9));
            int y = top + i * (h + gap);
            g.setFont(bold(30));
            g.setColor(INK);
            FontMetrics fm = g.getFontMetrics();
            g.drawString(item.label(), barX - 28 - fm.stringWidth(item.label()), y + h / 2 + fm.getAscent() / 2 - 4);
            StoryboardScene.box(g, new Color(43, 55, 59, 26), barX, y, barMax, h, 18);
            double share = max <= 0 ? 0 : numeric(item.value()) / max;
            int width = (int) Math.round(barMax * share * grow);
            if (width > 0) StoryboardScene.box(g, SERIES[i % SERIES.length], barX, y, Math.max(width, 18), h, 18);
            if (grow > 0) {
                g.setColor(INK);
                g.setFont(bold(30));
                String shown = countUp(item.value(), grow);
                int textX = barX + width + 16;
                if (textX + g.getFontMetrics().stringWidth(shown) > 1240) {
                    textX = barX + width - 16 - g.getFontMetrics().stringWidth(shown);
                    g.setColor(PAPER);
                }
                g.drawString(shown, textX, y + h / 2 + g.getFontMetrics().getAscent() / 2 - 4);
            }
        }
    }

    private static void steps(Graphics2D g, List<Item> items, double t) {
        int n = items.size(), gap = 72;
        int width = Math.min(290, (1120 - gap * (n - 1)) / n), height = 340, y = 215;
        int x0 = (1280 - (n * width + (n - 1) * gap)) / 2;
        for (int i = 0; i < n; i++) {
            double start = .2 + i * .55, k = ease(reveal(t, start, .4));
            if (k <= 0) continue;
            int x = x0 + i * (width + gap);
            if (i > 0) {
                double arrow = ease(reveal(t, start - .2, .3));
                int from = x - gap + 14, to = (int) (from + (gap - 28) * arrow), mid = y + height / 2;
                StoryboardScene.stroke(g, INK, 6, from, mid, to, mid);
                if (arrow > .9) StoryboardScene.stroke(g, INK, 6, to - 14, mid - 12, to, mid, to - 14, mid + 12);
            }
            Graphics2D card = (Graphics2D) g.create();
            card.translate(0, 40 * (1 - k));
            card.setComposite(AlphaComposite.SrcOver.derive((float) k));
            StoryboardScene.box(card, INK, x - 4, y - 4, width + 8, height + 8, 34);
            StoryboardScene.box(card, CARD, x, y, width, height, 30);
            card.setColor(GOLD);
            card.fill(new Ellipse2D.Double(x + 18, y + 18, 54, 54));
            card.setColor(INK);
            card.setFont(bold(28));
            centered(card, Integer.toString(i + 1), x + 45, y + 55);
            Item item = items.get(i);
            Graphics2D art = (Graphics2D) card.create();
            art.translate(x + width / 2.0, y + 150);
            badge(art, item, 140, t - start, TEAL, PAPER);
            art.dispose();
            card.setColor(INK);
            card.setFont(bold(29));
            List<String> lines = wrap(card.getFontMetrics(), item.label(), width - 36, 3);
            for (int j = 0; j < lines.size(); j++) centered(card, lines.get(j), x + width / 2.0, y + 270 + 34 * j);
            card.dispose();
        }
    }

    private static void compare(Graphics2D g, List<Item> items, double t) {
        for (int i = 0; i < 2; i++) {
            double start = .15 + i * .45, k = ease(reveal(t, start, .45));
            if (k <= 0) continue;
            int x = i == 0 ? 80 : 680, y = 150, w = 520, h = 490;
            Graphics2D panel = (Graphics2D) g.create();
            panel.translate((i == 0 ? -60 : 60) * (1 - k), 0);
            panel.setComposite(AlphaComposite.SrcOver.derive((float) k));
            StoryboardScene.box(panel, i == 0 ? INK : TEAL, x, y, w, h, 32);
            Item item = items.get(i);
            Graphics2D art = (Graphics2D) panel.create();
            art.translate(x + w / 2.0, y + 125);
            badge(art, item, 150, t - start, i == 0 ? TEAL : INK, PAPER);
            art.dispose();
            panel.setColor(PAPER);
            panel.setFont(fitted(panel, item.label(), 48, w - 60, true));
            centered(panel, item.label(), x + w / 2.0, y + 275);
            panel.setFont(plain(30));
            List<String> lines = wrap(panel.getFontMetrics(), item.value(), w - 80, 4);
            for (int j = 0; j < lines.size(); j++) centered(panel, lines.get(j), x + w / 2.0, y + 330 + 36 * j);
            panel.dispose();
        }
        double vs = reveal(t, 1.05, .35);
        if (vs > 0) {
            double pop = backOut(vs);
            g.setColor(GOLD);
            g.fill(new Ellipse2D.Double(640 - 56 * pop, 395 - 56 * pop, 112 * pop, 112 * pop));
            g.setColor(INK);
            g.setFont(bold((float) (40 * pop)));
            centered(g, "VS", 640, 395 + 14 * pop);
        }
    }

    private static void stat(Graphics2D g, Item item, double t, boolean roomy) {
        boolean icon = !item.icon().isEmpty();
        int numberY = icon ? 470 : (roomy ? 400 : 430);
        if (icon) {
            Graphics2D art = (Graphics2D) g.create();
            art.translate(640, 255);
            IconArt.get(item.icon()).drawAnimated(art, 170, t);
            art.dispose();
        }
        double k = ease(reveal(t, .15, 1.3));
        String shown = countUp(item.label(), k);
        g.setFont(fitted(g, item.label(), 150, 1100, true));
        g.setColor(INK);
        centered(g, shown, 640, numberY);
        int underline = (int) (360 * ease(reveal(t, .5, .6)));
        StoryboardScene.box(g, GOLD, 640 - underline / 2, numberY + 22, underline, 12, 6);
        double caption = reveal(t, .55, .4);
        if (caption > 0) {
            Graphics2D c = (Graphics2D) g.create();
            c.setComposite(AlphaComposite.SrcOver.derive((float) caption));
            c.setFont(plain(40));
            c.setColor(INK);
            List<String> lines = wrap(c.getFontMetrics(), item.value(), 980, 2);
            for (int j = 0; j < lines.size(); j++) centered(c, lines.get(j), 640, numberY + 98 + 46 * j);
            c.dispose();
        }
    }

    private static void map(Graphics2D g, Graphic graphic, double t) {
        g.setColor(SEA);
        g.fillRect(-10, -10, 1300, 740);
        Rectangle2D target = null;
        for (Country country : graphic.countries()) {
            if (!country.highlight() || country.focus() == null) continue;
            if (target == null) target = (Rectangle2D) country.focus().clone();
            else target.add(country.focus());
        }
        double worldLon = 10, worldLat = 18, worldK = 1280 / (360 * Math.cos(Math.toRadians(worldLat)));
        double lon = worldLon, lat = worldLat, k = worldK;
        if (target != null) {
            double width = Math.max(target.getWidth() * 1.7, 30), height = Math.max(target.getHeight() * 1.7, 17);
            double targetLat = Math.max(-60, Math.min(75, target.getCenterY()));
            double targetK = Math.min(1180 / (width * Math.cos(Math.toRadians(targetLat))), 520 / height);
            double z = ease(reveal(t, .25, 1.6));
            lon = worldLon + (target.getCenterX() - worldLon) * z;
            lat = worldLat + (targetLat - worldLat) * z;
            k = Math.exp(Math.log(worldK) + (Math.log(Math.max(targetK, worldK)) - Math.log(worldK)) * z);
        }
        double cos = Math.cos(Math.toRadians(lat));
        AffineTransform view = new AffineTransform(k * cos, 0, 0, -k, 640 - lon * k * cos, 395 + lat * k);
        BasicStroke border = new BasicStroke(1.3f, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND);
        double glow = ease(reveal(t, .9, .6)), pulse = .65 + .35 * Math.sin(t * 4);
        for (Country country : graphic.countries()) {
            Shape shape = view.createTransformedShape(country.outline());
            if (!shape.intersects(-20, -20, 1320, 760)) continue;
            g.setColor(country.highlight() ? mix(LAND, GOLD, glow) : LAND);
            g.fill(shape);
            g.setStroke(border);
            g.setColor(BORDER);
            g.draw(shape);
        }
        for (Country country : graphic.countries()) {
            if (!country.highlight()) continue;
            Shape shape = view.createTransformedShape(country.outline());
            g.setStroke(new BasicStroke(3.5f, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
            g.setColor(new Color(RED.getRed(), RED.getGreen(), RED.getBlue(), (int) (255 * glow * pulse)));
            g.draw(shape);
        }
        double labels = reveal(t, 1.4, .4);
        if (labels <= 0) return;
        g.setFont(bold(26));
        for (Country country : graphic.countries()) {
            if (!country.highlight() || country.focus() == null) continue;
            Point2D at = view.transform(new Point2D.Double(country.focus().getCenterX(), country.focus().getCenterY()), null);
            int w = g.getFontMetrics().stringWidth(country.name()) + 30;
            int x = (int) Math.max(20, Math.min(1260 - w, at.getX() - w / 2.0)), y = (int) Math.max(130, Math.min(660, at.getY() - 24));
            Graphics2D pill = (Graphics2D) g.create();
            pill.setComposite(AlphaComposite.SrcOver.derive((float) labels));
            StoryboardScene.box(pill, INK, x, y, w, 46, 23);
            pill.setColor(PAPER);
            pill.drawString(country.name(), x + 15, y + 32);
            pill.dispose();
        }
    }

    /** The item's icon, or a lettered disc when the library had nothing that fits. */
    private static void badge(Graphics2D g, Item item, double size, double time, Color fill, Color text) {
        if (!item.icon().isEmpty()) {
            IconArt.get(item.icon()).drawAnimated(g, size, time);
            return;
        }
        double pop = backOut(reveal(time, 0, .42)), r = size * .42 * pop;
        g.setColor(fill);
        g.fill(new Ellipse2D.Double(-r, -r, 2 * r, 2 * r));
        g.setColor(text);
        g.setFont(bold((float) (r * 1.1)));
        String initial = item.label().isEmpty() ? "?" : item.label().substring(0, 1).toUpperCase(java.util.Locale.ROOT);
        centered(g, initial, 0, r * .38);
    }

    static double numeric(String value) {
        Matcher m = NUMBER.matcher(value.trim());
        return m.matches() ? Double.parseDouble(m.group(2).replace(",", "")) : 0;
    }

    /** Shows a value counting up from zero while keeping its prefix, suffix, decimals and thousands separators. */
    static String countUp(String value, double progress) {
        Matcher m = NUMBER.matcher(value.trim());
        if (!m.matches() || progress >= 1) return value;
        String digits = m.group(2);
        int decimals = digits.contains(".") ? digits.length() - digits.indexOf('.') - 1 : 0;
        double shown = Double.parseDouble(digits.replace(",", "")) * progress;
        String pattern = (digits.contains(",") ? "%,." : "%.") + decimals + "f";
        return m.group(1) + String.format(java.util.Locale.ROOT, pattern, shown) + m.group(3);
    }

    private static double reveal(double t, double start, double duration) {
        return Math.max(0, Math.min(1, (t - start) / duration));
    }

    private static double ease(double x) {
        return x * x * (3 - 2 * x);
    }

    private static double backOut(double x) {
        double s = 1.7;
        return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
    }

    private static Color mix(Color a, Color b, double k) {
        return new Color((int) (a.getRed() + (b.getRed() - a.getRed()) * k), (int) (a.getGreen() + (b.getGreen() - a.getGreen()) * k),
                (int) (a.getBlue() + (b.getBlue() - a.getBlue()) * k));
    }

    private static Font bold(float size) {
        return new Font(Font.SANS_SERIF, Font.BOLD, 1).deriveFont(size);
    }

    private static Font plain(float size) {
        return new Font(Font.SANS_SERIF, Font.PLAIN, 1).deriveFont(size);
    }

    private static Font fitted(Graphics2D g, String text, float size, int width, boolean isBold) {
        Font font = isBold ? bold(size) : plain(size);
        int measured = g.getFontMetrics(font).stringWidth(text);
        return measured <= width ? font : font.deriveFont(size * width / (float) measured);
    }

    private static void centered(Graphics2D g, String text, double x, double y) {
        g.drawString(text, (float) (x - g.getFontMetrics().stringWidth(text) / 2.0), (float) y);
    }

    private static List<String> wrap(FontMetrics fm, String text, int width, int maxLines) {
        List<String> lines = new ArrayList<>();
        StringBuilder line = new StringBuilder();
        for (String word : text.trim().split("\\s+")) {
            String candidate = line.isEmpty() ? word : line + " " + word;
            if (fm.stringWidth(candidate) <= width || line.isEmpty()) {
                line.setLength(0);
                line.append(candidate);
            } else {
                lines.add(line.toString());
                line.setLength(0);
                line.append(word);
            }
        }
        if (!line.isEmpty()) lines.add(line.toString());
        if (lines.size() > maxLines) {
            List<String> kept = new ArrayList<>(lines.subList(0, maxLines));
            kept.set(maxLines - 1, kept.get(maxLines - 1) + "…");
            return kept;
        }
        return lines;
    }
}
