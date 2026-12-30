import numpy as np
import pytest

from slopstar_worker.charting import PitchTrack, Word, make_lines, make_notes

FRAME = 10.0


def track(*parts: tuple[int, float | None]) -> PitchTrack:
    """Build frames from (milliseconds, MIDI pitch) with None for silence."""
    values = [np.full(int(ms / FRAME), np.nan if p is None else p) for ms, p in parts]
    return PitchTrack(FRAME, np.concatenate(values))


def test_converts_hertz_and_ignores_uncertain_frames() -> None:
    pitch = PitchTrack.from_hertz(
        FRAME, np.array([440.0, 220.0, 880.0, 0.0]), np.array([0.9, 0.3, 0.1, 1.0])
    ).pitch
    assert pitch[:2].tolist() == [69, 57]
    assert np.isnan(pitch[2:]).all()


def test_splits_words_and_keeps_the_text_readable() -> None:
    words = [Word(" Beautiful", 0, 900), Word(" day,", 900, 1500)]
    [line] = make_lines([words], track((1500, 60)), "en", 1500)
    assert [s.text for s in line.syllables] == [" Beau", "ti", "ful", " day,"]
    assert [(s.start_ms, s.end_ms) for s in line.syllables] == [
        (0, 400),
        (400, 600),
        (600, 900),
        (900, 1500),
    ]


def test_keeps_words_whole_without_a_dictionary() -> None:
    [line] = make_lines([[Word("歌います", 0, 900)]], track((900, 60)), "ja", 900)
    assert [s.text for s in line.syllables] == [" 歌います"]


def test_trims_silence_and_removes_overlap() -> None:
    words = [Word(" one", 0, 1000), Word(" two", 900, 1400)]
    [line] = make_lines([words], track((500, None), (900, 60)), "en", 1400)
    assert [(s.start_ms, s.end_ms) for s in line.syllables] == [(500, 1000), (1000, 1400)]


def test_drops_text_where_nobody_sings() -> None:
    segments = [[Word(" Thanks for watching", 0, 2000)], [Word(" la", 2000, 2500)]]
    lines = make_lines(segments, track((2000, None), (500, 60)), "en", 2500)
    assert [s.text for line in lines for s in line.syllables] == [" la"]


def test_breaks_lines_at_pauses_and_length() -> None:
    pause = [Word(" a", 0, 200), Word(" b", 2000, 2200)]
    assert len(make_lines([pause], track((2200, 60)), "en", 2200)) == 2
    long = [Word(" word", i * 100, (i + 1) * 100) for i in range(9)]
    lines = make_lines([long], track((900, 60)), "en", 900)
    assert [len(line.syllables) for line in lines] == [4, 5]


@pytest.mark.parametrize(
    ("frames", "expected"),
    [
        ([(600, 60.2)], [(0, 600, 60)]),
        ([(300, 60), (300, 64)], [(0, 300, 60), (300, 600, 64)]),
        ([(200, 60), (200, None), (200, 60)], [(0, 200, 60), (400, 600, 60)]),
        ([(300, 60), (10, 72), (290, 60)], [(0, 600, 60)]),
        ([(250, 60), (50, 61), (300, 60)], [(0, 600, 60)]),
        ([(80, 60), (80, 61), (80, 62), (360, None)], [(0, 240, 61)]),
        ([(30, 60), (300, None), (40, 63), (40, 64), (190, None)], [(330, 410, 64)]),
        ([(50, 60), (550, None)], []),
    ],
    ids=[
        "steady",
        "step",
        "gap",
        "octave error",
        "vibrato",
        "glide",
        "silence inside",
        "too short",
    ],
)
def test_derives_notes(
    frames: list[tuple[int, float | None]], expected: list[tuple[int, int, int]]
) -> None:
    pitch = track(*frames)
    lines = make_lines([[Word(" la", 0, 600)]], track((600, 60)), "en", 600)
    notes = make_notes(lines, pitch)
    assert [(n.start_ms, n.end_ms, n.pitch) for n in notes] == expected


def test_moves_notes_far_from_their_surroundings_by_octaves() -> None:
    words = [Word(" la", i * 200, (i + 1) * 200) for i in range(5)]
    pitch = track((400, 60), (200, 86), (200, 72), (200, 36))
    notes = make_notes(make_lines([words], pitch, "en", 1000), pitch)
    assert [note.pitch for note in notes] == [60, 60, 62, 72, 48]


def test_marks_the_longest_note_per_window_as_golden() -> None:
    words = [Word(" a", 0, 500), Word(" b", 500, 1300), Word(" c", 31_000, 31_300)]
    pitch = track((31_300, 60))
    notes = make_notes(make_lines([words], pitch, "en", 31_300), pitch)
    assert [note.golden for note in notes] == [False, True, False]
