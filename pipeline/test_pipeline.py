import json
from pathlib import Path
import pandas as pd

from export_json import normalize_series
from run_elo import fit_bradley_terry

ROOT = Path(__file__).resolve().parent


def test_seed_universe_balance():
    df = pd.read_csv(ROOT / "data" / "seed_cities.csv", dtype={"fips_place": str, "fips_county": str})
    assert len(df) == 100
    assert df["city_id"].nunique() == 100
    assert df["archetype"].value_counts().to_dict() == {
        "rail_suburb": 40,
        "mid_sized_city": 40,
        "lifestyle_uni": 20,
    }


def test_normalize_series_bounds_and_direction():
    vals = [10, 20, 30, 40, 10000]  # heavy-tailed outlier
    hi = normalize_series(vals, log_transform=True, higher_is_better=True)
    lo = normalize_series(vals, log_transform=True, higher_is_better=False)
    assert hi.min() >= 1.0 and hi.max() <= 100.0
    assert hi[-1] > hi[0]
    assert lo[0] > lo[-1]


def test_bradley_terry_ordering():
    cities = ["alpha", "beta", "gamma", "delta"]
    outcomes = [
        ("alpha", "beta", 1.0),
        ("alpha", "gamma", 1.0),
        ("alpha", "delta", 1.0),
        ("beta", "gamma", 1.0),
        ("beta", "delta", 1.0),
        ("gamma", "delta", 1.0),
    ]
    ratings = fit_bradley_terry(cities, outcomes)
    assert ratings["alpha"] > ratings["beta"] > ratings["gamma"] > ratings["delta"]
    assert all(1.0 <= v <= 100.0 for v in ratings.values())


def test_exported_cities_json_schema():
    doc = json.loads((ROOT.parent / "web" / "public" / "data" / "cities.json").read_text())
    assert doc["metadata"]["universe_size"] == 100
    assert len(doc["cities"]) == 100
    sample = doc["cities"][0]
    assert len(sample["scores"]) == 9
    assert all(1.0 <= v <= 100.0 for v in sample["scores"].values())
    assert sample["cost_inputs"]["median_home_value"] > 50_000
    assert all(
        isinstance(c.get("photo"), dict)
        and c["photo"].get("url", "").startswith("https://")
        and c["photo"].get("thumb_url", "").startswith("https://")
        for c in doc["cities"]
    )
