"""Thumbnail template (wave 3 E4): a real photo, a dark grade, a yellow strip of 2-4 words and a red circle or arrow.

Thumbnails stay hand-made and never use the stick-figure silhouettes; this only makes each one a matter of minutes.

    python3 thumbnail.py photo.jpg "STILL PAYING" out.png --circle 0.62,0.40,0.16
    python3 thumbnail.py photo.jpg "THE PRICE" out.png --arrow 0.30,0.80,0.55,0.45 --focus 0.6,0.4 --side right

Points are shares of the 1280x720 frame (0-1), so the same numbers work whatever the photo's size.
"""

import argparse
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

SIZE = (1280, 720)
YELLOW = (255, 214, 0)
INK = (12, 12, 12)
RED = (226, 32, 32)
WHITE = (255, 255, 255)
FONT = Path(__file__).resolve().parents[1] / "animator" / "public" / "fonts" / "Oswald-Variable.ttf"
STRIP_HEIGHT = 0.2   # the yellow strip's share of the frame's height
MIN_WORDS, MAX_WORDS = 2, 4


def words_problem(words):
    count = len(words.split())
    return None if MIN_WORDS <= count <= MAX_WORDS else f"use {MIN_WORDS} to {MAX_WORDS} words on the strip, not {count}"


def cover(photo, focus=(0.5, 0.5)):
    """Crop the photo to 16:9 around the focus point (shares of the photo) and scale it to the frame."""
    width, height = photo.size
    target = SIZE[0] / SIZE[1]
    if width / height > target:
        crop_w, crop_h = round(height * target), height
    else:
        crop_w, crop_h = width, round(width / target)
    left = min(max(round(focus[0] * width - crop_w / 2), 0), width - crop_w)
    top = min(max(round(focus[1] * height - crop_h / 2), 0), height - crop_h)
    return photo.crop((left, top, left + crop_w, top + crop_h)).resize(SIZE, Image.LANCZOS)


def grade(frame):
    """Darker and punchier, with a vignette, so the yellow and red carry at phone size."""
    frame = ImageEnhance.Brightness(frame).enhance(0.62)
    frame = ImageEnhance.Contrast(frame).enhance(1.25)
    frame = ImageEnhance.Color(frame).enhance(0.9)
    mask = Image.new("L", SIZE, 0)
    ImageDraw.Draw(mask).ellipse((-SIZE[0] * 0.15, -SIZE[1] * 0.2, SIZE[0] * 1.15, SIZE[1] * 1.2), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(120))
    return Image.composite(frame, Image.new("RGB", SIZE, (0, 0, 0)), mask)


def font(size):
    face = ImageFont.truetype(str(FONT), size)
    try:
        face.set_variation_by_name("Bold")
    except (OSError, ValueError):
        pass  # a static font, or one without the named style: use it as it is
    return face


def strip(frame, words, side="left"):
    """The yellow strip with the words in black capitals, at the foot of the frame on one side."""
    draw = ImageDraw.Draw(frame)
    text = words.upper()
    height = round(SIZE[1] * STRIP_HEIGHT)
    size = round(height * 0.78)
    face = font(size)
    while draw.textlength(text, font=face) > SIZE[0] * 0.62 and size > 40:
        size -= 4
        face = font(size)
    pad = round(height * 0.35)
    width = round(draw.textlength(text, font=face)) + 2 * pad
    top = SIZE[1] - height - round(SIZE[1] * 0.07)
    left = round(SIZE[0] * 0.04) if side == "left" else SIZE[0] - width - round(SIZE[0] * 0.04)
    draw.rectangle((left, top, left + width, top + height), fill=YELLOW)
    box = draw.textbbox((0, 0), text, font=face)
    draw.text((left + pad, top + (height - (box[3] - box[1])) / 2 - box[1]), text, font=face, fill=INK)
    return (left, top, left + width, top + height)


def circle(frame, cx, cy, r):
    """A red ring with a thin white edge around the thing to look at."""
    draw = ImageDraw.Draw(frame)
    x, y, radius = cx * SIZE[0], cy * SIZE[1], r * SIZE[1]
    width = max(8, round(SIZE[1] * 0.018))
    draw.ellipse((x - radius - 3, y - radius - 3, x + radius + 3, y + radius + 3), outline=WHITE, width=width + 6)
    draw.ellipse((x - radius, y - radius, x + radius, y + radius), outline=RED, width=width)


def arrow(frame, x1, y1, x2, y2):
    """A thick red arrow from (x1, y1) to its head at (x2, y2), edged in white."""
    draw = ImageDraw.Draw(frame)
    a, b = (x1 * SIZE[0], y1 * SIZE[1]), (x2 * SIZE[0], y2 * SIZE[1])
    angle = math.atan2(b[1] - a[1], b[0] - a[0])
    head, spread, width = SIZE[1] * 0.09, math.radians(28), max(12, round(SIZE[1] * 0.026))
    neck = (b[0] - head * 0.8 * math.cos(angle), b[1] - head * 0.8 * math.sin(angle))
    tip = [b, (b[0] - head * math.cos(angle - spread), b[1] - head * math.sin(angle - spread)),
           (b[0] - head * math.cos(angle + spread), b[1] - head * math.sin(angle + spread))]
    middle = (sum(x for x, _ in tip) / 3, sum(y for _, y in tip) / 3)
    for colour, extra, grow in ((WHITE, 8, 1.2), (RED, 0, 1.0)):
        draw.line([a, neck], fill=colour, width=width + extra)
        draw.polygon([(middle[0] + (x - middle[0]) * grow, middle[1] + (y - middle[1]) * grow) for x, y in tip],
                     fill=colour)


def make(photo_path, words, output, *, focus=(0.5, 0.5), side="left", ring=None, pointer=None):
    problem = words_problem(words)
    if problem:
        raise ValueError(problem)
    with Image.open(photo_path) as photo:
        frame = grade(cover(photo.convert("RGB"), focus))
    if ring:
        circle(frame, *ring)
    if pointer:
        arrow(frame, *pointer)
    strip(frame, words, side)
    frame.save(output, quality=92)
    return output


def numbers(count):
    def parse(text):
        values = [float(part) for part in text.split(",")]
        if len(values) != count or not all(0 <= value <= 1 for value in values):
            raise argparse.ArgumentTypeError(f"give {count} numbers between 0 and 1, joined by commas")
        return values
    return parse


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("photo", type=Path)
    parser.add_argument("words", help="2 to 4 words for the yellow strip")
    parser.add_argument("output", type=Path)
    parser.add_argument("--focus", type=numbers(2), default=[0.5, 0.5], help="x,y in the photo to keep in frame")
    parser.add_argument("--side", choices=("left", "right"), default="left", help="where the yellow strip sits")
    parser.add_argument("--circle", type=numbers(3), help="x,y,radius of a red ring (radius as a share of height)")
    parser.add_argument("--arrow", type=numbers(4), help="x1,y1,x2,y2 of a red arrow, its head at x2,y2")
    args = parser.parse_args(argv)
    try:
        make(args.photo, args.words, args.output, focus=args.focus, side=args.side, ring=args.circle,
             pointer=args.arrow)
    except ValueError as error:
        parser.exit(1, f"{error}\n")
    print(args.output)


if __name__ == "__main__":
    main()
