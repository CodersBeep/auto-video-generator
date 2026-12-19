"""Offline tests for courtesy media and its queue handoff."""
from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import parse_qs, urlsplit

from PIL import Image
import pytest

import clips
import commons
import compile_topic
import episode_job

VIDEO = "eBy-11lucFE"
PHOTO = "https://upload.wikimedia.org/wikipedia/en/example.jpg"
PAGE = "https://en.wikipedia.org/wiki/File:Emergency_movie_poster.jpg"
PREVIEW = Path(__file__).parent / "topics" / "preview-dhruv-footage.json"


@pytest.fixture
def media(tmp_path, monkeypatch):
    monkeypatch.setattr(clips, "FOOTAGE_CACHE", tmp_path / "footage")
    monkeypatch.setattr(clips, "CACHE", tmp_path / "clips-cache")
    monkeypatch.setattr(commons, "CACHE", tmp_path / "commons")
    calls = []

    def command(args, timeout):
        calls.append(args)
        if "--dump-single-json" in args:
            return SimpleNamespace(stdout=json.dumps({"id": VIDEO, "title": "Indira Gandhi Emergency footage",
                                                      "channel": "AP Archive", "duration": 180}))
        if "--download-sections" in args:
            Path(args[args.index("--output") + 1]).write_bytes(b"section")
        elif args[0] == "ffmpeg" and args[-1] == "-":
            return SimpleNamespace(stderr="[Parsed_showinfo_1] s:1280x720\n"
                                          "[Parsed_cropdetect_2] crop=1280:640:0:40")
        elif args[0] == "ffmpeg":
            Path(args[-1]).write_bytes(b"silent")
        else:
            assert args[0] == "ffprobe"
            return SimpleNamespace(stdout=json.dumps({"streams": [{"width": 1280, "height": 720,
                                                                   "nb_frames": 120, "duration": 4}]}))

    def read(url):
        calls.append(url)
        if url in (PHOTO, "https://example.org/photo.jpg"):
            return b"\xff\xd8\xffmock jpeg"
        parsed = urlsplit(url)
        assert (parsed.netloc, parsed.path) == ("en.wikipedia.org", "/w/api.php")
        query = parse_qs(parsed.query)
        assert query["prop"] == ["imageinfo"]
        assert query["titles"] == ["File:Emergency movie poster.jpg"]
        return json.dumps({"query": {"pages": [{"title": query["titles"][0], "imageinfo": [
            {"mediatype": "BITMAP", "url": PHOTO, "descriptionurl": PAGE, "extmetadata": {
                "Artist": {"value": "<i>Studio</i>"}, "LicenseShortName": {"value": "Fair use"}}}]}]}}).encode()

    monkeypatch.setattr(clips, "command", command)
    monkeypatch.setattr(commons, "_read", read)
    return calls


def test_preview_prepares_credits_and_stages_offline(media, tmp_path):
    raw = json.loads(PREVIEW.read_text())
    problems, notes = compile_topic.check(raw)
    assert problems == []
    assert all("talk to the viewer" in note or "The host is on" in note for note in notes), notes
    problems, topic = compile_topic.schema_check(raw)
    assert not problems
    episode, _ = compile_topic.compile_topic(topic)
    scenes = {scene["id"]: scene for scene in episode["scenes"]}
    clip = scenes["news-archive"]["clip"]
    photo = scenes["news-archive-picture-2"]["photo"]
    assert (clip["display_seconds"], clip["media_seconds"], clip["courtesy"], clip["frame"]) == (4, 4, "AP Archive", "full-bleed")
    assert photo["licence"] == "courtesy"
    assert photo["author"] == "Studio"
    assert photo["courtesy"] == "Manikarnika Films and Zee Studios"
    assert scenes["news-archive"]["keyword"]["text"] == "The Emergency"
    description = compile_topic.youtube_copy(topic, episode)["description"]
    assert f"Courtesy\nAP Archive — {clips.youtube_url(VIDEO)}\nManikarnika Films and Zee Studios — {PAGE}" in description

    [download] = [args for args in media if isinstance(args, list) and "--download-sections" in args]
    assert download[download.index("--user-agent") + 1] == commons.USER_AGENT
    assert download[download.index("--download-sections") + 1] == "*3.000000000-9.000000000"
    assert "height<=720" in download[download.index("--format") + 1]
    [ffmpeg] = [args for args in media if isinstance(args, list) and args[0] == "ffmpeg" and args[-1] != "-"]
    assert ffmpeg[ffmpeg.index("-ss") + 1] == "1.000000000"
    assert ffmpeg[ffmpeg.index("-t") + 1] == "4.000000000"
    # AP Archive burns its logo into a corner, so the excerpt is cropped in past it.
    assert ffmpeg[ffmpeg.index("-vf") + 1] == "crop=1280:640:0:40,crop=trunc(iw*0.84/2)*2:trunc(ih*0.84/2)*2,fps=30"
    assert "-an" in ffmpeg and ffmpeg[ffmpeg.index("-map") + 1] == "0:V:0"
    clips.stage(episode, tmp_path / "out")
    commons.stage_images(episode, tmp_path / "out")
    assert (tmp_path / "out" / clip["src"]).read_bytes() == b"silent"
    assert (tmp_path / "out" / photo["src"]).is_file()


