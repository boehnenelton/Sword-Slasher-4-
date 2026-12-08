#!/usr/bin/env python3
"""
teleport_cli.py | Debug Mode Teleport Tool for Shadow_Link_Awakeing
Version: 1.0.0 | Date Created: 2026-12-03
Author Credit: Elton Boehnen · boehnenelton2024@gmail.com
License: PolyForm-Noncommercial-1.0.0
"""

import argparse
import glob
import os
import re
import sys

DIVIDER_49 = "=" * 49
SUBDIVIDER_49 = "-" * 49

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
GAME_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
CHUNKS_DIR = os.path.join(GAME_ROOT, "game_data", "raw", "chunks")
JS_MAIN_PATH = os.path.join(GAME_ROOT, "Engines", "JS", "main.js")


def discover_chunks():
    """Return sorted list of available chunk filenames."""
    if not os.path.isdir(CHUNKS_DIR):
        return []
    return sorted(
        os.path.basename(chunk_file_path)
        for chunk_file_path in glob.glob(os.path.join(CHUNKS_DIR, "*.bejson"))
    )


def list_chunks():
    """Print available chunks in 49-col format."""
    print(DIVIDER_49)
    print(" DEBUG TELEPORT — AVAILABLE CHUNKS")
    print(SUBDIVIDER_49)
    discovered_chunks = discover_chunks()
    if not discovered_chunks:
        print(" (no .bejson chunks found)")
    else:
        for chunk_index, chunk_filename in enumerate(discovered_chunks, 1):
            print(f" {chunk_index:2d}. {chunk_filename[:42]}")
    print(DIVIDER_49)


def warp_js_engine(coord_x: int, coord_y: int, dry_run: bool = False) -> int:
    """Bind overworld_grid_chunk_<x>_<y>.105a.bejson into Engines/JS/main.js."""
    target_filename = f"overworld_grid_chunk_{coord_x}_{coord_y}.105a.bejson"
    full_chunk_path = os.path.join(CHUNKS_DIR, target_filename)
    if not os.path.isfile(full_chunk_path):
        print(f"[ERR] Missing chunk: {target_filename}")
        return 1
    if not os.path.isfile(JS_MAIN_PATH):
        print(f"[ERR] Missing JS engine: {JS_MAIN_PATH}")
        return 1

    with open(JS_MAIN_PATH, "r", encoding="utf-8") as js_read_handle:
        js_source_text = js_read_handle.read()

    chunk_binding_pattern = r"(\{ key: 'overworld_chunk', url: new URL\('chunks/)[^']+(')"
    updated_source_text, replacement_count = re.subn(
        chunk_binding_pattern, rf"\g<1>{target_filename}\g<2>", js_source_text, count=1
    )
    if replacement_count == 0:
        print("[ERR] Could not locate overworld_chunk binding in main.js")
        return 1

    print(DIVIDER_49)
    print(" DEBUG TELEPORT — WARP TARGET")
    print(SUBDIVIDER_49)
    print(f" Grid   : overworld_grid [{coord_x},{coord_y}]")
    print(f" Chunk  : {target_filename[:38]}")
    print(f" Mode   : {'DRY-RUN' if dry_run else 'APPLIED'}")
    print(DIVIDER_49)

    if not dry_run:
        with open(JS_MAIN_PATH, "w", encoding="utf-8") as js_write_handle:
            js_write_handle.write(updated_source_text)
    return 0


def main() -> int:
    cli_parser = argparse.ArgumentParser(description="Debug Mode Teleport Tool (49-Col)")
    cli_parser.add_argument("--list", action="store_true", help="List available chunks")
    cli_parser.add_argument("--warp", nargs=2, type=int, metavar=("X", "Y"), help="Warp JS engine overworld_chunk to [X, Y]")
    cli_parser.add_argument("--dry-run", action="store_true", help="Preview warp without modifying main.js")
    cli_parsed_args = cli_parser.parse_args()

    if cli_parsed_args.list:
        list_chunks()
        return 0
    if cli_parsed_args.warp is not None:
        return warp_js_engine(cli_parsed_args.warp[0], cli_parsed_args.warp[1], dry_run=cli_parsed_args.dry_run)

    cli_parser.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(main())
