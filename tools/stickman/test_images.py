"""Recorded source responses and offline photo compilation."""
from copy import deepcopy
from dataclasses import replace
from io import BytesIO
import json
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

import pytest

import clips
import commons
import compile_topic
import images
import narration
import quality_gate
import shot_pacing
import youtube_packaging

FIXTURES = Path(__file__).parent / "fixtures"
COMMONS = json.loads((FIXTURES / "commons-ellora-imageinfo.json").read_text())
# Cropped captures from Openverse, The Met, the AIC API documentation, the LOC
# API tutorial notebook, and the Smithsonian Open Access data export.
RESPONSES = json.loads((FIXTURES / "image-sources.json").read_text())
JPEG_HEADER = bytes.fromhex("ffd8 ffc0 0011 08 0438 0780 03 01 11 00 02 11 00 03 11 00 ffd9")

SAY = ("The courtyard opens where workers removed the basalt. Below the path, visitors can see the deep trenches "
       "around the temple and the stone bridge over the cliff.")
EXAMPLE = Path(__file__).parent / "topics" / "kailasa-ellora-photos.json"


@pytest.fixture(autouse=True)
def offline(tmp_path, monkeypatch):
    def forbidden(*args, **kwargs):
        pytest.fail("unexpected network request")

    monkeypatch.setattr(images, "urlopen", forbidden)
    monkeypatch.setattr(commons, "urlopen", forbidden)
    monkeypatch.setattr(clips, "search", lambda query: [])
    monkeypatch.setattr(images, "CACHE", tmp_path / "search")
    monkeypatch.setattr(images, "LOC_BLOCKED", type(images.LOC_BLOCKED)())
    monkeypatch.delenv("SMITHSONIAN_API_KEY", raising=False)


@pytest.fixture
def recorded(monkeypatch):
    data = deepcopy(RESPONSES)
    seen = []
    endpoints = {
        "commons.wikimedia.org": COMMONS,
        "api.openverse.org": data["openverse"],
        "collectionapi.metmuseum.org/public/collection/v1.1/search": data["met_search"],
        "collectionapi.metmuseum.org/public/collection/v1/objects/45734": data["met_object"],
        "api.artic.edu": data["artic"],
        "www.loc.gov/photos/": data["loc_search"],
        "www.loc.gov/item/2007680728/": data["loc_item"],
        "api.si.edu": data["smithsonian"],
    }

    def http(request, *, timeout):
        assert 0 < timeout <= 15
        assert request.get_header("User-agent") == commons.USER_AGENT
        seen.append(request)
        url = urlsplit(request.full_url)
        if url.netloc in ("api.artic.edu", "www.artic.edu"):
            assert request.get_header("Aic-user-agent") == commons.USER_AGENT
        if request.get_header("Range"):
            return BytesIO(JPEG_HEADER)
        response = endpoints.get(url.netloc + url.path, endpoints.get(url.netloc))
        assert response is not None, request.full_url
        return BytesIO(json.dumps(response).encode())

    monkeypatch.setattr(images, "urlopen", http)
    return data, seen


def test_search_captures_all_sources_and_reuses_cached_responses(recorded, monkeypatch):
    _, seen = recorded
    monkeypatch.setenv("SMITHSONIAN_API_KEY", "fixture-key")
    groups = images.search_sources("documentary subject")
    assert set(groups) == set(images.SOURCES)
    wiki, flickr, met, artic, loc, smith = (group[0] for group in groups.values())
    assert wiki.title.startswith("File:") and wiki.source == images.WIKIMEDIA
    assert flickr.source == "Flickr" and flickr.licence == "CC BY-SA 2.0"
    assert met.author == "Kiyohara Yukinobu" and met.licence == "Public domain"
    assert artic.image_url.endswith("/full/1686,/0/default.jpg")
    assert (met.width, met.height) == (1920, 1080)
    assert loc.licence == "Public domain" and (loc.width, loc.height) == (554, 1024)
    assert smith.author == "F. F. Crugar" and smith.licence_url == images.CC0
    assert (smith.width, smith.height) == (2885, 4000)
    assert all(p.image_url.startswith("https://") and p.file_url.startswith("https://") for p in
               (wiki, flickr, met, artic, loc, smith))
    queries = {urlsplit(r.full_url).netloc: parse_qs(urlsplit(r.full_url).query)
               for r in seen if not r.get_header("Range") and "/objects/" not in r.full_url and "/item/" not in r.full_url}
    assert queries["commons.wikimedia.org"]["gsrnamespace"] == ["6"]
    assert queries["api.openverse.org"]["license"] == ["pdm,cc0,by,by-sa"]
    assert queries["collectionapi.metmuseum.org"]["hasImages"] == ["true"]
    assert queries["api.artic.edu"]["query[term][is_public_domain]"] == ["true"]
    assert queries["api.si.edu"]["api_key"] == ["fixture-key"]
    seen.clear()
    assert images.search_sources("documentary subject") == groups
    assert seen == []


