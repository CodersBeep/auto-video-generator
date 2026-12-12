"""Offline tests for the public Wikimedia research CLI."""
import io
import json
import subprocess
from pathlib import Path

import pytest

import compile_topic
import facts
import quality_gate
import remotion_render

FIXTURES = Path(__file__).with_name("fixtures") / "facts"


@pytest.fixture
def recorded_http(monkeypatch, tmp_path):
    records = {}
    for file in FIXTURES.glob("*.json"):
        records.update(json.loads(file.read_text(encoding="utf-8")))
    calls = []

    def respond(request, *, timeout):
        assert request.get_header("User-agent") == "auto-video-generator/1.0 (documentary cards)"
        assert timeout > 0
        calls.append(request.full_url)
        return io.BytesIO(json.dumps(records[request.full_url]).encode())

    monkeypatch.setattr(facts, "CACHE_DIR", tmp_path / "cache")
    monkeypatch.setattr(facts, "urlopen", respond)
    return calls


def test_lookup_kailasa_and_cache(recorded_http):
    sheet = facts.lookup("Kailasa temple")
    assert sheet["label"] == "Kailasa Temple, Ellora"
    assert sheet["description"]
    assert sheet["qid"] == "Q1268562"
    assert sheet["wikipedia"].endswith("/Kailasa_Temple%2C_Ellora")
    claims = sheet["facts"]
    assert claims["P625"][0]["value"]["lat"] == 20.02388889
    assert claims["P571"][0]["value"] == {"precision": 9, "calendar": "Q1985786", "year": 773, "date": "773"}
    assert claims["P361"][0]["value"]["label"] == "Ellora Caves"
    assert claims["P112"][0]["value"]["qid"] == "Q856691"
    assert claims["P131"][0]["references"][0].startswith("https://en.wikipedia.org/")
    assert claims["P18"][0]["value"].endswith(".jpg")
    assert len(recorded_http) == 3
    assert facts.lookup("Kailasa temple") == facts.lookup("Q1268562") == sheet
    assert len(recorded_http) == 3
    assert len(list(facts.CACHE_DIR.glob("*.json"))) == 3


def test_heritage_qualifier_measurements_and_sources(recorded_http):
    claims = facts.lookup("Rani ki Vav")["facts"]
    heritage = claims["P1435"]
    assert heritage[0]["start_time"][0]["date"] == "2014"
    assert heritage[2]["references"] == ["https://indiawris.gov.in/wris/#/jalitihaas"]
    area, buffer = claims["P2046"]
    assert area["value"]["amount"] == "+4.68"
    assert area["value"]["unit"] == {"qid": "Q35852", "label": "hectare"}
    assert buffer["applies_to_part"][0]["qid"] == "Q64364418"


@pytest.mark.parametrize(("title", "heading"), [("Kailasa Temple, Ellora", "History"), ("Rani ki Vav", "History")])
def test_summary_and_section_citation(recorded_http, title, heading):
    article = facts.summary(title)
    assert article["title"] == title
    assert article["extract"]
    assert {"heading": heading, "level": 2, "url": article["url"] + "#" + heading} in article["sections"]
    assert len(recorded_http) == 2


def wikibase_time(timestamp, precision):
    return {"time": timestamp, "precision": precision, "calendarmodel": "http://www.wikidata.org/entity/Q1985786"}


def test_time_precision_and_bce():
    assert facts.time_value(wikibase_time("-0001-03-15T00:00:00Z", 11)) == {
        "year": -1, "month": 3, "day": 15, "date": "15 Mar 1 BCE", "precision": 11, "calendar": "Q1985786",
    }
    assert facts.time_value(wikibase_time("-0044-03-15T00:00:00Z", 10))["date"] == "Mar 44 BCE"
    assert facts.time_value(wikibase_time("-0044-03-15T00:00:00Z", 9))["date"] == "44 BCE"
    coarse = facts.time_value(wikibase_time("+0700-00-00T00:00:00Z", 7))
    assert "year" not in coarse
    assert coarse["time"] == "+0700-00-00T00:00:00Z"


