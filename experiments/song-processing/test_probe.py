import unittest

from probe import GAIN, REFERENCE, fixture, measure_alignment, mix, verify


class SignalTests(unittest.TestCase):
    def setUp(self):
        self.noise, self.pulses = fixture()

    def test_alignment_and_independent_gain(self):
        offsets = measure_alignment(self.noise, self.pulses)
        self.assertEqual(offsets, [1776, 1824, 1872, 1920, 1968])
        for gain in GAIN:
            with self.subTest(gain=gain):
                out = mix(self.noise, self.pulses, offsets, gain)
                verify(self.noise, out, gain)
                self.assertEqual(out[0], self.noise[0])
                for i in REFERENCE:
                    self.assertAlmostEqual(out[i] - self.noise[i], 0.75 * gain)

    def test_missing_pulse_stops_alignment(self):
        self.pulses[REFERENCE[0] + 1776] = 0.0
        with self.assertRaisesRegex(ValueError, "observed 4"):
            measure_alignment(self.noise, self.pulses)

    def test_uncorrected_drift_fails_verification(self):
        out = mix(self.noise, self.pulses, [1776] * len(REFERENCE), 1.0)
        with self.assertRaises(AssertionError):
            verify(self.noise, out, 1.0)
