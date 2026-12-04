#!/usr/bin/env bash
# Rebuild all GLB models from the Blender scripts.
# Needs Blender's Python module:  python3 -m venv .bl && .bl/bin/pip install bpy
# (or run with a Blender binary:  blender -b -P blender/character.py -- out.glb)
set -euo pipefail
cd "$(dirname "$0")/.."
PY="${BLENDER_PY:-python3}"
mkdir -p public/models
"$PY" blender/character.py public/models/character.glb
"$PY" blender/furniture.py public/models/furniture.glb
"$PY" blender/pets.py public/models/pets.glb
# houses come from src/config/houseShapes.json (shared with the game rules)
"$PY" blender/house.py l1 public/models/room_l1.glb
"$PY" blender/house.py l2 public/models/room_l2.glb
"$PY" blender/house.py l3 public/models/house_l3.glb
echo "done"
