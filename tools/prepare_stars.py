"""Convert a local HYG CSV and optional Stellarium HIP polylines. No network."""
import argparse
import csv
import gzip
import json
import math
import sys
from pathlib import Path


def number(value):
    try:
        n = float(value)
    except (ValueError, TypeError):
        return None
    return n if math.isfinite(n) else None


def positive_id(value):
    raw = str(value).strip()
    if raw.isascii() and raw.isdigit() and int(raw) > 0:
        return int(raw)
    return None


def load_groups(files):
    groups, anchors = {}, set()
    for filename in files:
        data = json.loads(Path(filename).read_text(encoding="utf-8-sig"))
        if not isinstance(data, dict) or not isinstance(data.get("constellations"), list):
            raise ValueError(f"{filename}: expected a constellations list")
        for group in data["constellations"]:
            key = group.get("id") if isinstance(group, dict) else None
            if not isinstance(key, str) or not key.strip() or key in groups:
                raise ValueError(f"{filename}: missing or duplicate group ID {key!r}")
            groups[key] = []
            lines = group.get("lines", [])
            if not isinstance(lines, list):
                raise ValueError(f"{key}: expected lines array")
            for line in lines:
                if not isinstance(line, list):
                    raise ValueError(f"{key}: expected an array of HIP numbers")
                thin = line[:1] == ["thin"]
                ids = [positive_id(i) for i in line[int(thin):]]
                if None in ids:
                    raise ValueError(f"{key}: unsupported line {line!r}")
                groups[key].append((thin, ids))
                anchors.update(ids)
    return groups, anchors


def read_stars(path, anchors, limit, report):
    opener = gzip.open if path.suffix.lower() == ".gz" else open
    best, seen, dup = {}, set(), set()
    with opener(path, "rt", encoding="utf-8-sig", newline="") as stream:
        rows = csv.DictReader(stream)
        missing = {"id", "hip", "ra", "dec", "mag"} - set(rows.fieldnames or [])
        if missing:
            raise ValueError(f"Missing columns: {sorted(missing)}")
        for row in rows:
            report["rows"] += 1
            if (row["id"] or "").strip() == "0":
                report["solar"] += 1
                continue
            hyg, hip = positive_id(row["id"]), positive_id(row["hip"])
            ra, dec, mag = (number(row[k]) for k in ("ra", "dec", "mag"))
            if (not hyg or ra is None or not 0 <= ra < 24 or dec is None
                    or not -90 <= dec <= 90 or mag is None):
                report["invalidRows"].append(rows.line_num)
                continue
            key = f"hip:{hip}" if hip else f"hyg:{hyg}"
            if key in seen:
                dup.add(key)
            seen.add(key)
            if mag > limit and hip not in anchors:
                report["filtered"] += 1
                continue
            rank = (mag, hyg)
            if key in best and best[key][0] <= rank:
                continue
            dist = number(row.get("dist"))
            star = dict(id=key, hip=hip, raDeg=ra * 15, decDeg=dec, mag=mag,
                        distPc=dist if dist and 0 < dist < 100000 else None,
                        ci=number(row.get("ci")), pmRa=number(row.get("pmra")),
                        pmDec=number(row.get("pmdec")), name=(row.get("proper") or "").strip())
            for field in ['spect', 'bayer', 'flam', 'hd', 'con']:
                if (value := row.get(field, '').strip()):
                    star[field] = value
            if star['distPc'] and number(row.get('absmag')) is not None:
                star['absolute'] = number(row.get('absmag'))
            best[key] = (rank, star)
    report["duplicates"] = sorted(dup)
    return {key: best[key][1] for key in sorted(best)}


def convert(path, cultures=(), limit=6.5):
    if not math.isfinite(limit):
        raise ValueError("Magnitude must be finite")
    groups, anchors = load_groups(cultures)
    report = dict(rows=0, solar=0, filtered=0, invalidRows=[], emptyGroups=[])
    stars = read_stars(Path(path), anchors, limit, report)
    if not stars:
        raise ValueError("No usable stars. Check the file and magnitude threshold.")
    report["missingHip"] = sorted(i for i in anchors if f"hip:{i}" not in stars)
    paths = []
    for key, lines in groups.items():
        before = len(paths)
        for thin, ids in lines:
            segment = []
            for hip in [*ids, None]:
                ref = f"hip:{hip}"
                if ref in stars:
                    if not segment or segment[-1] != ref:
                        segment.append(ref)
                else:
                    if len(segment) >= 2:
                        paths.append(dict(groupId=key, thin=thin, ids=segment))
                    segment = []
        if before == len(paths):
            report["emptyGroups"].append(key)
    return dict(schemaVersion=1, limitMag=limit, stars=list(stars.values()),
                paths=paths, report=report)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--culture", action="append", default=[], type=Path)
    parser.add_argument("--limit-mag", type=float, default=6.5)
    args = parser.parse_args()
    if args.out.resolve() in [p.resolve() for p in [args.csv, *args.culture]]:
        parser.error("Output must differ from the source files")
    try:
        data = convert(args.csv, args.culture, args.limit_mag)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        args.out.write_text(payload + "\n", encoding="utf-8")
    except (OSError, ValueError, csv.Error, EOFError) as error:
        parser.error(str(error))
    print(f"{len(data['stars'])} stars, {len(data['paths'])} paths -> {args.out}")
    for key, value in data["report"].items():
        print(key, len(value) if isinstance(value, list) else value)
    return 0


if __name__ == "__main__":
    sys.exit(main())