def test_sources_skip_unknown_rights_and_excluded_material(recorded, monkeypatch):
    data, _ = recorded
    item = data["openverse"]["results"][0]
    excluded = [dict(item, license=licence) for licence in ("by-nc", "by-nd", "unknown")]
    excluded += [dict(item, provider="unsplash"), dict(item, provider="pexels"),
                 dict(item, tags=[{"name": "AI-generated"}])]
    data["openverse"]["results"] = excluded
    data["met_object"]["isPublicDomain"] = False
    data["artic"]["data"][0]["is_public_domain"] = False
    data["loc_item"]["item"]["rights_advisory"] = "No known restrictions on publication."
    row = data["smithsonian"]["response"]["rows"][0]["content"]["descriptiveNonRepeating"]
    row["online_media"]["media"][0]["usage"]["access"] = "Usage conditions apply"
    monkeypatch.setenv("SMITHSONIAN_API_KEY", "fixture-key")
    groups = images.search_sources("documentary subject")
    assert all(not group for source, group in groups.items() if source != images.WIKIMEDIA)


def test_one_provider_can_fail_without_losing_the_others(recorded, monkeypatch, caplog):
    _, seen = recorded
    http = images.urlopen

    def timeout(request, **kwargs):
        if "api.artic.edu" in request.full_url:
            raise TimeoutError()
        return http(request, **kwargs)

    monkeypatch.setattr(images, "urlopen", timeout)
    groups = images.search_sources("documentary subject")
    assert groups["Openverse"] and groups[images.ARTIC] == []
    assert images.SMITHSONIAN not in groups
    assert all("api.si.edu" not in request.full_url for request in seen)
    assert "Art Institute of Chicago image search stopped (TimeoutError)" in caplog.text


def test_loc_403_skips_subsequent_queries(recorded, monkeypatch, caplog):
    http = images.urlopen
    attempts = []

    def blocked(request, **kwargs):
        if urlsplit(request.full_url).hostname == "www.loc.gov":
            attempts.append(request.full_url)
            raise HTTPError(request.full_url, 403, "Forbidden", {}, None)
        return http(request, **kwargs)

    monkeypatch.setattr(images, "urlopen", blocked)
    for query in ("first", "second"):
        groups = images.search_sources(query)
        assert groups[images.LOC] == [] and groups[images.ARTIC]
    assert len(attempts) == 1
    assert caplog.text.count("Library of Congress image search stopped (HTTP 403)") == 1


@pytest.mark.parametrize("name,url", [
    ("CC BY-NC 4.0", ""), ("CC BY-ND 4.0", ""), ("CC BY-SA-NC 3.0", ""),
    ("CC BY 4.0 ND", ""), ("Unknown", ""), ("No known restrictions", ""), (None, ""),
    ("CC BY 4.0", "https://creativecommons.org/licenses/by-nc/4.0/"),
    ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/3.0/"),
])
def test_rejects_restricted_or_unknown_licences(name, url):
    assert not commons.allowed_licence(name, url)


@pytest.mark.parametrize("name", ["Public domain", "PD-old-100", "CC0", "CC BY 1.0", "CC BY-SA 3.0 IGO"])
def test_accepts_free_licences(name):
    assert commons.allowed_licence(name)


def candidate(ident, title, *, width=1920, height=1080):
    return images.Candidate(ident, title, f"https://archive.example/{ident}.jpg", width, height, "Archive photographer",
                            "Public domain", images.PDM, f"https://archive.example/item/{ident}", images.MET)


def test_rank_prefers_relevance_size_and_landscape_and_dedupes():
    relevant = candidate("view", "Kailasa courtyard")
    small = candidate("small", "Kailasa bridge", width=800, height=500)
    portrait = candidate("tall", "Kailasa tower", width=1450, height=1600)
    unrelated = candidate("other", "Landscape in Venice")
    other_id = replace(relevant, id="alias", title="The courtyard", file_url="https://other.example/item")
    other_title = candidate("title", "File:Kailasa_courtyard.jpg")
    same_id = replace(relevant, title="Another name", image_url="https://alt.example/photo.jpg",
                      file_url="https://alt.example/item")
    assert images.rank("Kailasa", [small, unrelated, other_id, relevant, other_title, portrait, same_id]) == [
        relevant, portrait, small, unrelated,
    ]
    assert images._url_key("https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/A_Photo.jpg/1280px-A_Photo.jpg") == (
        images._url_key("https://commons.wikimedia.org/wiki/File:A_Photo.jpg")
    )
    assert images._url_key("https://archive.example/image?id=one&w=640") == "archive.example/image?id=one"
    assert images._url_key("https://archive.example/image?id=two&w=640") == "archive.example/image?id=two"


