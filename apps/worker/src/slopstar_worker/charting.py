"""Turn recognized words and pitch frames into lyric lines and target notes."""

import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from itertools import pairwise

import numpy as np
import pyphen
from numpy.typing import NDArray

from slopstar_api.processing.song import Line, Note, Syllable

VOICED = 0.3
MIN_VOICED_SHARE = 0.1  # below this, recognized text over instruments is invented
MIN_SYLLABLE_MS = 60
MIN_NOTE_MS = 100
MIN_GLIDE_MS = 60  # shorter voiced parts say nothing about the melody
NEIGHBORS = 8
MAX_LINE_LENGTH = 40  # characters, exceeded by half a word at most
LINE_GAP_MS = 1500
GOLDEN_WINDOW_MS = 30_000
MIN_GOLDEN_MS = 400


@dataclass(frozen=True)
class Word:
    text: str
    start_ms: int
    end_ms: int


@dataclass(frozen=True)
class PitchTrack:
    """Evenly spaced frames. Pitch is a fractional MIDI number, NaN where nobody sings."""

    frame_ms: float
    pitch: NDArray[np.float64]

    @classmethod
    def from_hertz(
        cls, frame_ms: float, hertz: NDArray[np.float64], confidence: NDArray[np.float64]
    ) -> "PitchTrack":
        voiced = (confidence >= VOICED) & (hertz > 0)
        pitch = np.full(len(hertz), np.nan)
        pitch[voiced] = 69 + 12 * np.log2(hertz[voiced] / 440)
        return cls(frame_ms, pitch)

    def between(self, start_ms: float, end_ms: float) -> tuple[int, NDArray[np.float64]]:
        first = max(0, round(start_ms / self.frame_ms))
        return first, self.pitch[first : max(first, round(end_ms / self.frame_ms))]


def _trim(word: Word, track: PitchTrack) -> Word:
    """Cut silence at both ends, which recognizers like to add to words."""
    first, frames = track.between(word.start_ms, word.end_ms)
    voiced = np.flatnonzero(~np.isnan(frames))
    if len(voiced) == 0:
        return word
    start = max(word.start_ms, round((first + voiced[0]) * track.frame_ms))
    end = min(word.end_ms, round((first + voiced[-1] + 1) * track.frame_ms))
    return Word(word.text, start, end) if end - start >= MIN_SYLLABLE_MS else word


def _split_word(text: str, dictionary: pyphen.Pyphen | None) -> list[str]:
    positions = [0, *(dictionary.positions(text) if dictionary else ()), len(text)]
    return [text[a:b] for a, b in pairwise(positions)]


def _syllables(word: Word, dictionary: pyphen.Pyphen | None) -> list[Syllable]:
    parts = _split_word(word.text.strip(), dictionary)
    length = word.end_ms - word.start_ms
    if length < MIN_SYLLABLE_MS * len(parts):
        parts = ["".join(parts)]
    # Without phoneme timing, longer parts get proportionally more time.
    ends = np.cumsum([len(part) for part in parts]) / sum(map(len, parts))
    times = [word.start_ms, *(word.start_ms + round(length * share) for share in ends)]
    parts[0] = " " + parts[0]
    return [
        Syllable(text=part, start_ms=start, end_ms=end)
        for part, (start, end) in zip(parts, pairwise(times), strict=True)
    ]


def _break_lines(words: Iterable[Word]) -> list[list[Word]]:
    """Break at pauses, then split long parts evenly so no word is left alone."""
    parts: list[list[Word]] = []
    for word in words:
        if not parts or word.start_ms - parts[-1][-1].end_ms > LINE_GAP_MS:
            parts.append([])
        parts[-1].append(word)
    lines: list[list[Word]] = []
    for part in parts:
        total = sum(len(word.text) for word in part)
        target = total / math.ceil(total / MAX_LINE_LENGTH)
        position = 0
        current = -1
        for word in part:
            # The middle of a word decides which line it belongs to.
            line = int((position + len(word.text) / 2) / target)
            if line != current:
                lines.append([])
                current = line
            lines[-1].append(word)
            position += len(word.text)
    return lines


def make_lines(
    segments: Sequence[Sequence[Word]], track: PitchTrack, language: str, duration_ms: int
) -> list[Line]:
    """Build ordered lines and drop text where nobody sings."""
    fallback = pyphen.language_fallback(language)
    dictionary = pyphen.Pyphen(lang=fallback) if fallback else None
    lines: list[Line] = []
    previous_end = 0
    for segment in segments:
        words: list[Word] = []
        if not segment:
            continue
        _, frames = track.between(segment[0].start_ms, segment[-1].end_ms)
        if len(frames) == 0 or np.mean(~np.isnan(frames)) < MIN_VOICED_SHARE:
            continue
        for word in segment:
            word = _trim(word, track)
            start, end = max(word.start_ms, previous_end), min(word.end_ms, duration_ms)
            if word.text.strip() and end - start >= MIN_SYLLABLE_MS:
                words.append(Word(word.text, start, end))
                previous_end = end
        lines += [
            Line(syllables=[part for word in line for part in _syllables(word, dictionary)])
            for line in _break_lines(words)
        ]
    return lines


