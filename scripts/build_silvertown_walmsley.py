"""Build Walmsley's May 1900 malt factory from independent G33 registration."""
import argparse
import json
from pathlib import Path

from registered_factory_builder import build_registered_factory

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'docs/data/silvertown-walmsley.json'


def build():
    return build_registered_factory(
        ROOT, 'data/maps/silvertown-walmsley-traces.geojson',
        'data/maps/silvertown-walmsley-registration.json',
        'data/maps/silvertown-walmsley-os-controls.geojson',
        ['docs/data/silvertown-factories.json', 'docs/data/silvertown-lyle.json',
         'docs/data/silvertown-anglo.json'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    result = build()
    if args.check:
        assert OUTPUT.read_text() == result, 'Walmsley geometry is stale; rebuild it.'
    else:
        OUTPUT.write_text(result)
    data = json.loads(result)
    print(f"Walmsley: {len(data['buildings'])} ranges, one reported 180-foot shaft, "
          'two iron gangways; registration, neighbour and water checks passed.')
