"""Synthetic fixtures only. Test in a temporary directory."""
import gzip
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from prepare_stars import convert


DATA = """id,hip,ra,dec,mag,dist,proper,ci,pmra,pmdec
0,,0,0,-26,0,Sol,,,
1,1,6,15,2,100000,甲,0,-1,2
2,2,23.5,-90,9,0,乙,,,
3,3,8,5,4,10,丙,,,
4,3,9,5,1,10,丁,,,
5,,4,7,3,NaN,戊,,,
6,6,0,90,8,9,己,,,
7,7,,4,1,7,庚,,,
8,8,24,4,1,7,辛,,,
9,9,1,91,1,7,壬,,,
10,10,1,20,INF,7,癸,,,
"""


class CatalogTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.csv = self.root / "测试.csv"
        self.csv.write_text(DATA, encoding="utf-8-sig")
        self.index = self.root / "index.json"
        self.groups([{"id": "sample", "lines": [["thin", 1, 2, 99, 3, 1]]},
                     {"id": "empty"}, {"id": "solo", "lines": [[7, 2]]}])

    def groups(self, groups):
        self.index.write_text(json.dumps({"constellations": groups}), encoding="utf-8")

    def test_units_and_blanks(self):
        data = convert(self.csv)
        stars = {s["id"]: s for s in data["stars"]}
        self.assertEqual(set(stars), {"hip:1", "hip:3", "hyg:5"})
        s = stars["hip:1"]
        self.assertEqual((s["raDeg"], s["pmRa"], s["pmDec"], s["ci"]), (90, -1, 2, 0))
        self.assertIsNone(s["distPc"])
        self.assertIsNone(stars["hyg:5"]["distPc"])
        self.assertEqual(data["report"]["solar"], 1)
        self.assertEqual(len(data["report"]["invalidRows"]), 4)

    def test_duplicate_and_cut(self):
        data = convert(self.csv, [self.index])
        stars = {s["id"]: s for s in data["stars"]}
        self.assertEqual(stars["hip:3"]["name"], "丁")
        self.assertEqual(stars["hip:3"]["distPc"], 10)
        self.assertEqual(data["report"]["duplicates"], ["hip:3"])
        self.assertEqual(stars["hip:2"]["raDeg"], 352.5)
        self.assertIsNone(stars["hip:2"]["distPc"])
        self.assertNotIn("hip:6", stars)

    def test_no_bridge(self):
        data = convert(self.csv, [self.index])
        self.assertEqual(data["paths"], [
            dict(groupId="sample", thin=True, ids=["hip:1", "hip:2"]),
            dict(groupId="sample", thin=True, ids=["hip:3", "hip:1"])])
        self.assertEqual(data["report"]["missingHip"], [7, 99])
        self.assertEqual(data["report"]["emptyGroups"], ["empty", "solo"])

    def test_unsupported_and_duplicate(self):
        with self.assertRaises(ValueError):
            convert(self.csv, [self.index, self.index])
        self.groups([{"id": "bad", "lines": [["unknown", 2]]}])
        with self.assertRaises(ValueError):
            convert(self.csv, [self.index])
        with self.assertRaises(ValueError):
            convert(self.csv, limit=float("nan"))

    def test_cli_gzip(self):
        source = self.root / "hyg.csv.gz"
        source.write_bytes(gzip.compress(self.csv.read_bytes()))
        dest = self.root / "输出" / "stars.json"
        result = subprocess.run([sys.executable, "-B", str(Path(__file__).with_name("prepare_stars.py")),
                                 str(source), "--culture", str(self.index), "--out", str(dest)],
                                capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(dest.read_text(encoding="utf-8")), convert(self.csv, [self.index]))


if __name__ == "__main__":
    unittest.main(verbosity=2)