@pytest.mark.parametrize(("count", "duration", "say", "error"), [
    (1, 6.01, "News cameras captured Indira Gandhi.", "less than or equal to 6"),
    (1, None, "News cameras captured Indira Gandhi during the Emergency to document how the declaration changed public life.", "at most 6"),
    (4, 5.01, "News cameras captured Indira Gandhi during the Emergency.", "exceeds 20"),
])
def test_check_rejects_time_limits_before_youtube_requests(media, count, duration, say, error):
    raw = json.loads(PREVIEW.read_text())
    beat = raw["chapters"][0]["beats"][0]
    beat["say"] = say
    beat["show"] = beat.pop("shows")[0]
    beat["show"].pop("keyword")
    if duration is None:
        del beat["show"]["duration"]
    else:
        beat["show"]["duration"] = duration
    raw["chapters"][0]["beats"] = [{**deepcopy(beat), "id": f"clip-{i}"} for i in range(count)]
    problems, _ = compile_topic.check(raw)
    assert error in " ".join(problems)
    assert not media


def test_omitted_duration_uses_the_planned_shot_length(media):
    raw = json.loads(PREVIEW.read_text())
    show = raw["chapters"][0]["beats"][0]["shows"][0]
    del show["duration"]
    show["courtesy"] = "Courtesy: Archival News"
    _, topic = compile_topic.schema_check(raw)
    episode, _ = compile_topic.compile_topic(topic, stage=False)
    scene = next(scene for scene in episode["scenes"] if scene["id"] == "news-archive")
    assert scene["clip"]["display_seconds"] == scene["duration"]
    assert scene["duration"] < 4
    description = compile_topic.youtube_copy(topic, episode)["description"]
    assert f"Courtesy\nArchival News — {clips.youtube_url(VIDEO)}" in description


def test_youtube_search_ranks_titles_and_filters_non_footage(monkeypatch):
    query = "Indira Gandhi Emergency footage"
    good = {"id": VIDEO, "title": "Indira Gandhi Emergency footage", "duration": 180}
    less_relevant = {**good, "id": "ALTyoutube1", "title": "Indira Gandhi speech", "tags": ["Emergency"]}
    rejected = [
        {**good, "title": f"Indira Gandhi Emergency {label}"} for label in
        ("reaction", "music video", "livestream", "explained")
    ] + [{**good, "duration": 59}, {**good, "was_live": True}, {**good, "title": "Unrelated footage"},
         {**good, "description": "AI-generated footage"}]

    def metadata(source, *, search):
        assert search and source == f"ytsearch{clips.LIMIT}:{query}"
        return [less_relevant, *rejected, good]

    monkeypatch.setattr(clips, "youtube_metadata", metadata)
    assert [item.id for item in clips.youtube_search(query)] == [VIDEO, less_relevant["id"]]


def test_search_and_explicit_uses_share_budget(monkeypatch):
    candidate = clips.youtube_candidate({"id": VIDEO, "title": "Indira Gandhi Emergency", "duration": 180})
    alternate = clips.youtube_candidate({"id": "ALTyoutube1", "title": candidate.title, "duration": 200})
    candidates = {item.id: item for item in (candidate, alternate)}
    monkeypatch.setattr(clips, "youtube_search", lambda _: list(candidates.values()))
    monkeypatch.setattr(clips, "youtube_metadata", lambda url: {"id": url[-11:]})
    monkeypatch.setattr(clips, "youtube_candidate", lambda row, **_: candidates[row["id"]])
    monkeypatch.setattr(clips, "prepare_youtube", lambda item, **kwargs: {"id": item.id, **kwargs})
    search = {"id": "search", "clip": {}}
    named = [{"id": str(i), "clip": {}} for i in range(4)]
    # Four different moments: no excerpt plays twice (docs/plan-purulia-version-4.md part 5.7).
    compile_topic.prepare_youtube_scenes([(search, {"youtube_search": "Indira Gandhi"}, 3),
                                         *((scene, {"youtube": VIDEO, "start": 30 + 10 * index}, 5)
                                           for index, scene in enumerate(named))])
    assert search["clip"]["id"] == alternate.id
    assert search["clip"]["start"] == 15
    assert all(scene["clip"]["id"] == VIDEO for scene in named)