def _stable_runs(frames: NDArray[np.float64], shortest: int) -> list[tuple[int, int, int]]:
    """Split frames into (start, end, pitch) and let wobbles join their longer neighbor."""
    runs: list[list[int]] = []
    for index, value in enumerate(frames):
        if np.isnan(value):
            continue
        pitch = round(float(value))
        if runs and runs[-1][2] == pitch and runs[-1][1] == index:
            runs[-1][1] = index + 1
        else:
            runs.append([index, index + 1, pitch])
    while len(runs) > 1:
        position = min(range(len(runs)), key=lambda i: runs[i][1] - runs[i][0])
        start, end, _ = runs[position]
        if end - start >= shortest:
            break
        touching = [
            i
            for i in (position - 1, position + 1)
            if 0 <= i < len(runs) and (runs[i][1] == start or runs[i][0] == end)
        ]
        if touching:
            target = runs[max(touching, key=lambda i: runs[i][1] - runs[i][0])]
            target[0], target[1] = min(target[0], start), max(target[1], end)
        del runs[position]
        # Joined neighbors with the same pitch are one run again.
        for i in range(len(runs) - 1, 0, -1):
            if runs[i - 1][1] == runs[i][0] and runs[i - 1][2] == runs[i][2]:
                runs[i - 1][1] = runs[i][1]
                del runs[i]
    return [(start, end, pitch) for start, end, pitch in runs if end - start >= shortest]


def _glide(frames: NDArray[np.float64], shortest: int) -> list[tuple[int, int, int]]:
    """Return the longest part without silence, with its median as the pitch."""
    voiced = np.flatnonzero(~np.isnan(frames))
    parts = np.split(voiced, np.flatnonzero(np.diff(voiced) > 1) + 1)
    longest = max(parts, key=len)
    if len(longest) < shortest:
        return []
    middle = round(float(np.median(frames[longest])))
    return [(int(longest[0]), int(longest[-1]) + 1, middle)]


def _smooth(frames: NDArray[np.float64]) -> NDArray[np.float64]:
    """Remove single-frame jumps, such as octave errors, without filling silence."""
    result = frames.copy()
    for index in np.flatnonzero(~np.isnan(frames)):
        window = frames[max(0, index - 2) : index + 3]
        result[index] = np.nanmedian(window)
    return result


def _fold_octaves(notes: list[tuple[int, int, int]]) -> list[tuple[int, int, int]]:
    """Move notes that lie more than an octave off their surroundings.

    Such jumps are almost always detection errors. Scoring ignores octaves anyway.
    """
    result = []
    for index, (start, end, pitch) in enumerate(notes):
        nearby = notes[max(0, index - NEIGHBORS) : index + NEIGHBORS + 1]
        center = float(np.median([note[2] for note in nearby]))
        while pitch - center > 12:
            pitch -= 12
        while center - pitch > 12:
            pitch += 12
        result.append((start, end, pitch))
    return result


def make_notes(lines: Sequence[Line], track: PitchTrack) -> list[Note]:
    """Derive at least one note per clearly sung syllable and mark golden notes."""
    shortest = max(1, round(MIN_NOTE_MS / track.frame_ms))
    found: list[tuple[int, int, int]] = []
    for line in lines:
        for syllable in line.syllables:
            first, frames = track.between(syllable.start_ms, syllable.end_ms)
            runs = _stable_runs(_smooth(frames), shortest)
            if not runs:
                runs = _glide(frames, max(1, round(MIN_GLIDE_MS / track.frame_ms)))
            for start, end, pitch in runs:
                start_ms = max(syllable.start_ms, round((first + start) * track.frame_ms))
                end_ms = min(syllable.end_ms, round((first + end) * track.frame_ms))
                if end_ms > start_ms:
                    found.append((start_ms, end_ms, pitch))

    found = _fold_octaves(found)
    golden: dict[int, tuple[int, int, int]] = {}
    for note in found:
        window = note[0] // GOLDEN_WINDOW_MS
        best = golden.get(window)
        if note[1] - note[0] >= max(MIN_GOLDEN_MS, best[1] - best[0] + 1 if best else 0):
            golden[window] = note
    marked = set(golden.values())
    return [
        Note(start_ms=note[0], end_ms=note[1], pitch=note[2], golden=note in marked)
        for note in found
    ]
