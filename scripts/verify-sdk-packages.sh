#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob

packages=(bin/packages/*/custom/*.{ipk,apk} bin/targets/*/*/*.{ipk,apk})
for file in "${packages[@]}"; do
  printf '%s\n' "$file"
done

for required in "${1:?expected backend package name}" luci-app-portweaver; do
  found=false
  for file in "${packages[@]}"; do
    [[ -s "$file" && -f "$file" ]] || continue
    case "${file##*/}" in
      "$required"_[0-9]*.ipk|"$required"-[0-9]*.apk)
        found=true
        break
        ;;
    esac
  done
  if [[ "$found" == false ]]; then
    printf 'SDK did not produce a %s package\n' "$required" >&2
    exit 1
  fi
done
