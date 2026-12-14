"""Recorded archive responses and offline clip preparation tests."""
from copy import deepcopy
from dataclasses import replace
from io import BytesIO
import json
from pathlib import Path
import subprocess
from urllib.parse import parse_qs, urlsplit

import pytest

import clips
import commons
import compile_topic
import images
import quality_gate
from test_images import normalize, topic_with

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "clip-sources.json").read_text())
COMMONS_FILE = FIXTURE["commons"]["query"]["pages"][0]["title"]
IA_NC, IA_FREE = FIXTURE["ia"]
NASA_ID = FIXTURE["nasa"]["collection"]["items"][0]["data"][0]["nasa_id"]


@pytest.fixture(autouse=True)
def offline(tmp_path, monkeypatch):
    def forbidden(*args, **kwargs):
        pytest.fail("unexpected network request")

    monkeypatch.setattr(clips, "CACHE", tmp_path / "cache")
    monkeypatch.setattr(clips, "urlopen", forbidden)
    monkeypatch.setattr(images, "urlopen", forbidden)
    monkeypatch.setattr(commons, "urlopen", forbidden)


@pytest.fixture
def recorded(monkeypatch):
    recorded = deepcopy(FIXTURE)
    calls = []

    def http(request, *, timeout):
        assert request.get_header("User-agent") == commons.USER_AGENT and 0 < timeout <= images.TIMEOUT
        url = urlsplit(request.full_url)
        calls.append(url)
        if url.hostname == "commons.wikimedia.org":
            params = parse_qs(url.query)
            if "generator" in params:
                assert params["gsrnamespace"] == ["6"]
                assert params["gsrsearch"][0].endswith(" filetype:video")
            else:
                assert params["titles"] == [COMMONS_FILE]
            data = recorded["commons"]
        elif url.path == "/advancedsearch.php":
            assert parse_qs(url.query)["q"][0].startswith("mediatype:movies")
            data = {"response": {"docs": [{"identifier": ident} for ident in recorded["ia"]]}}
        elif url.path.startswith("/metadata/"):
            data = recorded["ia"][url.path.split("/")[-1]]
        elif url.path == "/search":
            assert parse_qs(url.query)["media_type"] == ["video"]
            data = recorded["nasa"]
        elif url.path.startswith("/asset/"):
            data = recorded["nasa_asset"]
        elif url.path.endswith("/metadata.json"):
            data = recorded["nasa_metadata"]
        else:
            pytest.fail(f"unexpected endpoint {url.geturl()}")
        return BytesIO(json.dumps(data).encode())

    monkeypatch.setattr(images, "urlopen", http)

    def head(request, *, timeout):
        assert request.get_method() == "HEAD"
        assert request.get_header("User-agent") == commons.USER_AGENT and 0 < timeout <= images.TIMEOUT
        url = urlsplit(request.full_url)
        calls.append(url)
        assert url.hostname == "images-assets.nasa.gov"
        size = next(size for suffix, size in recorded["nasa_head"].items() if url.path.endswith(suffix))
        response = BytesIO()
        response.headers = {"Content-Length": str(size)}
        return response

    monkeypatch.setattr(clips, "urlopen", head)
    return recorded, calls


def test_recorded_search_filters_and_caches(recorded, caplog):
    caplog.set_level("INFO", logger=clips.__name__)
    errors = {}
    groups = clips.search_sources("Bhatsa Monsoon", errors=errors)
    assert not errors
    [wiki] = groups[images.WIKIMEDIA]
    assert wiki.title == COMMONS_FILE.removeprefix("File:")
    assert wiki.licence == "CC BY-SA 4.0"
    assert wiki.duration == pytest.approx(30.041)
    assert wiki.width == 640 and wiki.size > 0
    assert groups[clips.IA] == groups[clips.NASA] == []
    assert IA_NC in caplog.text and "by-nc" in caplog.text
    assert "relevance" in caplog.text
    _, calls = recorded
    calls.clear()
    assert clips.search_sources("Bhatsa Monsoon") == groups
    assert not calls


