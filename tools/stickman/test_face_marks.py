import unittest
from unittest import mock

import photo_marks

SIZE = (1000, 800)


def media(*marks):
    return {"marks": [dict(mark) for mark in marks]}


class ReviewFacesTest(unittest.TestCase):
    def test_no_detector_changes_nothing(self):
        item = media({"kind": "circle", "x": 0.2, "y": 0.2, "r": 0.05, "label": "JP"})
        self.assertEqual(photo_marks.review_faces("b1", item, None, SIZE), [])
        self.assertEqual(item["marks"][0]["x"], 0.2)

    def test_a_one_face_portrait_is_never_circled(self):
        item = media({"kind": "circle", "x": 0.5, "y": 0.4, "r": 0.2})
        with self.assertRaisesRegex(ValueError, "portrait"):
            photo_marks.review_faces("b1", item, [(0.3, 0.2, 0.4, 0.45)], SIZE)

    def test_a_name_tag_needs_a_face_under_it(self):
        item = media({"kind": "circle", "x": 0.9, "y": 0.9, "r": 0.05, "label": "Morarji Desai"})
        with self.assertRaisesRegex(ValueError, "no face"):
            photo_marks.review_faces("b1", item, [(0.1, 0.1, 0.08, 0.1), (0.4, 0.1, 0.08, 0.1)], SIZE)

    def test_a_circle_on_a_nose_moves_to_ring_the_face(self):
        item = media({"kind": "circle", "x": 0.15, "y": 0.18, "r": 0.01, "label": "JP"})
        notes = photo_marks.review_faces("b1", item, [(0.1, 0.1, 0.08, 0.1), (0.4, 0.1, 0.08, 0.1)], SIZE)
        mark = item["marks"][0]
        self.assertEqual((mark["x"], mark["y"]), (0.14, 0.15))
        self.assertGreater(mark["r"], 0.05)
        self.assertEqual(len(notes), 1)

    def test_a_well_placed_circle_stays(self):
        item = media({"kind": "circle", "x": 0.14, "y": 0.15, "r": 0.08})
        self.assertEqual(photo_marks.review_faces("b1", item, [(0.1, 0.1, 0.08, 0.1), (0.4, 0.1, 0.08, 0.1)], SIZE), [])

    def test_unlabelled_circle_away_from_faces_is_left_alone(self):
        item = media({"kind": "circle", "x": 0.8, "y": 0.8, "r": 0.05})
        photo_marks.review_faces("b1", item, [(0.1, 0.1, 0.08, 0.1), (0.4, 0.1, 0.08, 0.1)], SIZE)
        self.assertEqual(item["marks"][0]["x"], 0.8)

    def test_face_boxes_is_none_without_opencv(self):
        with mock.patch.dict("sys.modules", {"cv2": None}):
            self.assertIsNone(photo_marks.face_boxes("missing.png"))


if __name__ == "__main__":
    unittest.main()
