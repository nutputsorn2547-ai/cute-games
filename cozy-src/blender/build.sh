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
"$PY" blender/room.py public/models/room_l1.glb
echo "done"