@pytest.mark.parametrize("licence", ["by-nc", "by-nd", "by-nc-sa", "by-nc-nd", "unknown"])
def test_licence_filters(recorded, licence):
    with pytest.raises(clips.ClipError, match="licence"):
        clips.cc_licence(f"https://creativecommons.org/licenses/{licence}/4.0/")
    with pytest.raises(clips.ClipError, match="by-nc"):
        clips.named("ia", IA_NC)
    data, _ = recorded
    meta = data["commons"]["query"]["pages"][0]["imageinfo"][0]["extmetadata"]
    meta["LicenseUrl"]["value"] = f"https://creativecommons.org/licenses/{licence}/4.0/"
    with pytest.raises(clips.ClipError, match="licence"):
        clips.named("file", COMMONS_FILE)


def test_ai_and_talking_head_filters(recorded):
    data, _ = recorded
    item = data["ia"][IA_FREE]
    item["metadata"]["subject"] = ["San Francisco", "AI-generated"]
    with pytest.raises(clips.ClipError, match="AI-generated"):
        clips.named("ia", IA_FREE)
    for title in ("A.I. generated Mars landing", "Mars landing lecture"):
        with pytest.raises(clips.ClipError):
            clips.reject_content(title)


def test_nasa_checks_search_and_embedded_copyright(recorded, monkeypatch):
    data, _ = recorded
    clip = clips.named("nasa", NASA_ID)
    assert clip.duration == 3025 and clip.size == data["nasa_head"]["~mobile.mp4"]
    assert clip.video_url.endswith("~mobile.mp4")
    monkeypatch.setattr(clips, "CACHE", clips.CACHE / "rights")
    data["nasa_metadata"]["XMP-dc:Rights"] = "European Space Agency"
    with pytest.raises(clips.ClipError, match="European Space Agency"):
        clips.named("nasa", NASA_ID)
    clips.nasa_rights({"QuickTime:Copyright": "For copyright and restrictions, refer to "
                                             "http://www.nasa.gov/multimedia/guidelines/index.html"})
    del data["nasa_metadata"]["XMP-dc:Rights"]
    row = data["nasa"]["collection"]["items"][0]["data"][0]
    row["description"] = "Lunar footage. Copyright by Example Studios"
    with pytest.raises(clips.ClipError, match="Example Studios"):
        clips.nasa_candidate(row, clips.Requests())


def test_relevance_requires_specific_terms(recorded):
    candidate = clips.named("file", COMMONS_FILE)
    assert clips.relevance("Bhatsa Monsoon", candidate) >= clips.THRESHOLD
    assert clips.relevance("overflow", candidate) == 0
    assert clips.relevance("Bhatsa Dam", replace(candidate, title="Bhatsa flood")) == 0
    assert clips.relevance("Moon south pole", replace(candidate, title="Moon from above")) < clips.THRESHOLD
    assert clips.relevance("monsoon India", replace(candidate, tags="")) < clips.THRESHOLD
    assert clips.relevance("aerial archival video footage", candidate) == 0
    assert clips.relevance("dam", replace(candidate, title="damaged", description="", tags="")) == 0
    launch = replace(candidate, title="Artemis II Liftoff", description="After Artemis I liftoff.", tags="")
    assert clips.relevance("Artemis I liftoff", launch) == 0


