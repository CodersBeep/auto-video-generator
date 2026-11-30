import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

class RouteThumbnail {
    public static void main(String[] args) throws Exception {
        boolean series = args.length > 1 && args[1].equals("series");
        BufferedImage img = new BufferedImage(1280,720,BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_ON);
        g.setPaint(new GradientPaint(0,0,StoryboardScene.PAPER,1280,720,StoryboardScene.GOLD));
        g.fillRect(0,0,1280,720);
        for (boolean sam : new boolean[]{true,false}) {
            Graphics2D cast = (Graphics2D)g.create();
            cast.translate(sam ? 209 : 1060, 625);
            cast.scale(1.67,1.67);
            CharacterScene.actor(cast,0,0,sam?1:-1,sam?StoryboardScene.TEAL:StoryboardScene.RED,
                    sam,"",sam?"open":"chin",sam?"happy":"thinking",.2,.4);
            cast.dispose();
        }
        StoryboardScene.box(g,StoryboardScene.INK,412,213,456,240,64);
        g.setColor(StoryboardScene.PAPER);
        g.setFont(new Font(Font.MONOSPACED,Font.BOLD,148));
        String face = series ? "?/5" : "8:00";
        g.drawString(face,640-g.getFontMetrics().stringWidth(face)/2,380);
        g.setColor(StoryboardScene.INK);
        g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,92));
        String title=series ? "BEAT JO’S SCORE" : "SHORTER ≠ FASTER";
        g.drawString(title,(1280-g.getFontMetrics().stringWidth(title))/2,129);
        g.dispose();
        ImageIO.write(img,"png",new File(args[0]));
    }
}
