"""Wave 3 D4: name cards show a real face first and a silhouette only when there is none."""

import pytest

import compile_topic


def beat(**show):
    return {"id": "azhar", "say": "Masood Azhar was one of the three men released."}, {
        "type": "person", "name": "Masood Azhar", "role": "Released in exchange", **show}


class Finder:
    def __init__(self, results):
        self.results, self.used = results, []

    def pick(self, query, pending=()):
        skipped = {item[0]["src"] for item in pending}
        return next(((photo, {photo["src"]}, None) for photo in self.results.get(query, []) if photo["src"] not in skipped),
                    None)

    def use(self, choice):
        self.used.append(choice[0]["src"])


def photo(name):
    return {"src": f"images/search/{name * 64}.jpg", "title": name, "author": "A", "licence": "CC BY 4.0",
            "licence_url": "https://creativecommons.org/licenses/by/4.0/", "file_url": "https://example.org/" + name,
            "source": "Openverse"}


def faces(monkeypatch, verdicts):
    monkeypatch.setattr(compile_topic, "face_focus", lambda path: verdicts[path.name[0]])


def test_the_first_search_result_with_a_clear_face_fills_the_card(monkeypatch):
    faces(monkeypatch, {"a": (False, None), "b": (True, [0.4, 0.3])})
    finder = Finder({"Masood Azhar": [photo("a"), photo("b")]})
    person = compile_topic.person_scene(*beat(pose="front"), finder, {}, [])["person"]
    assert person["photo"]["src"] == photo("b")["src"] and person["photo"]["focus"] == [0.4, 0.3]
    assert "silhouette" not in person and finder.used == [photo("b")["src"]]


def test_without_a_face_the_card_keeps_its_silhouette_and_says_why(monkeypatch):
    faces(monkeypatch, {"a": (False, None)})
    notes = []
    person = compile_topic.person_scene(*beat(), Finder({"Masood Azhar": [photo("a")]}), {}, notes)["person"]
    assert person["silhouette"] == "front" and "no free photo" in notes[0]


def test_no_detector_means_no_search_photo(monkeypatch):
    faces(monkeypatch, {"a": (None, None)})
    notes = []
    person = compile_topic.person_scene(*beat(), Finder({"Masood Azhar": [photo("a")]}), {}, notes)["person"]
    assert "photo" not in person and "opencv-python-headless" in notes[0]


def test_unknown_people_rows_cast_and_face_false_stay_silhouettes(monkeypatch):
    faces(monkeypatch, {"a": (True, [0.5, 0.3])})
    finder = Finder({"Masood Azhar": [photo("a")]})
    for show in ({"unknown": True}, {"face": False}, {"cast": "ram"}):
        assert "photo" not in compile_topic.person_scene(*beat(**show), finder, {}, [])["person"]


def test_a_written_face_search_must_find_a_face(monkeypatch):
    faces(monkeypatch, {"a": (False, None)})
    with pytest.raises(ValueError, match="clear face"):
        compile_topic.person_scene(*beat(face={"search": "Azhar 1999"}), Finder({"Azhar 1999": [photo("a")]}), {}, [])