def test_live_shapes_make_schema_valid_drafts_with_no_invented_dates(recorded_http, tmp_path, capsys):
    for subject, slug, qid in [("Kailasa temple", "kailasa", "Q1268562"), ("Rani ki Vav", "rani-ki-vav", "Q7293002")]:
        assert facts.main(["topic-skeleton", subject, "--id", slug]) == 0
        topic = json.loads(capsys.readouterr().out)
        assert facts.topic_subject(topic) == qid
        assert "\nSources:\nhttps://www.wikidata.org/wiki/" + qid in topic["meta"]["youtube"]["description"]
        beats = topic["chapters"][0]["beats"]
        assert [beat["show"]["type"] for beat in beats] == ["map", "story"]
        assert "Source enough dates" in beats[-1]["say"]
        path = tmp_path / f"{slug}.json"
        path.write_text(json.dumps(topic))
        episode, problems = quality_gate.compiled(path)
        assert problems == []
        (pin,) = next(scene["map"]["pins"] for scene in episode["scenes"] if "map" in scene)
        expected = facts.lookup(subject)["facts"]["P625"][0]["value"]
        assert (pin["lat"], pin["lon"], pin["start"]) == (expected["lat"], expected["lon"], 0.4)
        assert any("kinds of picture" in problem for problem in quality_gate.gate(episode))


