"""Wave 3 E4: the thumbnail template."""
from PIL import Image
import pytest

import thumbnail


def photo(path, size=(1600, 900)):
    Image.new("RGB", size, (180, 170, 150)).save(path)
    return path


def test_a_thumbnail_is_1280_by_720_darker_than_the_photo_with_a_yellow_strip_and_a_red_ring(tmp_path):
    out = thumbnail.make(photo(tmp_path / "p.jpg"), "Still paying", tmp_path / "t.png", ring=(0.66, 0.4, 0.15))
    image = Image.open(out).convert("RGB")
    assert image.size == thumbnail.SIZE
    assert sum(image.getpixel((640, 120))) < sum((180, 170, 150))
    yellow = [image.getpixel((x, 600)) for x in range(60, 400, 20)]
    assert any(pixel[0] > 230 and pixel[1] > 190 and pixel[2] < 60 for pixel in yellow)
    ring = image.getpixel((round(0.66 * 1280 + 0.15 * 720 - 6), round(0.4 * 720)))
    assert ring[0] > 180 and ring[1] < 90


def test_a_tall_photo_is_cropped_around_its_focus_and_an_arrow_draws(tmp_path):
    out = thumbnail.make(photo(tmp_path / "p.jpg", (600, 1200)), "The price", tmp_path / "t.png",
                         focus=(0.5, 0.2), side="right", pointer=(0.2, 0.2, 0.5, 0.5))
    assert Image.open(out).size == thumbnail.SIZE


@pytest.mark.parametrize("words", ["one", "far too many words here"])
def test_the_strip_takes_two_to_four_words(tmp_path, words):
    with pytest.raises(ValueError):
        thumbnail.make(photo(tmp_path / "p.jpg"), words, tmp_path / "t.png")
