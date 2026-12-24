"""Fit the streets north of Canning Town between the building footprints of 1891-96, as trace_south_streets.py does further south.

data/maps/north-streets-1893.txt holds the streets of Stratford, West Ham, Forest Gate, Upton and Plaistow as read by eye
from the OS five-foot plan. Writes data/maps/north-streets-1893.geojson.
"""
import trace_south_streets as streets

streets.AREA = (-1500, -2900, 2720, 640)
streets.STREETS = "north-streets-1893"
streets.LINK = 34
streets.CACHE = streets.ROOT / ".world-bake/north-footprints.pickle"

if __name__ == "__main__":
    streets.main([], [])
