import java.awt.*;
import java.awt.geom.*;
import java.io.StringReader;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.xml.sax.InputSource;

/**
 * Vector icon from the bundled Fluent Emoji Flat library (32 x 32 SVG). build_assets.py keeps only icons
 * that use the subset drawn here (g, path, circle, ellipse, rect with solid fills, strokes, opacity and
 * transforms), so icons stay sharp at any zoom without a native rasterizer.
 */
final class IconArt {
    private static final Map<String, IconArt> LOADED = new HashMap<>();
    private static final double SIZE = 32;

    private record Item(Shape shape, Color color) { }

    private record Style(Color fill, Color stroke, float strokeWidth, int cap, int join, int winding,
                         double opacity, double fillOpacity, double strokeOpacity) { }

    private final List<Item> items = new ArrayList<>();

    private IconArt(String body) {
        try {
            var factory = DocumentBuilderFactory.newInstance();
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setExpandEntityReferences(false);
            Element root = factory.newDocumentBuilder()
                    .parse(new InputSource(new StringReader("<svg>" + body + "</svg>"))).getDocumentElement();
            Style style = new Style(Color.BLACK, null, 1, BasicStroke.CAP_BUTT, BasicStroke.JOIN_MITER,
                    Path2D.WIND_NON_ZERO, 1, 1, 1);
            children(root, new AffineTransform(), style);
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("Unreadable icon SVG: " + e.getMessage(), e);
        }
    }

    static void register(String name, String svg) {
        LOADED.computeIfAbsent(name, key -> new IconArt(svg));
    }

    static boolean has(String name) {
        return LOADED.containsKey(name);
    }

    static IconArt get(String name) {
        IconArt icon = LOADED.get(name);
        if (icon == null) throw new IllegalArgumentException("Icon " + name + " was not supplied with the scene");
        return icon;
    }

    /**
     * Builds and draws every icon in a library file and checks the path geometry against known shapes.
     * Returns the number of icons checked; throws on the first failure.
     */
    static int checkLibrary(java.nio.file.Path library) throws java.io.IOException {
        Shape circle = path("M0 16a16 16 0 1 0 32 0a16 16 0 1 0-32 0z", Path2D.WIND_NON_ZERO);
        double area = area(circle);
        if (Math.abs(area - Math.PI * 256) > Math.PI * 256 * .002) throw new IllegalStateException("Arc area " + area);
        Rectangle2D compact = path("M1.5.5l-.5.5h2v-1z", Path2D.WIND_NON_ZERO).getBounds2D();
        // M1.5,.5 l-.5,.5 -> (1,1); h2 -> (3,1); v-1 -> (3,0). Misreading "1.5.5" would shift the left edge off 1.
        if (compact.getMinX() != 1 || compact.getMinY() != 0 || compact.getMaxX() != 3 || compact.getMaxY() != 1) {
            throw new IllegalStateException("Compact path numbers parsed as " + compact);
        }
        var icons = (Map<?, ?>) ((Map<?, ?>) SceneJson.parse(java.nio.file.Files.readString(library))).get("icons");
        var canvas = new java.awt.image.BufferedImage(64, 64, java.awt.image.BufferedImage.TYPE_INT_ARGB);
        for (var entry : icons.entrySet()) {
            String name = (String) entry.getKey();
            try {
                register(name, (String) ((Map<?, ?>) entry.getValue()).get("svg"));
                Graphics2D g = canvas.createGraphics();
                g.translate(32, 32);
                get(name).draw(g, 64);
                g.dispose();
                if (get(name).items.isEmpty()) throw new IllegalArgumentException("draws nothing");
            } catch (RuntimeException e) {
                throw new IllegalStateException("Icon " + name + ": " + e.getMessage(), e);
            }
        }
        return icons.size();
    }

    private static double area(Shape shape) {
        double total = 0, startX = 0, startY = 0, lastX = 0, lastY = 0;
        double[] c = new double[6];
        for (PathIterator it = shape.getPathIterator(null, .001); !it.isDone(); it.next()) {
            int type = it.currentSegment(c);
            if (type == PathIterator.SEG_MOVETO) {
                startX = lastX = c[0];
                startY = lastY = c[1];
                continue;
            }
            double x = type == PathIterator.SEG_CLOSE ? startX : c[0], y = type == PathIterator.SEG_CLOSE ? startY : c[1];
            total += lastX * y - x * lastY;
            lastX = x;
            lastY = y;
        }
        return Math.abs(total) / 2;
    }

    /** Draws the icon centred on the origin, {@code size} units wide. */
    void draw(Graphics2D base, double size) {
        Graphics2D g = (Graphics2D) base.create();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.scale(size / SIZE, size / SIZE);
        g.translate(-SIZE / 2, -SIZE / 2);
        for (Item item : items) {
            g.setColor(item.color());
            g.fill(item.shape());
        }
        g.dispose();
    }

