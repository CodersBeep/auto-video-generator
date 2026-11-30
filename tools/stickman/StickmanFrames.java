import java.awt.*;
import java.awt.geom.*;
import java.awt.image.BufferedImage;
import java.awt.image.DataBufferByte;
import java.io.BufferedOutputStream;
import java.io.File;
import javax.imageio.ImageIO;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;

public class StickmanFrames {
    private static final int WIDTH = 1280;
    private static final int HEIGHT = 720;
    private static final Color PAPER = new Color(248, 243, 232);
    private static final Color INK = new Color(32, 41, 49);
    private static final Color BLUE = new Color(40, 81, 192);
    private static final Color SOFT_BLUE = new Color(221, 230, 255);
    private static final Color GROUND = new Color(219, 212, 198);

    private record Caption(double start, double end, String[] lines) {
        static Caption parse(String row) {
            String[] fields = row.split("\\t");
            return new Caption(Double.parseDouble(fields[0]), Double.parseDouble(fields[1]),
                    Arrays.copyOfRange(fields, 2, fields.length));
        }

        void paint(Graphics2D g) {
            g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 39));
            FontMetrics font = g.getFontMetrics();
            int width = Arrays.stream(lines).mapToInt(font::stringWidth).max().orElse(0);
            if (width > WIDTH - 160) {
                g.setFont(g.getFont().deriveFont((float)(39.0 * (WIDTH-160) / width)));
                font = g.getFontMetrics();
                width = Arrays.stream(lines).mapToInt(font::stringWidth).max().orElse(0);
            }
            int height = lines.length * 45 + 10;
            int top = HEIGHT - 36 - height;
            g.setColor(new Color(28, 35, 36, 235));
            g.fillRoundRect((WIDTH - width) / 2 - 16, top, width + 32, height, 16, 16);
            g.setColor(Color.WHITE);
            for (int i = 0; i < lines.length; i++) {
                g.drawString(lines[i], (WIDTH - font.stringWidth(lines[i])) / 2, top + 39 + 45 * i);
            }
        }
    }

    /** Prints what the renderer can draw so tests can check every visual pack against it. */
    private static void printCapabilities() {
        var groups = new java.util.LinkedHashMap<String, java.util.Set<String>>();
        groups.put("props", StoryboardScene.PROPS);
        groups.put("backgrounds", StoryboardScene.BACKGROUNDS);
        groups.put("cast", CharacterScene.SHOTS);
        groups.put("woodland", WoodlandScene.SHOTS);
        groups.put("diagram", ExplainerScene.SHOTS);
        groups.put("myth", IcarusScene.SHOTS);
        groups.put("graphics", InfographicScene.TYPES);
        groups.put("tableaux", TableauScene.TYPES);
        groups.put("outfits", PersonArt.OUTFITS);
        groups.put("hair", PersonArt.HAIR);
        groups.put("headwear", PersonArt.HEADWEAR);
        groups.put("skin", PersonArt.SKIN.keySet());
        StringBuilder json = new StringBuilder("{");
        groups.forEach((name, ids) -> {
            if (json.length() > 1) json.append(',');
            json.append('"').append(name).append("\":[");
            json.append(String.join(",", ids.stream().sorted().map(id -> '"' + id + '"').toList()));
            json.append(']');
        });
        System.out.println(json.append('}'));
    }

    public static void main(String[] args) throws Exception {
        if (args.length == 1 && args[0].equals("--capabilities")) {
            printCapabilities();
            return;
        }
        if (args.length == 2 && args[0].equals("--check-icons")) {
            System.out.println(IconArt.checkLibrary(Path.of(args[1])) + " icons drawable");
            return;
        }
        String action = args[0];
        int frames = Integer.parseInt(args[1]);
        BufferedImage foliage = action.startsWith("woods-") && args.length > 2
                ? ImageIO.read(new File(args[2])) : null;
        List<Caption> captions = args.length > 3 && !args[3].isEmpty() ? Files.readAllLines(Path.of(args[3])).stream()
                .map(Caption::parse).toList() : List.of();
        StoryboardScene scene = action.endsWith(".json") ? StoryboardScene.load(Path.of(action)) : null;
        StoryboardScene previous = args.length > 4 ? StoryboardScene.load(Path.of(args[4])) : null;
        double previousDuration = previous == null ? 0 : Double.parseDouble(args[5]);
        double clock = Double.parseDouble(System.getProperty("episode.clock", "-1"));
        var canvas = new BufferedImage(1920, 1080, BufferedImage.TYPE_3BYTE_BGR);
        var pixels = ((DataBufferByte) canvas.getRaster().getDataBuffer()).getData();
        try (var output = new BufferedOutputStream(System.out, pixels.length)) {
            for (int frame = 0; frame < frames; frame++) {
                Graphics2D g = canvas.createGraphics();
                g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
                g.scale(1.5, 1.5);
                double time = frame / 24.0;
                double progress = (double) frame / Math.max(1, frames - 1);
                if (scene == null) draw(g, action, time, progress, foliage);
                else scene.draw(g, time, progress);
                if (previous != null && frame < 6) {
                    var still = new BufferedImage(1920, 1080, BufferedImage.TYPE_INT_RGB);
                    Graphics2D old = still.createGraphics();
                    old.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
                    old.scale(1.5, 1.5);
                    previous.draw(old, previousDuration, 1);
                    old.dispose();
                    g.setComposite(AlphaComposite.SrcOver.derive((6 - frame) / 7f));
                    g.drawImage(still, 0, 0, WIDTH, HEIGHT, null);
                    g.setComposite(AlphaComposite.SrcOver);
                }
                if (clock >= 0) {
                    int seconds = Math.max(0,(int)Math.ceil(clock-time));
                    StoryboardScene.box(g,StoryboardScene.INK,982,38,230,90,16);
                    g.setColor(StoryboardScene.PAPER);
                    g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,17));
                    g.drawString("TRAIN DEPARTS IN",1004,66);
                    g.setFont(new Font(Font.MONOSPACED,Font.BOLD,41));
                    g.drawString(String.format("%d:%02d",seconds/60,seconds%60),1003,111);
                }
                for (Caption caption : captions) {
                    if (time >= caption.start && time < caption.end) {
                        caption.paint(g);
                        break;
                    }
                }
                g.dispose();
                output.write(pixels);
            }
        }
    }

    private static void draw(Graphics2D g, String action, double time, double progress, BufferedImage foliage) {
        if (action.startsWith("cast-")) {
            String[] shot = action.split("~", 3);
            if (!CharacterScene.SHOTS.contains(shot[0])) throw new IllegalArgumentException("Unknown cast shot " + shot[0]);
            CharacterScene.draw(g, shot[0], shot[1], time, progress);
            return;
        }
        if (action.startsWith("explain-")) {
            int separator = action.indexOf('~');
            ExplainerScene.draw(g, action.substring(0, separator), action.substring(separator + 1), time, progress);
            return;
        }
        if (action.startsWith("woods-")) {
            WoodlandScene.draw(g, action, time, progress, foliage);
            return;
        }
        g.setColor(PAPER);
        g.fillRect(0, 0, WIDTH, HEIGHT);
        g.setColor(GROUND);
        g.fill(new Ellipse2D.Double(230, 575, 820, 42));
        line(g, GROUND, 3, 136, 590, 1144, 590);
        double sway = Math.sin(time * 2);
        switch (action) {
            case "overwhelm" -> {
                person(g, 444, 582, 0, 0, -49, -101 + sway * 6, 50, -100 - sway * 6, true);
                for (int i = 0; i < 5; i++) {
                    double x = 640 + i * 12;
                    double y = 464 - i * 58 + 4 * Math.sin(time * 3 + i);
                    card(g, x, y, false);
                }
            }
            case "choose" -> {
                double reach = Math.sin(Math.PI * Math.min(1, progress * 1.5));
                person(g, 430, 585, 0, 0, -46, -86, 79 + 19 * reach, -134 - 16 * reach, false);
                card(g, 565, 492, true);
                for (int i = 0; i < 3; i++) card(g, 774 + i * 15, 470 - i * 56, false);
            }
            case "timer" -> {
                person(g, 415, 585, 0, 0, -45, -85, 89, -157 + sway * 4, false);
                g.setColor(SOFT_BLUE);
                g.fill(new Ellipse2D.Double(660, 222, 280, 280));
                g.setColor(BLUE);
                g.setStroke(stroke(9));
                g.draw(new Arc2D.Double(680, 242, 240, 240, 90, -360 * progress, Arc2D.OPEN));
                g.setFont(new Font("SansSerif", Font.BOLD, 64));
                g.drawString("2:00", 724, 386);
            }
            case "write" -> {
                person(g, 483, 585, 0, 0, -53, -87, 107 + 12 * sway, -133 + 7 * sway, false);
                line(g, INK, 9, 558, 483, 938, 483);
                line(g, INK, 9, 616, 483, 616, 587);
                line(g, INK, 9, 890, 483, 890, 587);
                card(g, 645, 430, true);
                line(g, BLUE, 6, 590 + 12 * sway, 452 + 7 * sway, 640, 436);
            }
            case "walk" -> {
                double phase = time * 7;
                double stride = Math.sin(phase) * 35;
                double x = 340 + progress * 430;
                person(g, x, 585, stride, Math.abs(Math.sin(phase)) * 9, -36 + stride,
                        -83, 38 - stride, -90, false);
                g.setColor(SOFT_BLUE);
                g.fill(new RoundRectangle2D.Double(930, 327, 95, 95, 24, 24));
                line(g, BLUE, 8, 953, 375, 973, 395);
                line(g, BLUE, 8, 973, 395, 1003, 353);
            }
            default -> throw new IllegalArgumentException("Unknown action " + action);
        }
    }

    private static void person(Graphics2D g, double x, double y, double stride, double lift,
                               double leftX, double leftY, double rightX, double rightY, boolean worried) {
        g.setColor(new Color(200, 197, 191));
        g.fill(new Ellipse2D.Double(x - 60, y - 4, 120, 13));
        double hip = y - 100 - lift;
        double shoulder = y - 205 - lift;
        line(g, INK, 12, x, shoulder, x, hip);
        line(g, INK, 12, x, hip, x - 35 - stride, y);
        line(g, INK, 12, x, hip, x + 35 + stride, y - lift);
        arm(g, x, shoulder, x + leftX, y + leftY - lift, -1);
        arm(g, x, shoulder, x + rightX, y + rightY - lift, 1);
        g.setColor(PAPER);
        var head = new Ellipse2D.Double(x - 45, shoulder - 108, 90, 90);
        g.fill(head);
        g.setColor(INK);
        g.setStroke(stroke(10));
        g.draw(head);
        g.fill(new Ellipse2D.Double(x - 11, shoulder - 74, 7, 10));
        g.fill(new Ellipse2D.Double(x + 15, shoulder - 74, 7, 10));
        g.setStroke(stroke(4));
        g.draw(new Arc2D.Double(x - 1, shoulder - 61, 27, 17, worried ? 25 : 205, 125, Arc2D.OPEN));
    }

    private static void arm(Graphics2D g, double x, double y, double handX, double handY, int side) {
        double elbowX = (x + handX) / 2 + 19 * side;
        double elbowY = (y + handY) / 2 + 21;
        line(g, INK, 10, x, y, elbowX, elbowY);
        line(g, INK, 10, elbowX, elbowY, handX, handY);
    }

    private static void card(Graphics2D g, double x, double y, boolean selected) {
        g.setColor(selected ? SOFT_BLUE : Color.WHITE);
        var shape = new RoundRectangle2D.Double(x, y, 172, 51, 13, 13);
        g.fill(shape);
        g.setStroke(stroke(3));
        g.setColor(selected ? BLUE : GROUND);
        g.draw(shape);
        line(g, selected ? BLUE : GROUND, 5, x + 23, y + 25, x + 128, y + 25);
    }

    private static BasicStroke stroke(float width) {
        return new BasicStroke(width, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND);
    }

    private static void line(Graphics2D g, Color color, float width,
                             double x1, double y1, double x2, double y2) {
        g.setColor(color);
        g.setStroke(stroke(width));
        g.draw(new Line2D.Double(x1, y1, x2, y2));
    }
}