def test_download_writes_jpeg_once_and_stages_it(tmp_path, monkeypatch):
    photo = candidate("test", "A real archive title")
    requests = []

    def http(request, *, timeout):
        requests.append(request.full_url)
        return BytesIO(JPEG_HEADER)

    monkeypatch.setattr(images, "urlopen", http)
    picture = images.get(photo)
    assert images.get(photo) == picture
    assert requests == [photo.image_url]
    out = tmp_path / "episode"
    commons.stage_images({"scenes": [{"id": "sample", "photo": picture}]}, out)
    assert (out / picture["src"]).read_bytes() == JPEG_HEADER


def test_packaging_keeps_distinct_photos_with_shared_source_pages_within_the_byte_limit():
    first = images.record(candidate("first", "Portrait " + "é" * 2000))
    second = images.record(replace(candidate("second", "Detail " + "é" * 2000), file_url=first["file_url"]))
    episode = {"scenes": [{"photo": first}, {"photo": first}, {"photo": second}]}
    description = youtube_packaging.attributed_description(episode, "é" * 3000)
    assert len(description.encode("utf-8")) <= 5000
    credits = description.split("\n\nPhotos\n")[1]
    assert credits.splitlines() == [f"{first['author']} — {first['licence']} — {first['file_url']}"] * 2


def topic_with(*beats):
    raw = json.loads(EXAMPLE.read_text())
    raw["chapters"][4]["beats"] = [beat for beat in raw["chapters"][4]["beats"] if beat["id"] != "archive-wipe"]
    for index, beat in enumerate(beats):
        raw["chapters"][2]["beats"][index] = beat
    raw["chapters"][2]["beats"] = raw["chapters"][2]["beats"][:len(beats)]
    return raw


def normalize(raw):
    problems, topic = compile_topic.schema_check(raw)
    assert problems == []
    return topic


def test_search_shows_reserve_named_photos_and_skip_duplicate_downloads(tmp_path, monkeypatch):
    original = candidate("same-photo", "Named Archive Photo")
    first = candidate("first", "Courtyard roof")
    duplicate = candidate("duplicate", "Roof from the ground")
    second = candidate("second", "Courtyard in spring")
    sources = {"courtyard": [original, first, duplicate, second]}
    monkeypatch.setattr(images, "search", lambda query: sources.get(query, []))  # wave 3 B4 may search the title too
    monkeypatch.setattr(commons, "CACHE", tmp_path)
    file = tmp_path / ("a" * 64 + ".jpg")
    file.write_bytes(JPEG_HEADER + b"same")
    licence = commons.Credit("File:Named Archive Photo.jpg", "Archive contributor", "Public domain",
                             images.PDM, original.file_url)
    monkeypatch.setattr(commons, "get", lambda title: (file, licence))

    def http(request, *, timeout):
        marker = Path(urlsplit(request.full_url).path).stem
        return BytesIO(JPEG_HEADER + (b"first" if marker == "duplicate" else marker.encode()))

    monkeypatch.setattr(images, "urlopen", http)
    text = "Here the courtyard stands beside the carved rock."
    episode, _ = compile_topic.compile_topic(normalize(topic_with(
        {"id": "photo", "say": text, "show": {"type": "photo", "search": "courtyard"}},
        {"id": "cutout", "say": text, "show": {"type": "cutout", "search": "courtyard"}},
        {"id": "named", "say": text, "show": {"type": "photo", "file": licence.title}},
    )), stage=False)
    scenes = {scene["id"]: scene for scene in episode["scenes"]}
    assert scenes["photo"]["photo"]["title"] == first.title
    assert scenes["cutout"]["cutout"]["photo"]["title"] == second.title
    assert scenes["named"]["photo"]["source"] == images.WIKIMEDIA
    assert compile_topic.drawing_problems(episode) == []


