#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "Script directory: $SCRIPT_DIR"

SOURCE="/run/media/spinelli/9506367e-e9ef-4125-af5b-e95889d7aee6/home/spinelli/condiviso/Immagini"
TARGET="/discone/condiviso/Immagini"
OUTPUT="$SCRIPT_DIR/missing_jpg_copy_commands.sh"
SOURCE_DIRS=()
ARGS=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --source|-s)
      SOURCE_DIRS+=("$2")
      shift 2
      ;;
    --target|-t)
      TARGET="$2"
      shift 2
      ;;
    --output|-o)
      OUTPUT="$2"
      shift 2
      ;;
    --use-exif-dirs|--exif-dirs)
      ARGS+=("$1")
      shift
      ;;
    --alt-exif-dir)
      ARGS+=("$1" "$2")
      shift 2
      ;;
    --help|-h)
      echo "Usage: $0 [--source DIR] [--target DIR] [--output FILE] [--use-exif-dirs] [--alt-exif-dir DIR]"
      exit 0
      ;;
    *)
      if [[ ${#SOURCE_DIRS[@]} -eq 0 && -z "${SOURCE_OVERRIDE:-}" && "$1" != "--" ]]; then
        SOURCE_DIRS+=("$1")
        SOURCE_OVERRIDE=1
      elif [[ -z "${TARGET_OVERRIDE:-}" ]]; then
        TARGET="$1"
        TARGET_OVERRIDE=1
      elif [[ -z "${OUTPUT_OVERRIDE:-}" ]]; then
        OUTPUT="$1"
        OUTPUT_OVERRIDE=1
      else
        ARGS+=("$1")
      fi
      shift
      ;;
  esac
done

if [[ ${#SOURCE_DIRS[@]} -eq 0 ]]; then
  SOURCE_DIRS=("$SOURCE")
fi

NODE_ARGS=()
for source_dir in "${SOURCE_DIRS[@]}"; do
  NODE_ARGS+=("--source" "$source_dir")
done

node "$SCRIPT_DIR/dist/find-jpg-copy-commands.js" "${NODE_ARGS[@]}" --target "$TARGET" --output "$OUTPUT" "${ARGS[@]}"

echo "Generated shell script: $OUTPUT"