    /** Pops the icon in with a slight overshoot, then lets it bob. */
    void drawAnimated(Graphics2D base, double size, double time) {
        double t = Math.min(1, time / .42), back = 1.7;
        double pop = 1 + (back + 1) * Math.pow(t - 1, 3) + back * Math.pow(t - 1, 2);
        Graphics2D g = (Graphics2D) base.create();
        g.translate(0, 5 * Math.sin(time * 2.1));
        draw(g, size * Math.max(0, pop));
        g.dispose();
    }

    private void children(Element parent, AffineTransform transform, Style style) {
        for (Node node = parent.getFirstChild(); node != null; node = node.getNextSibling()) {
            if (node instanceof Element element) element(element, transform, style);
        }
    }

    private void element(Element e, AffineTransform parent, Style inherited) {
        AffineTransform transform = new AffineTransform(parent);
        if (e.hasAttribute("transform")) transform.concatenate(transform(e.getAttribute("transform")));
        Style style = style(e, inherited);
        Shape shape = switch (e.getTagName()) {
            case "g" -> {
                children(e, transform, style);
                yield null;
            }
            case "path" -> path(e.getAttribute("d"), style.winding());
            case "circle" -> {
                double r = number(e, "r");
                yield new Ellipse2D.Double(number(e, "cx") - r, number(e, "cy") - r, 2 * r, 2 * r);
            }
            case "ellipse" -> {
                double rx = number(e, "rx"), ry = number(e, "ry");
                yield new Ellipse2D.Double(number(e, "cx") - rx, number(e, "cy") - ry, 2 * rx, 2 * ry);
            }
            case "rect" -> {
                double rx = number(e, "rx"), ry = e.hasAttribute("ry") ? number(e, "ry") : rx;
                if (!e.hasAttribute("rx")) rx = ry;
                yield new RoundRectangle2D.Double(number(e, "x"), number(e, "y"), number(e, "width"),
                        number(e, "height"), 2 * rx, 2 * ry);
            }
            default -> throw new IllegalArgumentException("Unsupported icon element <" + e.getTagName() + ">");
        };
        if (shape == null) return;
        if (style.fill() != null) {
            items.add(new Item(transform.createTransformedShape(shape),
                    alpha(style.fill(), style.opacity() * style.fillOpacity())));
        }
        if (style.stroke() != null && style.strokeWidth() > 0) {
            Shape outline = new BasicStroke(style.strokeWidth(), style.cap(), style.join()).createStrokedShape(shape);
            items.add(new Item(transform.createTransformedShape(outline),
                    alpha(style.stroke(), style.opacity() * style.strokeOpacity())));
        }
    }

    private static Style style(Element e, Style s) {
        Color fill = e.hasAttribute("fill") ? color(e.getAttribute("fill")) : s.fill();
        Color stroke = e.hasAttribute("stroke") ? color(e.getAttribute("stroke")) : s.stroke();
        float width = e.hasAttribute("stroke-width") ? (float) number(e, "stroke-width") : s.strokeWidth();
        int cap = switch (e.getAttribute("stroke-linecap")) {
            case "round" -> BasicStroke.CAP_ROUND;
            case "square" -> BasicStroke.CAP_SQUARE;
            case "butt" -> BasicStroke.CAP_BUTT;
            default -> s.cap();
        };
        int join = switch (e.getAttribute("stroke-linejoin")) {
            case "round" -> BasicStroke.JOIN_ROUND;
            case "bevel" -> BasicStroke.JOIN_BEVEL;
            case "miter" -> BasicStroke.JOIN_MITER;
            default -> s.join();
        };
        int winding = switch (e.getAttribute("fill-rule")) {
            case "evenodd" -> Path2D.WIND_EVEN_ODD;
            case "nonzero" -> Path2D.WIND_NON_ZERO;
            default -> s.winding();
        };
        // Group opacity is approximated by multiplying it into each child's colour.
        double opacity = s.opacity() * (e.hasAttribute("opacity") ? number(e, "opacity") : 1);
        double fillOpacity = e.hasAttribute("fill-opacity") ? number(e, "fill-opacity") : s.fillOpacity();
        double strokeOpacity = e.hasAttribute("stroke-opacity") ? number(e, "stroke-opacity") : s.strokeOpacity();
        return new Style(fill, stroke, width, cap, join, winding, opacity, fillOpacity, strokeOpacity);
    }