def test_auto_fill_uses_beat_pool_then_topic_and_cuts_on_words(monkeypatch):
    first, new, fallback, last = [candidate(name, title) for name, title in [
        ("first", "Original temple"), ("pool", "The quarry"), ("fallback", "The courtyard"), ("last", "The entrance"),
    ]]
    calls = []

    def search(query):
        calls.append(query)
        return {"temple": [first], "quarry": [new], "The Temple Carved From a Hill Temple and cliff": [fallback, last]}.get(query, [])

    monkeypatch.setattr(images, "search", search)
    monkeypatch.setattr(images, "urlopen", lambda request, timeout: BytesIO(JPEG_HEADER + request.full_url.encode()))
    topic = normalize(topic_with({
        "id": "photo", "say": SAY, "hold": 0.5, "music": "low", "pictures": ["quarry"],
        "show": {"type": "photo", "search": "temple", "caption": "Temple and cliff", "at_word": "courtyard"},
    }))
    episode, _ = compile_topic.compile_topic(topic, stage=False)
    scenes = [scene for scene in episode["scenes"] if scene.get("photo")]
    assert [scene["photo"]["file_url"] for scene in scenes] == [first.file_url, new.file_url, fallback.file_url, last.file_url]
    assert [scene["photo"]["move"] for scene in scenes] == ["push-in", "pan-left", "pull-out", "pan-right"]
    # Documentary pictures cut by default; a light leak only marks a jump in years (plan 4: transitions by meaning).
    assert [scene["transition_in"] for scene in scenes[1:]] == ["cut"] * 3
    # Added pictures follow the first one into the documentary media frame.
    assert all(scene["photo"]["style"] == "framed" for scene in scenes)
    assert " ".join(scene["narration"] for scene in scenes) == SAY
    assert all(scene["sequence"]["group"] == "photo" for scene in scenes)
    assert [scene.get("hold") for scene in scenes] == [0, 0, 0, 0.5]
    assert scenes[0]["music"] == "low"
    assert all(2 <= scene["duration"] <= 4.1 for scene in scenes)
    first_index = episode["scenes"].index(scenes[0])
    assert (first_index, first_index + 3) in narration.line_groups(episode["scenes"])
    spoken = shot_pacing.word_starts({"narration": SAY})
    offset = 0
    for index, scene in enumerate(scenes[1:], 1):
        elapsed = sum(item["duration"] for item in scenes[:index])
        offset += len(scenes[index - 1]["narration"].split())
        assert elapsed == pytest.approx(spoken[offset][0], abs=0.002)
    assert calls == ["temple", "quarry", "The Temple Carved From a Hill Temple and cliff", "The Temple Carved From a Hill"]
    description = compile_topic.youtube_copy(topic, episode)["description"]
    assert all(f"{photo.author} — {photo.licence} — {photo.file_url}" in description
               for photo in (first, new, fallback, last))
    assert not any("photos in a row" in issue for issue in quality_gate.general_problems(episode))
    assert any("bare photos in a row" in issue for issue in quality_gate.gate(episode))
    assert compile_topic.drawing_problems(episode) == []


def test_auto_fill_keeps_long_photo_when_search_pool_is_empty(monkeypatch):
    first = candidate("first", "Original temple")
    monkeypatch.setattr(images, "search", lambda query: [first] if query == "temple" else [])
    monkeypatch.setattr(images, "urlopen", lambda *args, **kwargs: BytesIO(JPEG_HEADER))
    topic = normalize(topic_with({"id": "photo", "say": SAY, "show": {"type": "photo", "search": "temple"}}))
    episode, _ = compile_topic.compile_topic(topic, stage=False)
    [scene] = [scene for scene in episode["scenes"] if scene.get("photo")]
    assert scene["narration"] == SAY and scene["duration"] > quality_gate.PICTURE_MAX
    assert any("show a new picture within 6.5 s" in issue for issue in quality_gate.gate(episode))


def test_compile_autofill_can_replace_a_photo_slot_with_footage(monkeypatch):
    first = candidate("first", "Original temple")
    extra = [candidate(str(index), f"Courtyard view {index}") for index in range(3)]
    monkeypatch.setattr(images, "search", lambda query: [first] if query == "temple" else extra)
    monkeypatch.setattr(images, "urlopen", lambda request, timeout: BytesIO(JPEG_HEADER + request.full_url.encode()))
    footage = clips.Candidate("record", "Temple quarry footage", "", "", "https://example.org/quarry.mp4",
                              25, 1920, 1080, 200, "Archive", "CC0", images.CC0,
                              "https://example.org/quarry", clips.IA)
    record = {"src": f"clips/prepared/{'a' * 64}.mp4", "media_seconds": 4,
              **{key: getattr(footage, key) for key in ("title", "file_url", "author", "licence", "licence_url", "source")}}
    monkeypatch.setattr(clips, "search", lambda query: [footage])
    monkeypatch.setattr(clips, "prepare", lambda candidate, start=None: dict(record))
    topic = normalize(topic_with({"id": "photo", "say": SAY, "show": {"type": "photo", "search": "temple"}}))
    episode, _ = compile_topic.compile_topic(topic, stage=False)
    scenes = [scene for scene in episode["scenes"] if scene.get("sequence", {}).get("group") == "photo"]
    assert len(scenes) >= 3 and scenes[0].get("photo")
    assert sum("clip" in scene for scene in scenes) == 1
    assert " ".join(scene["narration"] for scene in scenes) == SAY
    assert compile_topic.drawing_problems(episode) == []
