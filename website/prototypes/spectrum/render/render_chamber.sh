#!/bin/bash
# The glass of issue 2's cover (scope.js): three layers, each in its own passes, then packed for large and small screens.
# About fifteen minutes on four CPU cores. PY is a Python with bpy, numpy and pillow.
cd "$(dirname "$0")" && PY=${PY:-../blender-venv/bin/python} && mkdir -p chamber && $PY chamber_patterns.py chamber/tex
j() { f=chamber/$1-$2.exr; [ -f $f ] || { TEX=chamber/tex LAYER=$1 PASS=$2 $PY chamber.py chamber/part.exr $3 $4 > /dev/null 2>&1 && mv chamber/part.exr $f; }; echo "$1 $2 $(date +%T)"; }
for l in mid front; do j $l own 3072 6; j $l bend 3072 12; j $l tint 3072 40; done; j back tint 3072 28
$PY chamber_pack.py chamber ../assets/scope 3072 82 && $PY chamber_pack.py chamber ../assets/scope-m 1536 80
