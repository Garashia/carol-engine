"""Emit an RGBA twilight gradient as JSON for texture authoring. No packages required."""

import argparse
import json

parser = argparse.ArgumentParser()
parser.add_argument("--steps", type=int, choices=range(2, 257), default=16, metavar="2..256")
steps = parser.parse_args().steps
night, gold = (32, 29, 86), (255, 197, 111)
palette = [
    [round(a + (b - a) * i / (steps - 1)) for a, b in zip(night, gold)] + [255]
    for i in range(steps)
]
print(json.dumps(palette))