@pytest.mark.parametrize(("query", "title", "description", "tags", "author", "passes"), [
    ("Kutch", "Southern Link Project in Gujarat - video by Megha Engineering.webm",
     "Southern Link Project in Kutch, Gujarat", "Kutch", "Megha Engineering and Infrastructures Ltd", False),
    ("Qutub Minar", "Nina Grosup, or Rani Tara Devi of Kapurthala",
     "An account of the events at Delhi's Qutub Minar", "Kapurthala Qutub Minar Jagatjit Singh Nina Grosup", "", False),
    ("Moon south pole", "World Leader Lunar Scientist and Cosmologist Fang Ruida on Space Age - Moon Revolution, "
     "Planetary Revolution - Battle for the Moon - Moon Immigrant Moon Transformation "
     "(Alice 2021v.2.2 English French Russian version ________(Alice/Bers)_____",
     "The Moon's South Pole", "Space moon", "Alice Bers.", False),
    ("Kutch", "Kutch Water Project - video by Megha Engineering", "", "", "Megha Engineering", False),
    ("Kutch", "Kutch Tourism Promo", "", "", "", False),
    ("Qutub Minar", "Nina Grosup: Qutub Minar", "", "", "", False),
    ("Qutub Minar", "Qutub Minar: Biography of Nina Grosup", "", "", "", False),
    ("Moon south pole", "Cosmologist Fang Ruida on the Moon's South Pole", "", "moon south pole", "", False),
    ("monsoon India", "Periyar river in Monsoon 2025 at Abhayaranyam Kaprikkadu Ecotourism VID 20250618 124639697.webm",
     "", "Periyar River|Images from Wiki Loves Earth 2025 in India", "Ranjith Siji", True),
    ("monsoon India", "Bhatsa Dam in Monsoon Part 1.webm", "", "Spillways in India|Bhatsa Dam", "Feroze Ahmad 2", True),
    ("monsoon India", "Bhatsa Dam in Monsoon Part 2.webm", "", "Spillways in India|Bhatsa Dam", "Feroze Ahmad 2", True),
    ("Moon south pole", "Tour of NASA Moon Rover South Pole Landing Site", "", "viper moon south pole", "NASA", True),
    ("Moon south pole", "NASA Selects Landing Site for First Robotic Moon Rover",
     "", "viper nobile crater south pole moon", "NASA", True),
    ("Moon south pole", "NASA is sending a rover to hunt for water on the Moon",
     "", "viper rover moon lunar south pole", "NASA", True),
])
def test_search_smoke_titles(recorded, monkeypatch, query, title, description, tags, author, passes):
    candidate = replace(clips.named("file", COMMONS_FILE), title=title, description=description, tags=tags, author=author)
    monkeypatch.setattr(clips, "search_rows", lambda source, *_: [(title, lambda: candidate, ())] if
                        source == candidate.source else [])
    assert clips.search(query) == ([candidate] if passes else [])


@pytest.mark.parametrize("label", ["Talk", "Lecture", "Speech", "Interview", "News Programme"])
def test_archive_rejects_spoken_programmes(label):
    with pytest.raises(clips.ClipError, match="interview, lecture or similar"):
        clips.reject_content(f"Qutub Minar {label}")


def test_clean_segment_respects_slate_black_intervals_and_authored_start():
    assert clips.segment(20, [(0, 4), (7, 9)]) == (9, 6)
    assert clips.segment(10, [(5, 6), (9, 10)]) == (1, 4)
    assert clips.segment(40, [], start=0) == (0, 6)
    assert clips.segment(40, [(4, 6)], start=0) == (0, 4)
    with pytest.raises(clips.ClipError, match="requested"):
        clips.segment(40, [(1, 5)], start=0)
    with pytest.raises(clips.ClipError, match="no clean"):
        clips.segment(9, [(0, 7)])


def test_prepare_uses_ffmpeg_strips_audio_and_stages(tmp_path):
    folder = tmp_path / "clips"
    folder.mkdir()
    source = folder / "sample.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=black:s=240x480:r=30:d=2",
                    "-f", "lavfi", "-i", "color=green:s=240x480:r=30:d=8",
                    "-f", "lavfi", "-i", "sine=d=10", "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0[v]",
                    "-map", "[v]", "-map", "2:a", "-c:v", "libx264", "-c:a", "aac", str(source)], check=True)
    candidate, path = clips.local_candidate({"local": "clips/sample.mp4", "source": "https://example.org/video",
                                             "licence": "CC0", "author": "Camera operator"}, tmp_path)
    with pytest.raises(clips.ClipError, match="no clean"):
        clips.prepare(candidate, start=0, local=path)
    prepared = clips.prepare(candidate, local=path)
    assert prepared["media_seconds"] == 6
    assert clips.prepare(candidate, local=path) == prepared
    episode = {"scenes": [{"id": "footage", "clip": prepared}]}
    clips.stage(episode, tmp_path / "episode")
    staged = tmp_path / "episode" / prepared["src"]
    info = subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(staged)])
    [stream] = json.loads(info)["streams"]
    assert (stream["codec_name"], stream["width"], stream["height"]) == ("h264", 1920, 1080)
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(staged), "-frames:v", "1", "-vf", "scale=1:1",
                                   "-f", "rawvideo", "-pix_fmt", "rgb24", "-"])
    assert raw[1] > 80


