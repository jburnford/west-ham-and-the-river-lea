"""Fit the streets on the London side of the Lea between the building footprints of 1891-96, as trace_south_streets.py does further east.

data/maps/west-streets-1893.txt holds the streets from Hackney Wick to Blackwall as read by eye from the OS five-foot plan.
Writes data/maps/west-streets-1893.geojson.
"""
import trace_south_streets as streets

streets.AREA = (-2250, -1750, 720, 3000)
streets.STREETS = "west-streets-1893"
streets.LINK = 34
streets.ALLOWED = 4  # a station stands on Old Ford Road, a railway bridge is mapped over Wallis Road, and courts are narrow
streets.CACHE = streets.ROOT / ".world-bake/west-footprints.pickle"

if __name__ == "__main__":
    streets.main([], [])
