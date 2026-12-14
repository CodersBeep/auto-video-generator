"""Give each picture of a line enough time after the voice is aligned, by moving its cuts inside the line's one take.

A topic beat with several pictures is narrated as one take and cut into slices on word boundaries that the compiler
chose from its speech estimate. The real voice is faster than the estimate, so a slice can come out shorter than a
picture needs (the shortest shot, or the time a page, map or card needs after its spoken word). Instead of failing
the render, the cut is moved: a picture borrows time from the picture after it, or from the one before it when only
its length is short. The take's audio is cut again at the new times, so the voice stays one continuous line, and
the words are given to whichever picture is on screen when they are spoken. Only a line's last picture can grow,
which adds a little silence before the next line; that happens only when the whole line is too short.
"""
import copy

import narration


def gaps(words):
    """Midpoints of the silences between consecutive words: [(time, width)], words as [start, end, text]."""
    return [((a[1] + b[0]) / 2, b[0] - a[1]) for a, b in zip(words, words[1:])]


def rebalance(starts, end, needs, minimum, *, snaps=()):
    """New picture start times and line end for one take.

    `starts` are the pictures' start times in the take (the first never moves), `end` is when the last picture ends,
    `needs[k]` is the take time before which picture k must not be cut (its words and reveals, already including its
    own start) and `minimum` is the shortest any picture may last. `snaps` are preferred cut times (the silences
    between words): a moved cut lands on the nearest one that still keeps every picture whole. Returns
    (starts, end); unchanged when every picture already fits.
    """
    count = len(starts)
    if count < 2:
        return list(starts), max(end, starts[0] + minimum, needs[0] if needs else end)
    cuts = list(starts) + [max(end, needs[-1])]
    # Backward: a picture that is only too short takes time from the picture before it, so the line need not grow.
    for k in range(count - 1, 0, -1):
        cuts[k] = min(cuts[k], cuts[k + 1] - minimum)
    backward = list(cuts)
    # Forward: no cut before the previous picture's needs, and no picture shorter than the minimum.
    for k in range(1, count):
        low = max(needs[k - 1], cuts[k - 1] + minimum)
        value = max(cuts[k], low)
        high = backward[k + 1] - minimum if k + 1 < count else float("inf")
        if abs(value - starts[k]) > 1e-3:
            choices = [t for t, _ in snaps if low - 1e-9 <= t <= high + 1e-9]
            if choices:
                value = min(choices, key=lambda t: abs(t - value))
        else:
            value = starts[k]
        cuts[k] = value
    cuts[count] = max(cuts[count], cuts[count - 1] + minimum)
    return [round(t, 3) for t in cuts[:count]], round(cuts[count], 3)


def reslice_words(words, starts):
    """Give each absolute word ([start, end, text]) to the picture on screen when it starts; times become local."""
    out = [[] for _ in starts]
    for a, b, text in words:
        k = max([i for i, s in enumerate(starts) if s <= a + 1e-6] or [0])
        out[k].append([round(max(0.0, a - starts[k]), 3), round(max(0.0, b - starts[k]), 3), text])
    return out


def reading_need(scene, fits):
    """Seconds a picture needs from its start for what is timed to its words: its reveals, sweeps and holds.
    Measured on a copy with no length of its own, so the fitting functions report what they would lengthen it to."""
    probe = copy.deepcopy(scene)
    probe["duration"] = 0.0
    for fit in fits:
        fit(probe)
    return probe["duration"]


def rebalance_lines(scenes, lines, slices, *, minimum, fits, ffmpeg, voices=None, slicer=None, captions=None,
                    lengths=None):
    """Move the cuts of every line made of picture slots so each picture gets its time.

    `lines` are [(first, last)] scene indices, `slices[index]` is (take path, start, end) from the narration, scene
    durations are as fitted after the voice (the last picture's includes its hold). Changes the scenes' words,
    narration text and durations, cuts the audio again into the same voice files, moves the line's `slices` to the
    new cut times (the mix lays the line's take on the timeline whole from them), and returns a log line for each
    line that moved. `lengths` (scene index to slice length), when given, takes the new lengths of the moved
    pictures that are not the last of their line.
    """
    slicer = slicer or narration.slice_audio
    log = []
    for first, last in lines:
        indices = list(range(first, last + 1))
        if not all(scenes[i].get("picture_slot") and i in slices for i in indices):
            continue
        take = slices[first][0]
        if any(slices[i][0] != take for i in indices):
            continue
        starts = [slices[i][1] for i in indices]
        end = starts[-1] + scenes[last]["duration"]
        needs = []
        for k, i in enumerate(indices):
            need = reading_need(scenes[i], fits)
            needs.append(starts[k] + need)
        absolute = [[a + starts[k], b + starts[k], text]
                    for k, i in enumerate(indices) for a, b, text in scenes[i].get("words") or []]
        new_starts, new_end = rebalance(starts, end, needs, minimum, snaps=gaps(absolute))
        if new_starts == [round(s, 3) for s in starts] and new_end <= end + 1e-3:
            continue
        spans = [b - a for a, b in zip(new_starts, new_starts[1:] + [new_end])]
        for i, words, length, start in zip(indices, reslice_words(absolute, new_starts), spans, new_starts):
            scene = scenes[i]
            scene["words"] = words
            scene["narration"] = " ".join(text for _, _, text in words)  # empty for a picture held after the line
            scene["duration"] = round(length, 3)
            if lengths is not None and i != last:
                lengths[i] = scene["duration"]
            if captions and "captions" in scene:
                scene["captions"] = captions(words, scene.get("narration"))
        cuts = [*new_starts, max(slices[last][2], new_starts[-1] + 0.05)]
        for k, i in enumerate(indices):
            slices[i] = (take, cuts[k], cuts[k + 1])
        if voices is not None:
            paths = [voices[i] for i in indices]
            slicer(ffmpeg, take, cuts, paths)
        moves = [f"{scenes[i]['id']} {a - b:+.2f}s" for i, a, b in zip(indices[1:], new_starts[1:], starts[1:])
                 if abs(a - b) > 1e-3]
        if new_end > end + 1e-3:
            moves.append(f"line held {new_end - end:.2f}s longer")
        log.append(", ".join(moves))
    return log
