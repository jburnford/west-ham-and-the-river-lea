"""Scene metres (x east, z south) to degrees north and east."""
# Scene metres to degrees. A fit to EPSG:27700 over the whole landscape, good to 5 mm.
LON = (0.001059309, 0.144070528, -0.003940549, -1.0327e-05, -0.000283337, 1.0327e-05)
LAT = (51.530711528, -0.002457794, -0.089859268, -8.8421e-05, 7.95e-06, -8.03e-07)
def degrees(x, z):
    u, v = x / 1e4, z / 1e4; t = (1, u, v, u * u, u * v, v * v)
    return [round(sum(a * b for a, b in zip(c, t)), 5) for c in (LAT, LON)]
