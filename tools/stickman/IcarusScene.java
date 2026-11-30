import java.awt.*;
import java.awt.geom.*;

// Painted Aegean landscapes and articulated feather wings. Positions are in film coordinates.
final class IcarusScene {
    /** Shot IDs this drawer handles; reported by StickmanFrames --capabilities. */
    static final java.util.Set<String> SHOTS = java.util.Set.of("island", "craft", "down", "warning", "launch",
            "flight", "climb", "melt", "fall", "search");
    static final Color NIGHT=new Color(35,51,68), DEEP=new Color(33,83,94),
            JADE=new Color(83,147,146), MIST=new Color(155,188,176),
            HONEY=new Color(234,170,82), BONE=new Color(250,230,185),
            CLAY=new Color(183,93,66), SKIN=new Color(216,151,101);

    static void poly(Graphics2D g,Color c,double... xy) {
        Path2D path=new Path2D.Double();
        path.moveTo(xy[0],xy[1]);
        for(int i=2;i<xy.length;i+=2)path.lineTo(xy[i],xy[i+1]);
        path.closePath(); g.setColor(c);g.fill(path);
    }
    static void dot(Graphics2D g,Color c,double x,double y,double rx,double ry) {
        g.setColor(c);g.fill(new Ellipse2D.Double(x-rx,y-ry,rx*2,ry*2));
    }
    static void line(Graphics2D g,Color c,float w,double... xy) {
        Path2D path=new Path2D.Double();path.moveTo(xy[0],xy[1]);
        for(int i=2;i<xy.length;i+=2)path.lineTo(xy[i],xy[i+1]);
        g.setColor(c);g.setStroke(new BasicStroke(w,BasicStroke.CAP_ROUND,BasicStroke.JOIN_ROUND));g.draw(path);
    }
    static Graphics2D at(Graphics2D base,double x,double y,double scale,double rotation) {
        Graphics2D g=(Graphics2D)base.create();g.translate(x,y);g.scale(scale,scale);g.rotate(rotation);return g;
    }
    static void feather(Graphics2D base,double x,double y,double length,double angle,Color color) {
        Graphics2D g=at(base,x,y,length/90,angle);
        Path2D leaf=new Path2D.Double();
        leaf.moveTo(0,0);leaf.quadTo(8,-23,88,-8);leaf.quadTo(48,16,0,0);
        g.setColor(color);g.fill(leaf);
        line(g,new Color(110,82,70,150),1.8f,-4,1,32,-2,84,-8);
        for(int j=1;j<5;j++)line(g,new Color(110,82,70,100),1,12*j,-j,12*j+8,-8-j);
        g.dispose();
    }
    static void wing(Graphics2D base,double x,double y,double angle,boolean far,double loss) {
        Graphics2D g=at(base,x,y,far?.86:1,angle);
        Color primary=far?new Color(171,133,101):BONE;
        int remaining=10-(int)(loss*8);
        for(int j=0;j<remaining;j++){
            double s=j/9.;
            feather(g,-s*40,-s*13,74+63*s,2.59+.54*s,primary);
        }
        for(int j=0;j<7-(int)(loss*5);j++)
            feather(g,-5*j,-2*j,42+5*j,2.62+j*.06,far?CLAY:HONEY);
        line(g,far?NIGHT:CLAY,5,0,0,-21,-6,-43,-12);
        g.dispose();
    }
    static void flyer(Graphics2D base,double x,double y,double size,double tilt,boolean father,
                      double phase,double loss) {
        Graphics2D g=at(base,x,y,size,tilt);
        double flap=Math.sin(phase);
        wing(g,-2,-13,1.00+.42*flap,true,loss);
        line(g,SKIN,7,-12,17,-34,33,-53,36);
        line(g,SKIN.darker(),7,0,17,-17,38,-38,45);
        poly(g,father?DEEP:CLAY,-10,-21,12,-17,16,-4,2,28,-33,22);
        poly(g,father?JADE:HONEY,-12,-17,-6,-17,-1,11,-25,18);
        dot(g,SKIN,17,-28,12,15);
        poly(g,SKIN,25,-31,34,-25,24,-23);
        dot(g,NIGHT,15,-37,13,8);dot(g,NIGHT,6,-32,6,7);
        if(father)poly(g,NIGHT,13,-23,28,-23,21,-10,12,-15);
        dot(g,NIGHT,24,-30,1.6,1.8);
        line(g,SKIN,5,9,-10,26,-3,40,-8+flap*4);
        wing(g,-8,-9,.27+.55*flap,false,loss);
        g.dispose();
    }
    static void shoreFigure(Graphics2D base,double x,double y,double size,boolean father,double time) {
        Graphics2D g=at(base,x,y,size,0);
        line(g,SKIN,7,-9,-33,-12,-4,-3,-4);
        line(g,SKIN,7,7,-32,13,-4,21,-4);
        poly(g,father?DEEP:CLAY,-15,-80,12,-80,20,-31,-19,-31);
        dot(g,SKIN,1,-93,13,16);dot(g,NIGHT,-2,-103,14,8);
        poly(g,SKIN,11,-96,19,-90,11,-88);
        if(father)poly(g,NIGHT,-3,-87,13,-88,7,-74);
        line(g,SKIN,5,8,-72,25,-63,43,-76-6*Math.sin(time));
        wing(g,-11,-68,1.24,true,0);
        g.dispose();
    }
    static void gull(Graphics2D g,double x,double y,double size,double phase) {
        double lift=Math.sin(phase)*10;
        line(g,NIGHT,2.5f,x-size,y+lift,x-size*.42,y-3,x,y+4,x+size*.43,y-4,x+size,y+lift);
    }
    static void coast(Graphics2D g,double t,double p,boolean high,boolean evening) {
        Color top=evening?new Color(167,122,128):high?new Color(62,114,145):new Color(112,167,174);
        g.setPaint(new GradientPaint(0,0,top,210,540,evening?new Color(250,187,126):BONE));
        g.fillRect(0,0,1280,720);
        int horizon=high?550:395;
        double sy=evening?270:high?133:158;
        for(int j=3;j>=0;j--)dot(g,j==0?BONE:new Color(255,213,140,35),948,sy,57+j*20,57+j*20);
        for(int j=0;j<4;j++){
            double x=80+330*j-52*p; int y=140+((j*97)%155);
            poly(g,new Color(248,227,196,90),x,y,x+52,y-11,x+105,y-8,x+150,y-2,x+198,y+1,x+70,y+3);
        }
        poly(g,MIST,0,horizon,0,horizon-25,108,horizon-42,205,horizon-14,389,horizon-68,
                475,horizon-47,603,horizon-10,798,horizon-36,939,horizon-17,1134,horizon-48,1280,horizon-23,1280,horizon);
        g.setPaint(new GradientPaint(0,horizon,JADE,0,720,DEEP));g.fillRect(0,horizon,1280,720-horizon);
        for(int i=0;i<95;i++){
            double depth=((i*41)%97)/97.;
            double waveY=horizon+4+depth*depth*(716-horizon);
            double xx=(i*109+t*(4+depth*12))%1380-55;
            double w=7+33*depth;
            line(g,new Color(212,225,194,(int)(65+depth*47)),(float)(1+depth),xx,waveY,xx+w*.6,waveY-1.8,xx+w,waveY);
        }
    }
    static void cliff(Graphics2D g,double shift) {
        Graphics2D land=at(g,shift,0,1,0);
        poly(land,new Color(132,96,82),-140,258,156,259,248,289,345,296,295,345,268,349,229,448,190,463,111,624,-140,690);
        poly(land,CLAY,-100,279,162,280,283,300,214,337,161,422,66,474,-100,577);
        for(int i=0;i<5;i++)line(land,new Color(120,74,67),3,39*i-30,335,39*i-51,386,39*i-59,398);
        for(int i=0;i<4;i++){
            double x=-53+i*49;
            poly(land,BONE,x,166,x+24,166,x+19,255,x+3,255);
        }
        poly(land,HONEY,-71,167,18,109,163,156,167,171);
        poly(land,BONE,-78,263,162,261,184,279,-97,283);
        land.dispose();
    }
    static void workshop(Graphics2D g,double p) {
        g.setPaint(new GradientPaint(0,0,NIGHT,1160,710,new Color(114,76,67)));g.fillRect(0,0,1280,720);
        for(int j=0;j<4;j++){
            int x=75+326*j;
            g.setColor(new Color(163,183,164));g.fillRoundRect(x,64,157,259,154,150);
            g.setColor(JADE);g.fillRect(x,214,157,82);
        }
        poly(g,new Color(111,67,53),0,428,1280,392,1280,720,0,720);
        for(int j=0;j<6;j++)line(g,new Color(157,102,74),3,-10,459+j*40,1280,418+j*42);
        poly(g,new Color(255,211,132,34),85,211,220,211,930+25*p,720,320,720);
    }
    static void draw(Graphics2D g,String shot,double t,double p) {
        double ease=p*p*(3-2*p), phase=t*3.4;
        boolean evening=shot.equals("search") || shot.equals("fall");
        coast(g,t,p,shot.equals("climb")||shot.equals("melt"),evening);
        switch(shot) {
            case "island" -> {
                cliff(g,-36*ease);
                gull(g,234+590*p,190-43*Math.sin(p*Math.PI),32,t*3.5);
                gull(g,160+460*p,222-29*Math.sin(p*Math.PI),17,t*3.5+.8);
            }
            case "craft" -> {
                workshop(g,p);
                for(int i=0;i<12;i++){
                    double join=Math.min(1,Math.max(0,2.6*p-i*.105));
                    feather(g,265+i*44+65*(1-join),450-i*8-160*(1-join),125+i*8,-.85+i*.044,BONE);
                }
                line(g,HONEY,13,247,461,407,432,635,390,750,369);
                dot(g,HONEY,877,448,40,21);
            }
            case "down" -> {
                workshop(g,p);
                Graphics2D kid=at(g,514,417,2.8,-.17);
                dot(kid,SKIN,0,-27,25,29);dot(kid,NIGHT,-5,-46,26,13);
                poly(kid,SKIN,18,-31,34,-22,17,-19);dot(kid,NIGHT,15,-29,2,3);
                poly(kid,CLAY,-18,0,13,0,36,73,-37,73);
                line(kid,SKIN,9,13,10,44,20,65,-8-9*Math.sin(t*2));
                kid.dispose();
                feather(g,688+135*p,269+36*Math.sin(t*2),101,-.4+t*.55,BONE);
            }
            case "warning" -> {
                Graphics2D ledge=at(g,12,48,1.65,0);
                cliff(ledge,0); ledge.dispose();
                shoreFigure(g,238,476,1.65,true,t);
                shoreFigure(g,431,519,1.36,false,t+.4);
                gull(g,1014,350,19,t*3);
            }
            case "launch" -> {
                cliff(g,-40-150*ease);
                flyer(g,240+630*p,264+79*Math.sin(Math.PI*p)-41*p,1.32,-.25,true,phase,0);
                double b=Math.max(0,(p-.12)/.88);
                flyer(g,208+625*b,277+102*Math.sin(Math.PI*b)-12*b,1.12,-.18,false,phase+.8,0);
            }
            case "flight" -> {
                flyer(g,722+145*p,305+14*Math.sin(phase*.5),1.38,-.08,true,phase,0);
                flyer(g,335+216*p,357+20*Math.sin(phase*.5+.8),1.56,-.12,false,phase+.7,0);
            }
            case "climb" -> {
                flyer(g,502+315*p,475+9*Math.sin(phase),.68,0,true,phase,0);
                flyer(g,316+480*p,402-242*ease,1.44,-.52,false,phase*1.3,0);
            }
            case "melt" -> {
                flyer(g,701+43*p,339+25*p,2.48,.05+p*.36,false,phase*.6,ease);
                for(int i=0;i<11;i++){
                    double q=(p*1.4-i*.085);
                    if(q<0)continue;
                    feather(g,557-243*q+i*9,315+201*q*q+i*5,59+i%4*9,1.6+q*5+i*.56,BONE);
                    dot(g,HONEY,580+i*13-25*q,343+190*q*q,3,5);
                }
            }
            case "fall" -> {
                double f=Math.min(1,p/.72);
                if (f<1) flyer(g,699+85*f,142+252*f*f,.74,.19+1.21*f,false,phase,1);
                if(p>.68){
                    double r=(p-.68)/.32;
                    g.setColor(new Color(242,229,192,(int)(220*(1-r))));
                    g.setStroke(new BasicStroke(4));g.draw(new Ellipse2D.Double(783-110*r,393-12*r,220*r,24*r));
                }
                feather(g,480-72*p,205+119*p,61,2+p*4,BONE);
            }
            case "search" -> {
                flyer(g,310+265*p,310+23*Math.sin(t*.8),1.07,.19,true,phase*.68,0);
                for(int i=0;i<6;i++)feather(g,390+i*109-35*p,478+(i%3)*39+4*Math.sin(phase*.6+i),
                        42+i*4,.05*Math.sin(t+i)-.23,BONE);
            }
        }
    }
}
