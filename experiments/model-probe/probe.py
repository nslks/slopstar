"""Measure the local preparation stages on generated speech only."""
import argparse
import io
import json
import resource
import subprocess
import time

import numpy as np
import soundfile as sf

WORDS = "one two three four five six seven eight nine ten".split()
RATE = 16000


def fixture():
    chunks, starts = [], []
    for word in WORDS:
        raw = subprocess.check_output(["espeak-ng", "--stdout", "-v", "en-us", word])
        audio, rate = sf.read(io.BytesIO(raw), dtype="float32")
        active = np.flatnonzero(abs(audio) > 0.02)
        starts.append((sum(map(len, chunks)) + int(active[0])) / rate)
        chunks.append(audio)
    speech = np.concatenate(chunks)
    noise = np.random.default_rng(18).normal(0, 0.025, len(speech)).astype("float32")
    return speech, speech + noise, rate, np.array(starts)


def check_pitch():
    from swift_f0 import SwiftF0

    detector = SwiftF0(threads=2)
    result = {}
    for hz in (110, 220, 440):
        signal = (0.25 * np.sin(2 * np.pi * hz * np.arange(RATE) / RATE)).astype("float32")
        frames = detector.detect(signal, RATE)
        voiced = frames.confidence >= 0.5
        if not voiced.any():
            raise ValueError(f"No pitch at {hz} Hz")
        estimate = float(np.median(frames.pitch_hz[voiced]))
        result[hz] = {"median_hz": estimate, "voiced_fraction": float(voiced.mean())}
        if abs(1200 * np.log2(estimate / hz)) > 25:
            raise ValueError(result)
    return result


def error_rate(actual):
    costs = list(range(len(actual) + 1))
    for i, expected in enumerate(WORDS, 1):
        next_row = [i]
        for j, observed in enumerate(actual, 1):
            next_row.append(min(costs[j] + 1, next_row[-1] + 1,
                                costs[j-1] + (expected != observed)))
        costs = next_row
    return costs[-1] / len(WORDS)


def resample(audio, source, target):
    import torch
    from torchaudio.functional import resample as convert

    return convert(torch.from_numpy(audio), source, target)


def separate():
    from demucs.apply import apply_model
    from demucs.pretrained import get_model

    clean, mixture, rate, _ = fixture()
    model = get_model("htdemucs").eval()
    x = resample(mixture, rate, model.samplerate).repeat(1, 2, 1)
    stems = apply_model(model, x, shifts=0, device="cpu", num_workers=0)
    voice = stems[0, model.sources.index("vocals")].mean(0)
    estimate = resample(voice.numpy(), model.samplerate, rate).numpy()[:len(clean)]

    def snr(y):
        return float(10 * np.log10(np.sum(clean**2) / np.sum((clean - y)**2)))

    return {"input_snr_db": snr(mixture), "output_snr_db": snr(estimate)}, voice.numpy(), model.samplerate


def analyze(stage, isolated):
    if stage == "pitch":
        return check_pitch()
    import torch

    torch.set_num_threads(2)
    with torch.inference_mode():
        if stage == "separate" or isolated:
            metrics, signal, rate = separate()
            if stage == "separate":
                return metrics
        else:
            _, signal, rate, _ = fixture()
        samples = resample(signal, rate, RATE)
        if stage == "transcribe":
            import re
            import whisper

            model = whisper.load_model("tiny.en", device="cpu")
            text = model.transcribe(samples.numpy(), language="en", fp16=False,
                                    temperature=0.0)["text"]
            tokens = re.findall(r"[a-z]+|\d+", text.lower())
            words = [WORDS[int(t)-1] if t.isdigit() and 1 <= int(t) <= len(WORDS)
                     else t for t in tokens]
            return {"recognized": words, "word_error_rate": error_rate(words)}
        from torchaudio.pipelines import MMS_FA

        model = MMS_FA.get_model(with_star=False).eval()
        emission, _ = model(samples.unsqueeze(0))
        tokens = MMS_FA.get_tokenizer()(WORDS)
        spans = MMS_FA.get_aligner()(emission[0], tokens)
        unit = samples.numel() / (RATE * emission.size(1))
        starts = np.array([s[0].start * unit for s in spans])
        errors = 1000 * (starts - fixture()[3])
        return {"median_abs_ms": float(np.median(abs(errors))), "errors_ms": errors.tolist()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("stage", choices=["pitch", "separate", "transcribe", "align"])
    parser.add_argument("--isolated", action="store_true", help="Run Demucs first")
    args = parser.parse_args()
    if args.isolated and args.stage not in ("transcribe", "align"):
        parser.error("Use --isolated with transcribe or align")
    start, cpu = time.perf_counter(), time.process_time()
    result = analyze(args.stage, args.isolated)
    print(json.dumps({**vars(args), "metrics": result, "wall_s": time.perf_counter()-start,
                      "cpu_s": time.process_time()-cpu,
                      "peak_kib": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss},
                     allow_nan=False))
