"""Build Lyle's May 1900 works from registered British National Grid traces."""
from registered_factory_builder import build_registered_factory

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TRACE = ROOT / 'data/maps/silvertown-lyle-traces.geojson'
REGISTRATION = ROOT / 'data/maps/silvertown-lyle-registration.json'
CONTROLS = ROOT / 'data/maps/silvertown-lyle-os-controls.geojson'
OUTPUT = ROOT / 'docs/data/silvertown-lyle.json'


def build():
    return build_registered_factory(ROOT, TRACE, REGISTRATION, CONTROLS, ['docs/data/silvertown-factories.json'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    result = build()
    if args.check:
        assert OUTPUT.read_text() == result, 'Lyle geometry is stale; rebuild it.'
    else:
        OUTPUT.write_text(result)
    data = json.loads(result)
    print(f"Lyle: {len(data['buildings'])} ranges, {len(data['structures'])} annotated chimneys, "
          f"{len(data['railways'])} clear rail routes; registration and source checks passed.")
