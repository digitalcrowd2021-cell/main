"""Run with an extracted Local Government Directory 'All Districts of India' CSV.

Ministry of Panchayati Raj, Government of India (GODL-India)
https://data.gov.in/resource/local-government-directory-lgd-districts
Snapshot mirror https://github.com/ramSeraph/opendata/releases/tag/lgd-latest
"""
import csv
import json
from pathlib import Path
import sys

states = {}
codes = set()
with Path(sys.argv[1]).open(encoding="utf-8-sig", newline="") as source:
    for row in csv.DictReader(source):
        state = row["State Name (In English)"].strip().removeprefix("The ").replace(" And ", " and ")
        district = row["District Name(In English)"].strip()
        code = row["District Code"]
        names = states.setdefault(state, [])
        if not state or not district or not code.isdigit() or code in codes or district in names:
            raise ValueError(row)
        codes.add(code)
        names.append(district)
if len(states) != 36 or len(codes) < 780:
    raise ValueError("Check LGD coverage before replacing the bundled snapshot")
data = {name: sorted(names) for name, names in states.items()}
target = Path(__file__).resolve().parents[1] / "src/lib/india-districts.json"
target.write_text(json.dumps(data, indent=2, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"Wrote {len(states)} states/UTs and {len(codes)} districts")
