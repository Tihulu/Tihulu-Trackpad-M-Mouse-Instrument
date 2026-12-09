#!/bin/bash
set -eu
source_dir=$1
scratch_dir=$2
output_file=$3
shift 3
args=(--package-path "$source_dir" --scratch-path "$scratch_dir" -c release)
for arch in "$@"; do args+=(--arch "$arch"); done
swift build "${args[@]}" --product TihuluVocalMotor -j 3
binary_dir=$(swift build "${args[@]}" --show-bin-path)
cp "$binary_dir/libTihuluVocalMotor.dylib" "$output_file"
/usr/bin/codesign --force --sign - "$output_file"
