#!/bin/sh
# The EU4 1444 map: locate provinces, match them to reference shapes, rebuild the map, write the data.
set -e
cd "$(dirname "$0")/../.."
python3 tools/reference/geometry.py
python3 tools/reference/owners.py
SHAPES_ONLY=1 python3 tools/eu4/match.py
python3 tools/eu4/locate.py
python3 tools/eu4/match.py
node tools/build-map.mjs
python3 tools/eu4/apply_map.py
python3 tools/eu4/missions.py
python3 tools/eu4/decisions.py
