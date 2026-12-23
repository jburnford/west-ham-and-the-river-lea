"""Build Anglo-Continental Guano Works from registered British National Grid traces."""
from registered_factory_builder import build_registered_factory

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TRACE = ROOT / 'data/maps/silvertown-anglo-traces.geojson'
REGISTRATION = ROOT / 'data/maps/silvertown-lyle-registration.json'
CONTROLS = ROOT / 'data/maps/silvertown-lyle-os-controls.geojson'
OUTPUT = ROOT / 'docs/data/silvertown-anglo.json'


def build():
    return build_registered_factory(ROOT, TRACE, REGISTRATION, CONTROLS, ['docs/data/silvertown-factories.json', 'docs/data/silvertown-lyle.json'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    result = build()
    if args.check:
        assert OUTPUT.read_text() == result, 'Anglo geometry is stale; rebuild it.'
    else:
        OUTPUT.write_text(result)
    data = json.loads(result)
    print(f"Anglo: {len(data['buildings'])} ranges, {len(data['structures'])} chimneys (one measured), "
          f"{len(data['railways'])} clear rail routes; registration and source checks passed.")
