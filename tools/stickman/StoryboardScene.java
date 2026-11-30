import java.awt.*;
import java.awt.geom.*;

// Coordinates use the same 1280 x 720 design space as the cast rig.
record StoryboardScene(String background, String light, String framing, String move, String cast,
                       String pose, String mood, String prop, String overlay, String label, PlacedProp[] extras, String[] cards, String myth,
                       InfographicScene.Graphic graphic, TableauScene.Tableau tableau) {
    static final Color INK = new Color(43,55,59), PAPER = new Color(251,235,201),
            TEAL = new Color(54,121,122), RED = new Color(183,88,65), GOLD = new Color(227,173,87);

    /** Props object() can draw, including the presenter props it delegates to CharacterScene. */
    static final java.util.Set<String> PROPS = java.util.Set.of("none", "clock", "coin", "calendar", "socks", "carton",
            "route-choice", "map", "sign", "ticket", "amplitudes", "bit-pair", "qubit", "circuit", "double-gate",
            "error-chart", "hybrid-loop", "chip", "computer", "phone", "truck", "cash", "gear", "flask", "basket", "box");
    /** Settings backdrop() draws; anything else would silently fall back to the hall. */
    static final java.util.Set<String> BACKGROUNDS = union(java.util.Set.of("abstract", "lab", "platform", "park", "avenue",
            "hall", "workshop"), SettingArt.SETTINGS);

    private static java.util.Set<String> union(java.util.Set<String> a, java.util.Set<String> b) {
        var all = new java.util.HashSet<>(a);
        all.addAll(b);
        return java.util.Set.copyOf(all);
    }

    record PlacedProp(String id, double x, double y, double scale) { }

    /** Reads a scene record written by scene_plan.render_record. */
    static StoryboardScene load(java.nio.file.Path path) throws java.io.IOException {
        Object parsed = SceneJson.parse(java.nio.file.Files.readString(path));
        if (!(parsed instanceof java.util.Map<?, ?> scene)) throw new IllegalArgumentException(path + ": expected an object");
        if (scene.get("icons") instanceof java.util.Map<?, ?> icons) {
            icons.forEach((name, svg) -> IconArt.register((String) name, (String) svg));
        }
        String prop = text(scene, "prop"), background = text(scene, "background");
        if (!drawable(prop)) throw new IllegalArgumentException(path + ": cannot draw prop " + prop);
        if (!BACKGROUNDS.contains(background)) throw new IllegalArgumentException(path + ": cannot draw background " + background);
        var extras = new java.util.ArrayList<PlacedProp>();
        for (Object item : list(scene, "extra_props")) {
            var extra = (java.util.Map<?, ?>) item;
            String id = text(extra, "id");
            if (!drawable(id)) throw new IllegalArgumentException(path + ": cannot draw extra prop " + id);
            extras.add(new PlacedProp(id, number(extra, "x"), number(extra, "y"), number(extra, "scale")));
        }
        var cards = new java.util.ArrayList<String>();
        for (Object item : list(scene, "reveal_cards")) {
            var card = (java.util.Map<?, ?>) item;
            cards.add(text(card, "heading"));
            cards.add(text(card, "working"));
            cards.add(text(card, "unit"));
            cards.add(Integer.toString((int) number(card, "value")));
        }
        String myth = scene.get("icarus_shot") instanceof String shot ? shot : "";
        if (!myth.isEmpty() && !IcarusScene.SHOTS.contains(myth)) throw new IllegalArgumentException(path + ": unknown Icarus shot " + myth);
        return new StoryboardScene(background, text(scene, "light"), text(scene, "framing"), text(scene, "move"),
                text(scene, "cast"), text(scene, "pose"), text(scene, "expression"), prop, text(scene, "overlay"),
                text(scene, "label"), extras.toArray(PlacedProp[]::new), cards.toArray(String[]::new), myth,
                scene.get("graphic") instanceof java.util.Map<?, ?> graphic ? InfographicScene.Graphic.fromJson(graphic) : null,
                scene.get("tableau") instanceof java.util.Map<?, ?> tableau ? TableauScene.Tableau.fromJson(tableau) : null);
    }

    /** A named prop, or "icon:<name>" for an icon whose SVG came with the scene. */
    private static boolean drawable(String prop) {
        return PROPS.contains(prop) || prop.startsWith("icon:") && IconArt.has(prop.substring(5));
    }

    private static String text(java.util.Map<?, ?> map, String key) {
        if (map.get(key) instanceof String value) return value;
        throw new IllegalArgumentException("Scene field " + key + " must be a string");
    }

    private static double number(java.util.Map<?, ?> map, String key) {
        if (map.get(key) instanceof Double value) return value;
        throw new IllegalArgumentException("Scene field " + key + " must be a number");
    }

    private static java.util.List<?> list(java.util.Map<?, ?> map, String key) {
        Object value = map.get(key);
        if (value == null) return java.util.List.of();
        if (value instanceof java.util.List<?> items) return items;
        throw new IllegalArgumentException("Scene field " + key + " must be a list");
    }

    static void box(Graphics2D g, Color c, int x, int y, int w, int h, int radius) {
        g.setColor(c);
        g.fillRoundRect(x,y,w,h,radius,radius);
    }

    static void stroke(Graphics2D g, Color c, float w, int... xy) {
        g.setColor(c);
        g.setStroke(new BasicStroke(w, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
        Path2D p = new Path2D.Double();
        p.moveTo(xy[0],xy[1]);
        for (int i=2; i<xy.length; i+=2) p.lineTo(xy[i],xy[i+1]);
        g.draw(p);
    }

    void backdrop(Graphics2D g, double t) {
        Color sky = switch(light) {
            case "blue" -> new Color(133,164,184);
            case "amber" -> new Color(238,187,136);
            default -> new Color(175,209,198);
        };
        if (SettingArt.draw(g, background, sky, t)) return;
        g.setPaint(new GradientPaint(0,0,sky,0,580,PAPER));
        g.fillRect(-100,-50,1480,820);
        if (background.equals("abstract") || background.equals("lab")) {
            g.setPaint(new GradientPaint(0,0,new Color(209,226,219),975,720,new Color(161,192,191)));
            g.fillRect(-100,-50,1480,820);
            if (background.equals("lab")) {
                for (int x=40;x<1400;x+=240) {
                    box(g,new Color(146,179,175),x,138,198,108,10);
                    for (int j=0;j<4;j++) stroke(g,PAPER,3,x+12+j*40,208,x+26+j*40,183,x+40+j*40,206);
                }
                box(g,new Color(121,151,147),-100,450,1480,18,3);
            }
            return;
        }
        g.setColor(PAPER);
        g.fillOval(light.equals("amber") ? 890 : 220,90,84,84);
        Color far = new Color(120,151,144), mid = new Color(96,128,126);
        for (int i=-1;i<13;i++) {
            int h = 65 + Math.floorMod(i*73,135);
            box(g,far,i*124,420-h,110,h,4);
        }
        box(g,new Color(194,177,149),-100,412,1480,390,0);
        switch(background) {
            case "platform" -> {
                int train = (int)(110*t) % 1720;
                box(g,mid,train-900,239,790,148,40);
                for(int i=0;i<9;i++) box(g,PAPER,train-868+i*82,260,65,55,8);
                for(int x=-25;x<1400;x+=320) {
                    stroke(g,mid,14,x,395,x,117,x+68,68);
                    stroke(g,mid,9,x,143,x-65,69);
                }
                box(g,mid,-100,48,1480,27,4);
                stroke(g,GOLD,9,-20,421,1310,421);
            }
            case "park" -> {
                for(int x=-75;x<1450;x+=170) {
                    stroke(g,mid,12,x,432,x,299);
                    g.setColor(far.darker()); g.fillOval(x-66,215,135,130);
                }
                g.setColor(PAPER);
                g.fillPolygon(new int[]{490,580,1170,825},new int[]{412,412,720,720},4);
            }
            case "avenue" -> {
                for(int x=-80;x<1450;x+=216) {
                    box(g,mid,x,218,188,197,3);
                    box(g,PAPER,x+16,277,156,78,5);
                    for(int j=0;j<6;j++) box(g,j%2==0?RED:GOLD,x+j*32,257,32,24,3);
                }
                stroke(g,PAPER,7,-20,514,1320,514);
            }
            default -> {
                box(g,mid,-70,66,1420,30,4);
                for(int x=25;x<1400;x+=211) {
                    box(g,mid,x,113,173,184,background.equals("hall")?85:5);
                    box(g,sky,x+9,125,155,161,background.equals("hall")?75:3);
                    stroke(g,PAPER,5,x+86,129,x+86,282);
                }
                box(g,far,-70,356,1420,49,2);
                if(background.equals("workshop")) for(int x=10;x<1400;x+=155)
                    box(g,GOLD,x,306,100,48,7);
            }
        }
    }

    static void object(Graphics2D g, String prop, double time, double ease) {
        switch(prop) {
            case "clock" -> {
                g.setColor(INK); g.fillOval(-76,-76,152,152);
                g.setColor(PAPER); g.fillOval(-68,-68,136,136);
                for(int i=0;i<12;i++) {
                    double a=i*Math.PI/6;
                    stroke(g,INK,4,(int)(54*Math.sin(a)),(int)(54*Math.cos(a)),
                            (int)(60*Math.sin(a)),(int)(60*Math.cos(a)));
                }
                stroke(g,INK,6,-27,-18,0,0,18,-45);
                stroke(g,RED,3,0,0,(int)(49*Math.sin(time)),(int)(-49*Math.cos(time)));
            }
            case "none" -> { }
            case String icon when icon.startsWith("icon:") -> IconArt.get(icon.substring(5)).drawAnimated(g, 230, time);
            case "amplitudes", "bit-pair", "qubit", "circuit", "double-gate", "error-chart", "hybrid-loop", "chip" -> {
                box(g,INK,-132,-84,264,168,16);
                g.setColor(PAPER);
                g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,17));
                switch (prop) {
                    case "amplitudes" -> {
                        g.drawString("AMPLITUDES",-110,-52);
                        int length=(int)(48*Math.min(1,time/1.1));
                        for(int row=0;row<2;row++) {
                            int y=-13+row*55;
                            g.setColor(PAPER); g.drawString(row==0?"0":"1",-107,y+5);
                            stroke(g,TEAL.brighter(),5,-65,y,-65+length,y);
                            int end=row==0?-65+2*length:-65;
                            stroke(g,row==0?GOLD:RED,5,-65+length,y+9,end,y+9);
                            int tip=row==0?-6:6;
                            stroke(g,row==0?GOLD:RED,3,end+tip,y+3,end,y+9,end+tip,y+15);
                            g.setColor(PAPER); g.drawString(row==0?"ADD":"CANCEL",50,y+6);
                        }
                    }
                    case "qubit" -> {
                        g.drawString("QUBIT STATE",-115,-56);
                        g.setColor(TEAL.brighter()); g.drawOval(-42,-43,86,86);
                        g.drawOval(-42,-11,86,22);
                        stroke(g,PAPER,2,0,-41,0,42);
                        stroke(g,GOLD,4,0,0,39,-5,32,-10);
                        g.setColor(PAPER); g.drawString("0",5,-29); g.drawString("1",4,61);
                    }
                    case "bit-pair" -> {
                        g.drawString("CLASSICAL BIT",-110,-47);
                        box(g,TEAL,-79,-20,158,65,32);
                        box(g,PAPER,time<.8?17:-74,-15,56,55,30);
                        g.setColor(INK); g.drawString(time<.8?"1":"0",time<.8?39:-52,18);
                    }
                    case "chip" -> {
                        for(int i=-45;i<=45;i+=18) {
                            stroke(g,GOLD,3,i,-49,i,49);
                            stroke(g,GOLD,3,-67,i,67,i);
                        }
                        box(g,TEAL,-54,-39,108,78,9); g.setColor(PAPER); g.drawString("QPU",-19,7);
                    }
                    case "error-chart" -> {
                        g.drawString("EXAMPLE · 100 RUNS",-110,-48);
                        box(g,TEAL,-94,-30,182,20,4); box(g,RED,-94,22,9,20,4);
                        g.setColor(PAPER); g.drawString("95 zeros",-94,9); g.drawString("5 ones",-94,62);
                    }
                    case "hybrid-loop" -> {
                        g.drawString("HYBRID LOOP",-105,-48);
                        box(g,TEAL,-110,-22,72,50,5); box(g,RED,38,-22,72,50,5);
                        stroke(g,GOLD,3,-34,-9,31,-9,22,-16);
                        stroke(g,GOLD,3,34,13,-31,13,-22,20);
                        g.setColor(PAPER); g.drawString("CPU",-92,10); g.drawString("QPU",54,10);
                    }
                    default -> {
                        g.drawString(prop.equals("circuit")?"ONE GATE":"TWO GATES",-109,-48);
                        stroke(g,PAPER,3,-84,8,104,8);
                        g.setColor(PAPER); g.drawString("0",-113,14);
                        int n=prop.equals("circuit")?1:2;
                        for(int i=0;i<n;i++){
                            int x=-62+i*68;
                            box(g,TEAL,x,-14,44,44,5); g.setColor(PAPER); g.drawString("H",x+15,14);
                        }
                        g.setColor(GOLD); g.fillOval((int)(-83+184*Math.min(1,time/2)),4,8,8);
                    }
                }
            }
            case "coin" -> {
                g.setColor(INK); g.fillOval(-67,-67,134,134);
                g.setColor(GOLD); g.fillOval(-62,-62,124,124);
                g.setColor(INK); g.setFont(new Font(Font.SERIF,Font.BOLD,72));
                g.drawString("H",-31,26);
            }
            case "calendar" -> {
                box(g,INK,-132,-81,264,162,12);
                box(g,PAPER,-127,-76,254,152,9);
                box(g,TEAL,-105,-39,140,24,8);
                box(g,RED,-35,8,140,24,8);
                stroke(g,INK,2,-35,-51,-35,52);
                stroke(g,INK,2,35,-51,35,52);
            }
            case "socks" -> {
                Color[] colors={TEAL,GOLD,RED};
                for (int i=0;i<3;i++) {
                    int x=-95+i*75;
                    stroke(g,INK,25,x,-39,x,20,x-19,31);
                    stroke(g,colors[i],19,x,-39,x,20,x-19,31);
                    stroke(g,PAPER,4,x-7,-30,x+7,-30);
                }
            }
            case "carton" -> {
                for (int i=0;i<2;i++) {
                    int x=-88+i*98, h=94+i*25;
                    box(g,INK,x,46-h,74,h,6);
                    box(g,i==0?TEAL:RED,x+3,49-h,68,h-6,5);
                    box(g,PAPER,x+5,47-h,64,10,2);
                    g.setColor(PAPER); g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,29));
                    g.drawString(i==0?"$3":"$4",x+13,18);
                }
            }
            case "route-choice", "map" -> {
                box(g,INK,-124,-83,248,166,14); box(g,PAPER,-119,-78,238,156,10);
                for(int x=-96;x<116;x+=46) stroke(g,new Color(190,201,177),6,x,-72,x+22,72);
                for(int y=-51;y<78;y+=38) stroke(g,new Color(190,201,177),6,-112,y,113,y-15);
                // The direct market route and the longer park path share endpoints.
                stroke(g,RED,5,-87,49,19,14,77,-45);
                box(g,GOLD,12,7,14,14,3);
                stroke(g,TEAL,8,-87,49,-25,35,-25,-25,77,-45);
                if (prop.equals("route-choice")) {
                    g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,21));
                    g.setColor(INK); g.drawString("A",21,32); g.drawString("B",-50,-19);
                    break;
                }
                double travel=Math.min(1,time/2.3)*3;
                int[] xs={-87,-25,-25,77}, ys={49,35,-25,-45};
                int n=Math.min(2,(int)travel);
                int x=(int)(xs[n]+(xs[n+1]-xs[n])*(travel-n));
                int y=(int)(ys[n]+(ys[n+1]-ys[n])*(travel-n));
                g.setColor(RED); g.fillOval(x-8,y-8,16,16);
            }
            case "sign" -> {
                box(g,INK,-6,-55,12,118,4); box(g,TEAL,-86,-83,172,58,10);
                stroke(g,PAPER,7,-45,-54,46,-54,28,-67);
                stroke(g,PAPER,7,46,-54,28,-41);
            }
            case "ticket" -> {
                box(g,INK,-97,-42,194,84,14); box(g,GOLD,-92,-37,184,74,11);
                for(int y=-33;y<35;y+=12) stroke(g,INK,2,42,y,42,y+5);
                stroke(g,INK,4,-74,-10,20,-10); stroke(g,INK,3,-74,6,-14,6);
            }
            default -> CharacterScene.prop(g,prop,0,0,1,time,ease,"cast-demo");
        }
    }

    void draw(Graphics2D screen, double t, double p) {
        if (graphic != null) {
            InfographicScene.draw(screen, graphic, label, light, t);
            return;
        }
        if (tableau != null) {
            TableauScene.draw(screen, this, tableau, t, p);
            return;
        }
        if (!myth.isEmpty()) {
            IcarusScene.draw(screen,myth,t,p);
            return;
        }
        double e=p*p*(3-2*p), pan=move.equals("pan")?42*(e-.5):0;
        Graphics2D bg=(Graphics2D)screen.create();
        bg.translate(pan*.4,0); backdrop(bg,t); bg.dispose();
        Graphics2D g=(Graphics2D)screen.create();
        g.translate(640+pan,330);
        double zoom=move.equals("push")?1+.06*e:1;
        g.scale(zoom,zoom);
        boolean insert=framing.equals("insert"), close=framing.equals("close");
        double scale=close?1.56:framing.equals("medium")?1.17:.94;
        int objectX=insert || cast.equals("both")?0:cast.equals("jo")?-135:135;
        Graphics2D item=(Graphics2D)g.create();
        int objectY = insert ? 0 : 70;
        if (prop.equals("ticket") && !insert && !cast.equals("both")) {
            objectX = cast.equals("jo") ? 88 : -88;
            objectY = close ? -9 : 33;
        }
        item.translate(objectX,objectY);
        if (!insert && (prop.equals("clock") || prop.equals("map"))) {
            box(item,INK,-6,20,12,124,4);
            box(item,INK,-25,140,50,7,5);
        }
        double size=insert?1.96:prop.equals("ticket")?.62:1.06;
        item.scale(size,size); object(item,prop,t,e); item.dispose();
        for (PlacedProp extra : extras) {
            Graphics2D placed = (Graphics2D)g.create();
            placed.translate(extra.x()*1280-640, extra.y()*720-330);
            placed.scale(extra.scale(), extra.scale());
            object(placed,extra.id(),t,e);
            placed.dispose();
        }
        for(String who:new String[]{"sam","jo"}) {
            if(!cast.equals("both") && !cast.equals(who)) continue;
            boolean sam=who.equals("sam");
            double x=cast.equals("both")?285:close?184:228;
            Graphics2D rig=(Graphics2D)g.create();
            rig.translate(sam?-x:x,218); rig.scale(scale,scale);
            CharacterScene.actor(rig,0,0,sam?1:-1,sam?TEAL:RED,sam,"",cast.equals("both") && !sam ? "chin" : pose,
                    cast.equals("both") && !sam && !mood.equals("happy") ? "thinking" : mood,
                    Math.sin(t*2+(sam?0:1.8)),t);
            rig.dispose();
        }
        g.dispose();
        if (cards.length > 0) {
            screen.setColor(PAPER);
            screen.fillRect(0,0,1280,720);
            for (int i = 0; i < 2; i++) {
                int x = 74 + i*580, k = i*4;
                box(screen,i == 0 ? INK : TEAL,x,152,550,390,28);
                screen.setColor(PAPER);
                screen.setFont(new Font(Font.SANS_SERIF,Font.BOLD,40));
                screen.drawString(cards[k],x+38,224);
                screen.setFont(new Font(Font.SANS_SERIF,Font.PLAIN,36));
                screen.drawString(cards[k+1],x+38,295);
                int value = (int)Math.round(Integer.parseInt(cards[k+3])*Math.min(t/1.15,1));
                screen.setFont(new Font(Font.SANS_SERIF,Font.BOLD,98));
                screen.drawString(value+" "+cards[k+2],x+38,452);
            }
        }
        if (!overlay.equals("none") && t>=.18 && (t<2.95 || !overlay.equals("keyword"))) {
            Graphics2D title=(Graphics2D)screen.create();
            title.setComposite(AlphaComposite.SrcOver);
            title.setFont(new Font(Font.SANS_SERIF,Font.BOLD,32));
            String[] labels=label.split("\\|");
            int x=74;
            for(int i=0;i<labels.length;i++) {
                if(i>0) {
                    if(overlay.equals("sequence")) {
                        stroke(title,INK,5,x-3,84,x+35,84,x+24,75);
                        stroke(title,INK,5,x+35,84,x+24,93);
                    } else stroke(title,RED,5,x+23,68,x+12,101);
                    x+=51;
                }
                int w=title.getFontMetrics().stringWidth(labels[i])+40;
                box(title,i==0?INK:TEAL,x,55,w,59,15);
                title.setColor(PAPER); title.drawString(labels[i],x+20,96); x+=w+10;
            }
            title.dispose();
        }
    }
}
