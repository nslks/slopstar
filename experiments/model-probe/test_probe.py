import unittest

import numpy as np

from probe import WORDS, error_rate, fixture


class TestProbe(unittest.TestCase):
    def test_known_signal(self):
        clean, mixture, rate, times = fixture()
        self.assertEqual(len(times), len(WORDS))
        self.assertTrue(np.all(np.diff(times) > 0))
        self.assertLess(times[-1], len(clean) / rate)
        self.assertAlmostEqual(float(np.std(mixture - clean)), 0.025, places=3)

    def test_edit_distance(self):
        self.assertEqual(error_rate(WORDS), 0)
        self.assertEqual(error_rate([]), 1)
        self.assertEqual(error_rate(WORDS + ["extra"]), 0.1)
        self.assertEqual(error_rate(WORDS[1:]), 0.1)
        self.assertEqual(error_rate(["wrong", *WORDS[1:]]), 0.1)
