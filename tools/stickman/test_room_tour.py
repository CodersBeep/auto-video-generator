"""Room tours: a story that stays in one place walks through its rooms instead of one backdrop (places.tour)."""
import collections
import unittest

import director
import places

CATALOG = director.manifest()


def scene(sid, narration, actors, place="underworld", **extra):
    return {"id": sid, "narration": narration, "duration": 5.0, "setting": {"id": place, "time": "night"},
            "actors": [{"id": who} for who in actors], "props": [], "timeline": [], "camera": [], **extra}


def story(scenes, tradition="Indian"):
    return {"format": "story", "tradition": tradition, "scenes": scenes}


def views(episode):
    return [s["setting"].get("room") for s in episode["scenes"]]


class RoomTour(unittest.TestCase):
    def test_long_stay_uses_several_views_and_none_dominates(self):
        scenes = [scene(f"s{i}", "They spoke.", ["boy"] if i % 3 else ["boy", "king"]) for i in range(1, 25)]
        episode = story(scenes)
        places.tour(episode, CATALOG)
        counts = collections.Counter(views(episode))
        self.assertGreaterEqual(len(counts), 4)
        self.assertLessEqual(max(counts.values()), 8)

    def test_first_shot_shows_the_place_itself(self):
        episode = story([scene("s1", "He arrived.", ["boy"]), scene("s2", "He looked round.", ["boy"])])
        places.tour(episode, CATALOG)
        self.assertIsNone(views(episode)[0])

    def test_named_room_wins(self):
        episode = story([scene("s1", "He arrived.", ["boy"]), scene("s2", "He sat at the door and waited.", ["boy"])])
        places.tour(episode, CATALOG)
        self.assertEqual("gate", views(episode)[1])

    def test_prison_only_when_named(self):
        scenes = [scene(f"s{i}", "They spoke.", [["boy"], ["king"], ["boy", "king"]][i % 3]) for i in range(1, 40)]
        episode = story(scenes)
        places.tour(episode, CATALOG)
        self.assertNotIn("prison", views(episode))

    def test_shots_of_one_line_share_a_view(self):
        scenes = [scene("s1", "He arrived.", ["boy"])] + [scene(f"s2{c}", "One day.", ["boy"]) for c in "abc"] \
            + [scene(f"s{i}", "They spoke.", ["boy"]) for i in range(3, 12)]
        episode = story(scenes)
        places.tour(episode, CATALOG)
        self.assertEqual(1, len(set(views(episode)[1:4])))

    def test_continue_cut_keeps_its_view(self):
        scenes = [scene(f"s{i}", "They spoke.", ["boy"]) for i in range(1, 12)]
        for s in scenes[1:]:
            s["transition_in"] = "continue"
        episode = story(scenes)
        places.tour(episode, CATALOG)
        self.assertEqual(1, len(set(views(episode))))

    def test_director_room_is_kept(self):
        episode = story([scene("s1", "He arrived.", ["boy"]), scene("s2", "They spoke.", ["boy"])])
        episode["scenes"][1]["setting"]["room"] = "throne"
        places.tour(episode, CATALOG)
        self.assertEqual("throne", views(episode)[1])

    def test_people_go_back_to_their_room(self):
        scenes = [scene("s1", "He arrived.", ["boy"]), scene("s2", "The king spoke.", ["boy", "king"]),
                  scene("s3", "Far away, his father wept.", ["father"], place="ashram"),
                  scene("s4", "The king spoke again.", ["boy", "king"])]
        episode = story(scenes)
        places.tour(episode, CATALOG)
        self.assertEqual(views(episode)[1], views(episode)[3])

    def test_places_without_rooms_get_other_views(self):
        episode = story([scene(f"s{i}", "They walked.", ["boy"], place="hill-road") for i in range(1, 15)])
        places.tour(episode, CATALOG)
        shown = [s["setting"].get("view") for s in episode["scenes"]]
        self.assertIsNone(shown[0])
        self.assertGreaterEqual(len(set(shown)), 3)
        self.assertTrue(all(s["setting"].get("room") is None for s in episode["scenes"]))

    def test_images_untouched(self):
        imaged = story([scene(f"s{i}", "They spoke.", ["boy"]) for i in range(1, 10)])
        for s in imaged["scenes"]:
            s["setting"]["image"] = {"src": "x.png"}
        self.assertEqual(0, places.tour(imaged, CATALOG))

    def test_herds_stay_outdoors(self):
        scenes = [scene(f"s{i}", "The cows grazed.", ["sage"], place="ashram") for i in range(1, 15)]
        for s in scenes:
            s["props"] = [{"id": "cow-1", "kind": "cow"}]
        episode = story(scenes)
        places.tour(episode, CATALOG)
        rooms = CATALOG["rooms"]
        self.assertTrue(all(v is None or rooms[v].get("outdoor") for v in views(episode)))

    def test_explainers_untouched(self):
        episode = {"format": "explainer", "scenes": [scene(f"s{i}", "x", ["boy"]) for i in range(1, 10)]}
        self.assertEqual(0, places.tour(episode, CATALOG))


if __name__ == "__main__":
    unittest.main()
