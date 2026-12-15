"""A full-frame number keeps its counting and reading time when the real voice is faster than the estimate."""
import remotion_render
import slot_timing


def test_a_full_frame_number_takes_the_time_it_needs_from_the_picture_before_it():
    number = {"duration": 2.0, "number": {"value": 4, "layout": "full", "start": 0.3, "duration": 1.7}}
    assert slot_timing.reading_need(number, remotion_render.SLOT_FITS) == round(0.3 + remotion_render.NUMBER_READ, 3)
    over = {"duration": 2.0, "number": {"value": 4, "layout": "over", "start": 0.3, "duration": 1.7}}
    assert slot_timing.reading_need(over, remotion_render.SLOT_FITS) == 0
