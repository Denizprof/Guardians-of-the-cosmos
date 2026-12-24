#!/bin/sh
# Render every picture at full quality into web/public/intro. PY: a Python with bpy, pillow and numpy.
# EARTH_MAP: NASA Blue Marble, equirectangular (globe.py only).
cd "$(dirname "$0")"
for job in ${*:-satellite camsat clouds echo motion mountain globe "valley.day" "valley.night" "valley.top" "valley.radar"}; do
  ${PY:-python3} "${job%%.*}.py" $(case $job in *.*) echo "${job#*.}";; esac) || exit 1
done
