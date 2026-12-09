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
# Match exact form factor, memory and GPU count. Keep desktop A6000 separate
# from the earlier Quadro RTX 6000. Never substitute a different instance.
CONFIGS.update({
    "lambda-nvidia-h100-sxm-80gb-2x": ("H100", "2× SXM · 80 GB", "#bf9cfa"),
    "lambda-nvidia-h100-sxm-80gb-4x": ("H100", "4× SXM · 80 GB", "#fb8796"),
    "lambda-nvidia-b200-sxm6-180gb-2x": ("B200", "2× SXM · 180 GB", "#bf9cfa"),
    "lambda-nvidia-b200-sxm6-180gb-4x": ("B200", "4× SXM · 180 GB", "#fb8796"),
    "lambda-nvidia-a100-sxm-40gb-1x": ("A100", "1× SXM · 40 GB", "#68daba"),
    "lambda-nvidia-a100-pcie-40gb-1x": ("A100", "1× PCIe · 40 GB", "#7eb3ff"),
    "lambda-nvidia-a100-pcie-40gb-2x": ("A100", "2× PCIe · 40 GB", "#bf9cfa"),
    "lambda-nvidia-a100-pcie-40gb-4x": ("A100", "4× PCIe · 40 GB", "#fb8796"),
    "lambda-nvidia-hgx-a100-40gb-8x": ("A100", "8× SXM · 40 GB", "#f8bc73"),
    "lambda-nvidia-hgx-a100-80gb-8x": ("A100", "8× SXM · 80 GB", "#c5d974"),
    "lambda-nvidia-gh200-96gb-1x": ("GH200", "1× Grace Hopper · 96 GB", "#68daba"),
    "lambda-nvidia-a10-24gb-1x": ("A10", "1× A10 · 24 GB", "#7eb3ff"),
    "lambda-nvidia-a6000-48gb-1x": ("A6000", "1× A6000 · 48 GB", "#68daba"),
    "lambda-nvidia-a6000-48gb-2x": ("A6000", "2× A6000 · 48 GB", "#bf9cfa"),
    "lambda-nvidia-a6000-48gb-4x": ("A6000", "4× A6000 · 48 GB", "#fb8796"),
    "lambda-nvidia-quadro-rtx-6000-24gb-1x": ("Quadro RTX 6000", "1× Quadro · 24 GB", "#68daba"),
    "lambda-nvidia-tesla-v100-16gb-8x": ("V100", "8× Tesla · 16 GB", "#f8bc73"),
})
FIRST_POSTED = "2026-11-09"
EFFECTIVE = "2026-11-16"
NOTICE = "https://sub-pulse.com/blog/gpu-rental-price-rises-november-2026/"
CAPTURES = "https://github.com/harni555/agent-token-index/blob/main/"
FIRST_OWN = "2026-10-28"

# This alias is scoped to the exact Lambda configuration. The archived rate
# card switched the 8-GPU B200, H100 and A100 product labels to HGX.
ALIASES = {
    "lambda-nvidia-h100-sxm-80gb-8x": "lambda-nvidia-hgx-h100-80gb-8x",
    "lambda-nvidia-b200-sxm6-180gb-8x": "lambda-nvidia-hgx-b200-180gb-8x",
    "lambda-nvidia-a100-sxm-40gb-8x": "lambda-nvidia-hgx-a100-40gb-8x",
    "lambda-nvidia-a100-sxm-80gb-8x": "lambda-nvidia-hgx-a100-80gb-8x",
}

def build(root=ROOT):
    points = {key: {} for key in CONFIGS}
    archive = json.loads((root / "data/gpu-history-seed.json").read_text())
    for p in sorted(archive, key=lambda p: p["date"]):
        if p["date"] < FIRST_OWN:
            points[p["id"]][p["date"] if p.get("milestone") or p.get("comparison") else p["date"][:7]] = {**p, "kind": "archived"}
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
            if FIRST_POSTED <= day < EFFECTIVE:
                continue  # This rate card was explicitly marked effective November 16.
            for offer in provider["offers"]:
                key = ALIASES.get(offer["id"], offer["id"])
                if key not in points or offer["pricing_type"] != "on-demand":
                    continue
                price = offer["price_usd_per_gpu_hour"]
                if key in latest and stamp < latest[key].get(day, ""):
                    continue
                latest.setdefault(key, {})[day] = stamp
                points[key][day] = {"date": day, "price": price, "kind": "captured",
                                    "url": CAPTURES + path.relative_to(root).as_posix()}
    return {
        "schema_version": 1, "provider": "Lambda", "aliases": ALIASES,
        "event": {"posted": FIRST_POSTED, "effective": EFFECTIVE, "url": NOTICE},
        "series": [{"id": key, "family": config[0], "label": config[1], "color": config[2],
                    "gpu_count": int(key.rsplit("-", 1)[1][:-1]),
                    "points": sorted({p["date"]: p for p in points[key].values()}.values(), key=lambda p: p["date"])}
                   for key, config in CONFIGS.items()],
    }

if __name__ == "__main__":
    (ROOT / "public/data/gpu-history.json").write_text(
        json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n")
