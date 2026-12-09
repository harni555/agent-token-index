import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from gpu_history import build

class GpuHistoryTest(unittest.TestCase):
    def setUp(self):
        self.data = build(ROOT)
        self.series = {s["id"]: s["points"] for s in self.data["series"]}

    def test_sources_and_order(self):
        self.assertEqual(len(self.series), 22)
        self.assertEqual(len({s["family"] for s in self.data["series"]}), 8)
        for points in self.series.values():
            self.assertEqual([p["date"] for p in points], sorted({p["date"] for p in points}))
            for point in points:
                self.assertGreater(point["price"], 0)
                self.assertTrue(point["url"].startswith(("https://lambda.com/", "https://web.archive.org/", "https://github.com/harni555/")))
                self.assertEqual(point["kind"], "archived" if point["date"] < "2026-10-28" else "captured")

    def test_visible_configurations(self):
        self.assertEqual(self.series["lambda-nvidia-h100-pcie-80gb-1x"][0]["price"], 2.40)
        self.assertEqual(self.series["lambda-nvidia-hgx-b200-180gb-8x"][0]["price"], 4.99)
        self.assertTrue(any(p["kind"] == "archived" for p in self.series["lambda-nvidia-b200-sxm6-180gb-1x"]))
        self.assertTrue(all(any(p["date"] == "2026-10-28" for p in series) for series in self.series.values()))

    def test_advance_notice_is_not_in_force(self):
        self.assertEqual(self.data["event"]["posted"], "2026-11-09")
        self.assertEqual(self.data["event"]["effective"], "2026-11-16")
        for points in self.series.values():
            self.assertNotIn("2026-11-09", [p["date"] for p in points])
            self.assertIn("2026-11-16", [p["date"] for p in points])

    def test_a100_keeps_instance_size_and_memory_variants(self):
        ids = {s["id"]: s for s in self.data["series"] if s["family"] == "A100"}
        self.assertEqual(len(ids), 6)
        for mem in (40, 80):
            rows = ids[f"lambda-nvidia-hgx-a100-{mem}gb-8x"]
            self.assertEqual(rows["gpu_count"], 8)
            self.assertIn(f"{mem} GB", rows["label"])
            self.assertTrue(any(p["date"] == "2026-10-28" for p in rows["points"]))