@pytest.mark.parametrize(("pad", "expected"), [
    ("320:240:0:30", ("crop=320:180:0:30,", (0, 0.125, 1, 0.75))),
    ("400:180:40:0", ("crop=320:180:40:0,", (0.1, 0, 0.8, 1))),
    ("320:180:0:0", ("", None)),
])
def test_content_crop_samples_black_bars(tmp_path, pad, expected):
    source = tmp_path / "source.mp4"
    clips.command(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=3",
                   "-vf", f"pad={pad}", "-c:v", "libx264", str(source)], 30)
    assert clips.content_crop(source, 0, 3) == expected


@pytest.mark.parametrize(("input_field", "value", "expected"), [
    ("file", COMMONS_FILE, images.WIKIMEDIA),
    ("ia", IA_FREE, clips.IA),
    ("nasa", NASA_ID, clips.NASA),
    ("search", "Bhatsa Monsoon", images.WIKIMEDIA),
    ("local", "clips/sample.mp4", "example.org"),
])
def test_compile_clip_inputs_and_credits(recorded, tmp_path, monkeypatch, input_field, value, expected):
    def prepare(candidate, *, start=None, local=None):
        assert start == 1
        assert bool(local) == (input_field == "local")
        return credit(candidate)

    monkeypatch.setattr(clips, "prepare", prepare)
    show = {"type": "clip", input_field: value, "start": 1, "grade": "bw", "caption": "From the archive",
            "keyword": {"text": "Temple walls", "at_word": "temple"}}
    if input_field == "local":
        sample = tmp_path / value
        sample.parent.mkdir()
        sample.touch()
        show.update(author="Camera operator", licence="CC BY 4.0", source="https://example.org/video")
    beat = {"id": "footage", "say": "The temple walls stand above Bhatsa Dam, overlooking the valley below.", "show": show}
    topic = normalize(topic_with(beat))
    episode, _ = compile_topic.compile_topic(topic, stage=False, folder=tmp_path)
    scene = next(scene for scene in episode["scenes"] if scene["id"] == "footage")
    assert scene["clip"]["source"] == expected
    assert scene["clip"]["grade"] == "bw"
    assert "start" not in scene["clip"]
    assert scene["keyword"]["start"] == compile_topic.word_time(beat["say"], "temple")
    assert compile_topic.drawing_problems(episode) == []
    description = compile_topic.youtube_copy(topic, episode)["description"]
    c = scene["clip"]
    assert f"{c['author']} — {c['licence']} — {c['file_url']}" in description
    assert quality_gate.kinds_shown([scene]) == {"clip"}
    assert quality_gate.moving(scene)
    assert any("clip holds 8.0 s" in problem for problem in quality_gate.gate({"scenes": [{**scene, "duration": 8}]}))


def credit(candidate):
    return {"src": f"clips/prepared/{clips.digest(candidate.id)}.mp4", "media_seconds": 6,
            **{key: getattr(candidate, key) for key in ("title", "author", "licence", "licence_url", "file_url", "source")}}


def test_autofill_spacing_and_query_anchors(recorded, monkeypatch):
    wiki = clips.named("file", COMMONS_FILE)
    unrelated = replace(wiki, title="Monsoon over Kerala", description="Water flows at Bhatsa Dam.", tags="")
    broll = [unrelated, *(replace(wiki, file_url=f"https://example.org/{index}") for index in range(8))]
    queries = []

    def search(query):
        queries.append(query)
        return broll

    monkeypatch.setattr(clips, "search", search)
    monkeypatch.setattr(clips, "prepare", credit_adapter)
    scenes = [{"id": str(i), "photo": {"grade": "bw"}, "sequence": {"group": f"g{i // 2}"},
               "narration": "Water flows at Bhatsa Dam."} for i in range(9)]
    scenes[2] = {**scenes[2], "clip": credit(wiki)}
    del scenes[2]["photo"]
    shows = {scene["id"]: {"_fill": True, "_clip_queries": ["unrelated", "Bhatsa Dam"]} for scene in scenes}
    compile_topic.fill_clips(scenes, shows, "Monsoon: The rains")
    assert [i for i, scene in enumerate(scenes) if "clip" in scene] == [2, 5, 8]
    assert queries == ["Bhatsa Dam"]
    assert len({scene["clip"]["file_url"] for scene in scenes if scene.get("clip")}) == 3
    assert scenes[5]["clip"]["title"] == wiki.title
    assert scenes[5]["clip"]["grade"] == "bw"


def credit_adapter(candidate, *, start=None):
    return credit(candidate)
