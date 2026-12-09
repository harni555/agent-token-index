"""Build a small, source-linked Lambda rate history from saved observations."""
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIGS = {
    "lambda-nvidia-h100-pcie-80gb-1x": ("H100", "1× PCIe · 80 GB", "#7eb3ff"),
    "lambda-nvidia-h100-sxm-80gb-1x": ("H100", "1× SXM · 80 GB", "#68daba"),
    "lambda-nvidia-hgx-h100-80gb-8x": ("H100", "8× SXM · 80 GB", "#f8bc73"),
    "lambda-nvidia-b200-sxm6-180gb-1x": ("B200", "1× SXM · 180 GB", "#68daba"),
    "lambda-nvidia-hgx-b200-180gb-8x": ("B200", "8× HGX · 180 GB", "#f8bc73"),
}
AFFECTED = dict(zip(CONFIGS, [3.79, 4.89, 4.59, 7.99, 7.69]))
FIRST_POSTED = "2026-11-09"
EFFECTIVE = "2026-11-16"
NOTICE = "https://sub-pulse.com/blog/gpu-rental-price-rises-november-2026/"
CAPTURES = "https://github.com/harni555/agent-token-index/blob/main/"
FIRST_OWN = "2026-10-28"

# This alias is scoped to the exact Lambda configuration. The archived rate
# card changed its 8-GPU display name from NVIDIA H100 SXM/B200 SXM6 to HGX.
ALIASES = {
    "lambda-nvidia-h100-sxm-80gb-8x": "lambda-nvidia-hgx-h100-80gb-8x",
    "lambda-nvidia-b200-sxm6-180gb-8x": "lambda-nvidia-hgx-b200-180gb-8x",
}

def build(root=ROOT):
    points = {key: {} for key in CONFIGS}
    archive = json.loads((root / "data/gpu-history-seed.json").read_text())
    for p in sorted(archive, key=lambda p: p["date"]):
        if p["date"] < FIRST_OWN:
            points[p["id"]][p["date"] if p.get("milestone") else p["date"][:7]] = {**p, "kind": "archived"}
    paths = sorted((root / "data/gpu-snapshots").glob("*.json"))
    paths += [root / "public/data/gpu-prices.json"]
    latest = {}
    for path in paths:
        data = json.loads(path.read_text())
        for provider in data["providers"]:
            if provider["id"] != "lambda" or provider["status"] != "current":
                continue  # A failed refresh is not a fresh price observation.
            stamp = provider["observed_at"]
            day = datetime.fromisoformat(stamp).astimezone(timezone.utc).date().isoformat()
            for offer in provider["offers"]:
                key = ALIASES.get(offer["id"], offer["id"])
                if key not in points or offer["pricing_type"] != "on-demand":
                    continue
                price = offer["price_usd_per_gpu_hour"]
                if FIRST_POSTED <= day < EFFECTIVE and AFFECTED.get(key) == price:
                    continue  # Future rate, not yet in force; see event metadata.
                if key in latest and stamp < latest[key].get(day, ""):
                    continue
                latest.setdefault(key, {})[day] = stamp
                points[key][day] = {"date": day, "price": price, "kind": "captured",
                                    "url": CAPTURES + path.relative_to(root).as_posix()}
    return {
        "schema_version": 1, "provider": "Lambda",
        "event": {"posted": FIRST_POSTED, "effective": EFFECTIVE, "url": NOTICE},
        "series": [{"id": key, "family": config[0], "label": config[1], "color": config[2],
                    "points": sorted({p["date"]: p for p in points[key].values()}.values(), key=lambda p: p["date"])}
                   for key, config in CONFIGS.items()],
    }

if __name__ == "__main__":
    (ROOT / "public/data/gpu-history.json").write_text(
        json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n")