    private static Color color(String value) {
        String v = value.trim();
        if (v.equals("none")) return null;
        if (!v.startsWith("#")) throw new IllegalArgumentException("Unsupported icon colour " + value);
        String hex = v.substring(1);
        if (hex.length() == 3) hex = "" + hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1)
                + hex.charAt(2) + hex.charAt(2);
        if (hex.length() == 6) return new Color(Integer.parseInt(hex, 16));
        if (hex.length() == 8) return new Color(Integer.parseUnsignedInt(hex, 16), true);
        throw new IllegalArgumentException("Unsupported icon colour " + value);
    }

    private static Color alpha(Color color, double factor) {
        int a = (int) Math.round(color.getAlpha() * Math.max(0, Math.min(1, factor)));
        return new Color(color.getRed(), color.getGreen(), color.getBlue(), a);
    }

    private static double number(Element e, String name) {
        String value = e.getAttribute(name).trim();
        return value.isEmpty() ? 0 : Double.parseDouble(value);
    }

    private static AffineTransform transform(String text) {
        AffineTransform result = new AffineTransform();
        var matcher = java.util.regex.Pattern.compile("(\\w+)\\s*\\(([^)]*)\\)").matcher(text);
        while (matcher.find()) {
            double[] a = new PathReader(matcher.group(2)).numbers();
            switch (matcher.group(1)) {
                case "matrix" -> result.concatenate(new AffineTransform(a[0], a[1], a[2], a[3], a[4], a[5]));
                case "translate" -> result.translate(a[0], a.length > 1 ? a[1] : 0);
                case "scale" -> result.scale(a[0], a.length > 1 ? a[1] : a[0]);
                case "rotate" -> {
                    if (a.length == 3) result.rotate(Math.toRadians(a[0]), a[1], a[2]);
                    else result.rotate(Math.toRadians(a[0]));
                }
                case "skewX" -> result.shear(Math.tan(Math.toRadians(a[0])), 0);
                case "skewY" -> result.shear(0, Math.tan(Math.toRadians(a[0])));
                default -> throw new IllegalArgumentException("Unsupported icon transform " + matcher.group(1));
            }
        }
        return result;
    }

    /** Parses SVG path data, including compact numbers ("1.5.5", "-.9-.9") and unseparated arc flags. */
    static Path2D path(String data, int winding) {
        Path2D.Double p = new Path2D.Double(winding);
        PathReader in = new PathReader(data);
        double x = 0, y = 0, startX = 0, startY = 0, ctrlX = 0, ctrlY = 0;
        char command = 0, previous = 0;
        while (in.more()) {
            if (in.atCommand()) command = in.command();
            else if (command == 0) throw new IllegalArgumentException("Path data must start with a command");
            boolean rel = Character.isLowerCase(command);
            double ox = rel ? x : 0, oy = rel ? y : 0;
            switch (Character.toUpperCase(command)) {
                case 'M' -> {
                    x = ox + in.number(); y = oy + in.number();
                    p.moveTo(x, y);
                    startX = x; startY = y;
                    command = rel ? 'l' : 'L';
                }
                case 'L' -> { x = ox + in.number(); y = oy + in.number(); p.lineTo(x, y); }
                case 'H' -> { x = ox + in.number(); p.lineTo(x, y); }
                case 'V' -> { y = oy + in.number(); p.lineTo(x, y); }
                case 'C' -> {
                    double x1 = ox + in.number(), y1 = oy + in.number();
                    ctrlX = ox + in.number(); ctrlY = oy + in.number();
                    x = ox + in.number(); y = oy + in.number();
                    p.curveTo(x1, y1, ctrlX, ctrlY, x, y);
                }
                case 'S' -> {
                    boolean smooth = "CcSs".indexOf(previous) >= 0;
                    double x1 = smooth ? 2 * x - ctrlX : x, y1 = smooth ? 2 * y - ctrlY : y;
                    ctrlX = ox + in.number(); ctrlY = oy + in.number();
                    x = ox + in.number(); y = oy + in.number();
                    p.curveTo(x1, y1, ctrlX, ctrlY, x, y);
                }
                case 'Q' -> {
                    ctrlX = ox + in.number(); ctrlY = oy + in.number();
                    x = ox + in.number(); y = oy + in.number();
                    p.quadTo(ctrlX, ctrlY, x, y);
                }
                case 'T' -> {
                    boolean smooth = "QqTt".indexOf(previous) >= 0;
                    ctrlX = smooth ? 2 * x - ctrlX : x; ctrlY = smooth ? 2 * y - ctrlY : y;
                    x = ox + in.number(); y = oy + in.number();
                    p.quadTo(ctrlX, ctrlY, x, y);
                }
                case 'A' -> {
                    double rx = in.number(), ry = in.number(), angle = in.number();
                    boolean large = in.flag(), sweep = in.flag();
                    double ex = ox + in.number(), ey = oy + in.number();
                    arc(p, x, y, rx, ry, angle, large, sweep, ex, ey);
                    x = ex; y = ey;
                }
                case 'Z' -> {
                    p.closePath();
                    x = startX; y = startY;
                }
                default -> throw new IllegalArgumentException("Unsupported path command " + command);
            }
            previous = command;
            if (Character.toUpperCase(command) == 'Z') command = 0;
        }
        return p;
    }

    /** Appends an SVG endpoint arc as cubic Béziers (SVG 1.1 implementation notes, F.6.5). */
    private static void arc(Path2D p, double x0, double y0, double rx, double ry, double angle,
                            boolean large, boolean sweep, double x, double y) {
        if (x0 == x && y0 == y) return;
        if (rx == 0 || ry == 0) {
            p.lineTo(x, y);
            return;
        }
        rx = Math.abs(rx);
        ry = Math.abs(ry);
        double phi = Math.toRadians(angle % 360), cos = Math.cos(phi), sin = Math.sin(phi);
        double dx = (x0 - x) / 2, dy = (y0 - y) / 2;
        double x1 = cos * dx + sin * dy, y1 = -sin * dx + cos * dy;
        double lambda = x1 * x1 / (rx * rx) + y1 * y1 / (ry * ry);
        if (lambda > 1) {
            rx *= Math.sqrt(lambda);
            ry *= Math.sqrt(lambda);
        }
        double num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
        double den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
        double coef = (large == sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
        double cx1 = coef * rx * y1 / ry, cy1 = -coef * ry * x1 / rx;
        double cx = cos * cx1 - sin * cy1 + (x0 + x) / 2, cy = sin * cx1 + cos * cy1 + (y0 + y) / 2;
        double ux = (x1 - cx1) / rx, uy = (y1 - cy1) / ry, vx = (-x1 - cx1) / rx, vy = (-y1 - cy1) / ry;
        double theta = Math.atan2(uy, ux);
        double delta = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
        if (!sweep && delta > 0) delta -= 2 * Math.PI;
        else if (sweep && delta < 0) delta += 2 * Math.PI;
        int segments = (int) Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9);
        double step = delta / segments, k = 4.0 / 3 * Math.tan(step / 4);
        for (int i = 0; i < segments; i++) {
            double a1 = theta + i * step, a2 = a1 + step;
            double c1x = Math.cos(a1) - k * Math.sin(a1), c1y = Math.sin(a1) + k * Math.cos(a1);
            double c2x = Math.cos(a2) + k * Math.sin(a2), c2y = Math.sin(a2) - k * Math.cos(a2);
            double ex = i == segments - 1 ? x : cx + rx * Math.cos(a2) * cos - ry * Math.sin(a2) * sin;
            double ey = i == segments - 1 ? y : cy + rx * Math.cos(a2) * sin + ry * Math.sin(a2) * cos;
            p.curveTo(cx + rx * c1x * cos - ry * c1y * sin, cy + rx * c1x * sin + ry * c1y * cos,
                    cx + rx * c2x * cos - ry * c2y * sin, cy + rx * c2x * sin + ry * c2y * cos, ex, ey);
        }
    }

    private static final class PathReader {
        private final String s;
        private int at;

        PathReader(String s) {
            this.s = s;
        }

        private void skip() {
            while (at < s.length() && (Character.isWhitespace(s.charAt(at)) || s.charAt(at) == ',')) at++;
        }

        boolean more() {
            skip();
            return at < s.length();
        }

        boolean atCommand() {
            skip();
            return at < s.length() && Character.isLetter(s.charAt(at)) && s.charAt(at) != 'e' && s.charAt(at) != 'E';
        }

        char command() {
            return s.charAt(at++);
        }

        boolean flag() {
            skip();
            if (at >= s.length() || (s.charAt(at) != '0' && s.charAt(at) != '1')) {
                throw new IllegalArgumentException("Expected an arc flag at " + at);
            }
            return s.charAt(at++) == '1';
        }

        double number() {
            skip();
            int start = at;
            if (at < s.length() && (s.charAt(at) == '-' || s.charAt(at) == '+')) at++;
            boolean dot = false;
            while (at < s.length()) {
                char c = s.charAt(at);
                if (Character.isDigit(c)) at++;
                else if (c == '.' && !dot) { dot = true; at++; }
                else break;
            }
            if (at < s.length() && (s.charAt(at) == 'e' || s.charAt(at) == 'E')) {
                at++;
                if (at < s.length() && (s.charAt(at) == '-' || s.charAt(at) == '+')) at++;
                while (at < s.length() && Character.isDigit(s.charAt(at))) at++;
            }
            if (start == at) throw new IllegalArgumentException("Expected a number at " + at + " in path data");
            return Double.parseDouble(s.substring(start, at));
        }

        double[] numbers() {
            List<Double> values = new ArrayList<>();
            while (more()) values.add(number());
            return values.stream().mapToDouble(Double::doubleValue).toArray();
        }
    }
}