def test_timeline_compiles_and_keeps_chronological_order(recorded_http):
    sheet = facts.lookup("Rani ki Vav")
    # Add a fictional claim to exercise the timeline path without attributing it to the real item.
    sheet["facts"]["P571"] = [{"value": facts.time_value(wikibase_time("-0044-00-00T00:00:00Z", 9))}]
    topic = facts.topic_skeleton(sheet, "timeline-example")
    problems, validated = compile_topic.schema_check(topic)
    assert problems == []
    episode, _ = compile_topic.compile_topic(validated, stage=False)
    chronology = next(scene["chronology"] for scene in episode["scenes"] if "chronology" in scene)
    assert chronology["events"] == [
        {"year": "44 BCE", "label": "Inception", "start": 0.4},
        {"year": "2014", "label": "World Heritage Site", "start": 1.4},
    ]
    remotion_render.prepare(episode)
    result = subprocess.run(["node", "--import", "tsx", "-e", """
        const {readFileSync} = require("node:fs");
        const {renderToStaticMarkup} = require("react-dom/server");
        const {documentaryPicture} = require("./src/engine/Episode");
        const {sheetMoments} = require("./src/spec/sheet");
        const {resolveTheme} = require("./src/theme/themes");
        const episode = JSON.parse(readFileSync(0, "utf8"));
        const cards = {};
        for (const {kind, index, at} of sheetMoments(episode)) {
          if (kind === "map" || kind === "timeline") {
            const picture = documentaryPicture(episode, episode.scenes[index],
              resolveTheme(episode.theme), at, 30, 1920, 1080);
            cards[kind] = renderToStaticMarkup(picture);
          }
        }
        console.log(JSON.stringify(cards));
    """], cwd=compile_topic.ANIMATOR, input=json.dumps(episode), capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    cards = json.loads(result.stdout)
    assert "Rani ki Vav" in cards["map"]
    assert "44 BCE" in cards["timeline"] and "World Heritage Site" in cards["timeline"]


def test_missing_coordinates_missing_dates_and_slug_error(recorded_http, capsys):
    draft = facts.topic_skeleton({"label": "A subject", "qid": "Q1", "wikipedia": None, "facts": {}}, "a-subject")
    (beat,) = draft["chapters"][0]["beats"]
    assert "Source Earth coordinates" in beat["say"]
    problems, _ = compile_topic.schema_check(draft)
    assert problems == []
    assert facts.main(["topic-skeleton", "Rani ki Vav", "--id", "Bad ID"]) == 1
    assert "meta.id (--id)" in capsys.readouterr().err


def test_check_topic_matches_digits_and_spoken_numbers(recorded_http, tmp_path, capsys):
    draft = facts.topic_skeleton(facts.lookup("Rani ki Vav"), "rani-ki-vav")
    draft["chapters"][0]["beats"][0]["say"] = (
        "In twenty fourteen, 4.68 hectares and one hundred twenty-five point four four were recorded. "
        "The 1940s, 1981–1987, 2014 BCE and 999 need checking."
    )
    path = tmp_path / "draft.json"
    path.write_text(json.dumps(draft))
    assert facts.main(["check-topic", str(path)]) == 0
    output = capsys.readouterr().out
    for phrase, prop in [("twenty fourteen", "P1435"), ("4.68", "P2046"),
                         ("one hundred twenty-five point four four", "P2046")]:
        assert f"'{phrase}' — found in {prop}" in output
    for phrase in ("1940s", "1981", "1987", "2014 BCE", "999"):
        assert f"'{phrase}' — unverified" in output
    assert "chapters.0.beats.0.say" in output


def test_check_topic_is_advisory_on_missing_file_or_subject(recorded_http, tmp_path, monkeypatch, capsys):
    path = tmp_path / "missing.json"
    assert facts.main(["check-topic", str(path)]) == 0
    assert "check-topic:" in capsys.readouterr().err
    path.write_text(json.dumps({"meta": {"id": "example"}, "chapters": [{"beats": [{"say": "About 5."}]}]}))

    def unavailable(_):
        raise OSError("unavailable")

    monkeypatch.setattr(facts, "lookup", unavailable)
    assert facts.main(["check-topic", str(path)]) == 0
    captured = capsys.readouterr()
    assert "'5' — unverified" in captured.out
    assert "unavailable" in captured.err


def test_unavailable_wikidata_item_is_a_cli_error(recorded_http, monkeypatch, capsys):
    monkeypatch.setattr(facts, "fetch", lambda url: {"search": []})
    assert facts.main(["lookup", "Missing subject"]) == 1
    assert "subject: no Wikidata item" in capsys.readouterr().err


@pytest.mark.parametrize(("written", "spoken"), [
    ("1,600", "about sixteen hundred"),
    ("812–813 CE", "around eight hundred twelve to eight hundred thirteen"),
    ("150–200 tonnes", "between one hundred fifty and two hundred tonnes"),
    ("3000–1500 BCE", "three thousand to fifteen hundred B.C.E."),
    ("2.1 km", "roughly two point one kilometres"),
    ("2.5 km", "around two and a half kilometres"),
    ("1,200,000–1,500,000", "1.2 to 1.5 million"),
    ("12.5%", "estimated twelve point five percent"),
    ("2023-08-23", "23rd August 2023"),
    ("August 23, 2023", "the twenty-third of August twenty twenty-three"),
    ("1849–50", "1849 through 1850"),
])
def test_ledger_normalises_complete_figures(written, spoken):
    (a,) = facts.number_occurrences(written)
    (b,) = facts.number_occurrences(spoken)
    assert facts.same_number(b.number, a.number)


def fact(value, *, estimate=False, source="https://whc.unesco.org/en/list/1645/", name="example"):
    return {"id": name, "claim": "A figure for this example", "value": value, "source": source, "estimate": estimate}


def workshop():
    return json.loads((Path(__file__).with_name("topics") / "kinetic-titles.json").read_bytes())


def test_cli_check_names_the_beat_screen_copy_and_invalid_source(monkeypatch, tmp_path, capsys):
    topic = workshop()
    topic["facts"].extend([fact("99", source="http://example.org/"), fact("1000", name="bad-host", source="https://bogus")])
    beat = topic["chapters"][0]["beats"][0]
    beat["say"] += " There are 99 revisions."
    beat["show"]["sub"] = "12 examples"
    def offline(_):
        raise OSError("offline")

    monkeypatch.setattr(facts, "wikidata_index", offline)
    path = tmp_path / "workshop.json"
    path.write_text(json.dumps(topic))
    assert compile_topic.main(["check", str(path)]) == 1
    result = json.loads(capsys.readouterr().out)
    assert any("fact example" in line and "HTTPS URL" in line for line in result["problems"])
    assert any("fact bad-host" in line and "HTTPS URL" in line for line in result["problems"])
    assert "beat glow say: unsourced number '99'" in result["problems"]
    assert "beat glow show.0.sub: unsourced number '12'" in result["problems"]
    assert result["notes"][0].startswith("Warning: could not load Wikidata facts")


def test_estimate_requires_a_hedge_on_its_own_figure(monkeypatch):
    topic = workshop()
    topic["facts"].extend([fact("1,600 years", estimate=True), fact("3%", name="share")])
    beat = topic["chapters"][0]["beats"][0]
    beat["say"] = "About three percent of the stones date to sixteen hundred years ago."
    beat["show"]["sub"] = "1,600 years"
    problems, _ = facts.topic_problems(topic)
    assert len(problems) == 1 and "'sixteen hundred years' is an estimate" in problems[0]
    beat["say"] = "Three percent of the stones date to roughly sixteen hundred years ago."
    assert facts.topic_problems(topic) == ([], [])

    monkeypatch.setattr(facts, "wikidata_index", lambda _: [])
    beat["say"] = "Three percent of the stones span roughly sixteen hundred metres."
    assert facts.topic_problems(topic)[0] == ["beat glow say: unsourced number 'sixteen hundred metres'"]


def test_check_uses_cached_wikidata_when_offline(recorded_http, monkeypatch):
    topic = workshop()
    topic["subject"] = "Rani ki Vav"
    beat = topic["chapters"][0]["beats"][0]
    beat["say"] = "The site was inscribed in twenty fourteen."
    beat["show"].pop("at_word")

    def checked():
        return compile_topic.check(topic)

    assert checked()[0] == []
    assert recorded_http

    def offline(*args, **kwargs):
        raise OSError("offline")

    monkeypatch.setattr(facts, "urlopen", offline)
    problems, notes = checked()
    assert problems == []
    assert not any("Wikidata" in note for note in notes)


def test_source_tags_survive_compilation_and_description_deduplicates_urls():
    topic = workshop()
    source = "https://whc.unesco.org/en/list/1645/"
    topic["facts"] += [fact("1600 years"), fact("2021", name="listed"), fact("2020", name="reviewed")]
    topic["meta"]["youtube"]["description"] += "\n\nSources:\n" + source
    topic["chapters"][0]["beats"][0]["show"]["sub"] = "1,600 years later"
    chapter = topic["chapters"][1]
    chapter["beats"][1]["show"] = {"type": "number", "value": "1,600 years", "label": "since it was built"}
    chapter["beats"][2]["show"] = {"type": "chart", "kind": "bar", "heading": "Years elapsed",
                                    "unit": "years", "source": "Original chart attribution",
                                    "series": [{"label": "Before", "value": 1600}, {"label": "After", "value": 1600}]}
    chapter["beats"][3]["show"]["items"][0] = "The site was inscribed in 2021"
    chapter["beats"].append({"id": "timeline", "say": "Here is the record of the site's recognition.",
                             "show": {"type": "timeline", "events": [
                                 {"year": 2020, "label": "Reviewed"}, {"year": 2021, "label": "Listed"}]}})
    problems, parsed = compile_topic.schema_check(topic)
    assert problems == []
    episode, _ = compile_topic.compile_topic(parsed, stage=False)
    assert compile_topic.drawing_problems(episode) == []
    for kind in ("kinetic_title", "number", "chart", "facts", "chronology"):
        assert any(scene.get(kind, {}).get("source_tag") == "UNESCO" for scene in episode["scenes"]), kind
    description = compile_topic.youtube_copy(parsed, episode)["description"]
    assert "Sources\n" in description
    assert f"UNESCO — {source}" in description
    assert description.count(source) == 1