def test_direct_photos_on_board_and_cutout(media):
    raw = json.loads(PREVIEW.read_text())
    picture = {"url": "https://example.org/photo.jpg", "courtesy": "Local archive"}
    beats = raw["chapters"][0]["beats"]
    beats[0]["shows"] = [
        {"type": "board", "items": [{"id": "item", "kind": "photo", **picture}]},
        {"type": "cutout", "at_word": "Later", "layout": "subject", **picture},
    ]
    problems, topic = compile_topic.schema_check(raw)
    assert not problems
    episode, _ = compile_topic.compile_topic(topic, stage=False)
    assert not compile_topic.drawing_problems(episode)
    photos = [photo for scene in episode["scenes"] for photo in commons.photos(scene)]
    assert [photo["courtesy"] for photo in photos] == ["Local archive", "Local archive"]
    assert media.count(picture["url"]) == 1


def test_direct_photo_crops_stage_separate_panels_with_source_credit(tmp_path, monkeypatch):
    cache = tmp_path / "cache" / "commons"
    monkeypatch.setattr(commons, "CACHE", cache)
    source = Image.new("RGB", (1600, 1000), "red")
    source.paste("blue", (800, 0, 1600, 1000))
    data = BytesIO()
    source.save(data, "JPEG")
    downloads = []

    def read(url):
        downloads.append(url)
        return data.getvalue()

    monkeypatch.setattr(commons, "_read", read)
    beat = {"id": "figure", "say": "The figure shows both panels."}
    picture = {"url": PHOTO, "courtesy": "Local archive"}
    left = {**picture, "crop": [0, 0, 0.5, 1]}
    right = {**picture, "crop": [0.5, 0, 0.5, 1]}
    resolved = {}
    split = compile_topic.split_scene(beat, {"left": left, "right": right}, resolved, {})["split"]
    photo = {**right, "type": "photo", "style": "framed", "focus": "right"}
    scene = compile_topic.photo_scene(beat, photo, resolved)
    full = compile_topic.show_photo(beat, picture, resolved)
    assert scene["photo"]["src"] == split["right"]["src"]
    assert scene["photo"]["focus"] == "right"
    cutout = {"type": "cutout", "layout": "row", "items": [left, right]}
    items = compile_topic.board_scene(beat, cutout, resolved)["cutout"]["items"]
    assert [item["photo"] for item in items] == [split["left"], split["right"]]
    assert all("crop" not in item for item in items)
    assert len({split["left"]["src"], split["right"]["src"], full["src"]}) == 3
    assert downloads == [PHOTO]

    out = tmp_path / "out"
    commons.stage_images({"scenes": [scene]}, out)
    with Image.open(out / scene["photo"]["src"]) as cropped:
        assert cropped.size == (800, 1000)
        assert cropped.getpixel((10, 10))[2] > 240
    for panel in split.values():
        assert {key: value for key, value in panel.items() if key != "src"} == {
            key: value for key, value in full.items() if key != "src"}

    topic = {"meta": {"id": "test"}, "chapters": [{"beats": [{**beat, "show": photo}]}]}
    with Image.open(compile_topic.marks_image(topic, "figure", tmp_path)) as grid:
        assert grid.size == (864, 1064)
    with pytest.raises(ValueError, match=r"beat figure .*photo crop is 400 px wide \(minimum 640 px\)"):
        compile_topic.show_photo(beat, {**picture, "crop": [0, 0, 0.25, 1]}, resolved)


def test_make_and_render_handoff_copies_all_prepared_clip_sources(media, tmp_path):
    raw = json.loads(PREVIEW.read_text())
    _, topic = compile_topic.schema_check(raw)
    episode, _ = compile_topic.compile_topic(topic)
    source = tmp_path / "export"
    clips.stage(episode, source)
    commons.stage_images(episode, source)
    courtesy_scene = next(scene for scene in episode["scenes"] if "clip" in scene)
    courtesy_clip = courtesy_scene["clip"]
    free_path = f"clips/prepared/{'0' * 64}.mp4"
    free_clip = {**courtesy_clip, "src": free_path, "licence": "CC0", "source": "Internet Archive"}
    for key in ("display_seconds", "courtesy"):
        del free_clip[key]
    episode["scenes"].append({**courtesy_scene, "id": "free-archive", "clip": free_clip})
    (source / free_path).write_bytes(b"free")
    input_path = source / "episode.json"
    input_path.write_text(json.dumps(episode))
    queued = tmp_path / "queued" / "job.json"
    assert episode_job.main(["make", str(input_path), str(queued), "--publish-at", raw["meta"]["publish_at"],
                             "--title", raw["meta"]["title"]]) == 0
    rendering = tmp_path / "rendering" / queued.name
    rendering.parent.mkdir()
    queued.rename(rendering)
    for src in (courtesy_clip["src"], free_path):
        (source / src).unlink()
    (clips.FOOTAGE_CACHE / Path(courtesy_clip["src"]).name).unlink()
    clips.stage(episode_job.load(rendering)["episode"], tmp_path / "rendered", source=episode_job.asset_folder(rendering))
    assert (tmp_path / "rendered" / courtesy_clip["src"]).read_bytes() == b"silent"
    assert (tmp_path / "rendered" / free_path).read_bytes() == b"free"
