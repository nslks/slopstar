"""Synthetic timing and gain probe. All signals exist in memory only."""

import argparse
import json
import platform
import random
import resource
import sys
import time
from contextlib import contextmanager

RATE = 48_000
REFERENCE = (4_800, 14_400, 24_000, 33_600, 43_200)
GAIN = (0.0, 0.25, 1.0)


def fixture():
    rng = random.Random(52)
    noise = [rng.uniform(-0.02, 0.02) for _ in range(RATE)]
    pulses = [0.0] * RATE
    # Deliberately offset the first pulse by 37 ms and add 1 ms per interval.
    for index, sample in enumerate(REFERENCE):
        pulses[sample + 1776 + 48 * index] = 0.75
    return noise, pulses


def measure_alignment(noise, pulses):
    observed = [i for i, (n, p) in enumerate(zip(noise, pulses, strict=True)) if n + p > 0.5]
    if len(observed) != len(REFERENCE):
        raise ValueError(f"Expected {len(REFERENCE)} pulses, observed {len(observed)}")
    errors = [a - b for a, b in zip(observed, REFERENCE, strict=True)]
    return errors


def mix(noise, pulses, offsets, gain):
    corrected = [0.0] * len(noise)
    for position, offset in zip(REFERENCE, offsets, strict=True):
        corrected[position] = pulses[position + offset]
    return [n + gain * p for n, p in zip(noise, corrected, strict=True)]


def verify(noise, output, gain):
    markers = set(REFERENCE)
    error = max(
        abs(value - n - (0.75 * gain if i in markers else 0.0))
        for i, (n, value) in enumerate(zip(noise, output, strict=True))
    )
    assert error < 1e-12, (gain, error)
    assert all(abs(value) <= 1.0 for value in output)
    return error


def benchmark(seconds):
    metrics = {}
    started = time.perf_counter()
    cpu_start = time.process_time()

    @contextmanager
    def stage(name):
        wall, cpu = time.perf_counter(), time.process_time()
        yield
        totals = metrics.setdefault(name, {"wall_s": 0.0, "cpu_s": 0.0})
        totals["cpu_s"] += time.process_time() - cpu
        totals["wall_s"] += time.perf_counter() - wall

    cycles = 0
    worst = 0.0
    while True:
        with stage("generate"):
            noise, pulses = fixture()
        with stage("locate"):
            offsets = measure_alignment(noise, pulses)
            assert offsets == [1776, 1824, 1872, 1920, 1968], offsets
        for gain in GAIN:
            with stage("mix"):
                output = mix(noise, pulses, offsets, gain)
            with stage("verify"):
                worst = max(worst, verify(noise, output, gain))
        cycles += 1
        elapsed = time.perf_counter() - started
        if elapsed >= seconds:
            break

    return {
        "fixture": "synthetic impulses and noise",
        "python": platform.python_version(),
        "machine": platform.machine(),
        "sample_rate": RATE,
        "cycles": cycles,
        "wall_s": elapsed,
        "cpu_s": time.process_time() - cpu_start,
        "process_peak_rss_kib": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
        "stage_totals": metrics,
        "offset_samples": offsets,
        "accumulated_drift_samples": offsets[-1] - offsets[0],
        "gains": GAIN,
        "max_absolute_mix_error": worst,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seconds", type=int, default=0, help="Minimum load duration")
    args = parser.parse_args()
    if args.seconds < 0 or sys.platform != "linux" or not __debug__:
        parser.error("Use Linux Docker with assertions enabled and a nonnegative duration")
    print(json.dumps(benchmark(args.seconds), indent=2))
