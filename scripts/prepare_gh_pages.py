#!/usr/bin/env python3
"""
Prepare app/dist/ for GitHub Pages static hosting:
- Copy all PDF files <= 50 MB from workspace into app/dist/files/<NFC path>
  matching catalog.json fileUrl (URL-decoded)
- Create app/dist/.nojekyll
- Verify total size and ensure no single file exceeds 50 MB
"""
from __future__ import annotations

import json
import shutil
import unicodedata
import urllib.parse
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent.parent
WORKSPACE_ROOT = APP_DIR.parent
DIST_DIR = APP_DIR / "dist"
CATALOG_PATH = APP_DIR / "public" / "data" / "catalog.json"
MAX_FILE_BYTES = 50 * 1024 * 1024


def main() -> None:
    if not DIST_DIR.exists():
        raise SystemExit("app/dist does not exist. Run npm.cmd run build first.")

    cat = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    copied = 0
    skipped = 0
    total_copied_bytes = 0

    for it in cat["items"]:
        fmt = (it.get("format") or "").lower()
        size_bytes = int(it.get("sizeBytes") or 0)
        if fmt != "pdf" or size_bytes == 0 or size_bytes > MAX_FILE_BYTES:
            skipped += 1
            continue

        rel_src = Path(it["relativePath"])
        src = WORKSPACE_ROOT / rel_src
        if not src.exists():
            print(f"WARNING missing source PDF: {src}")
            continue

        file_url = it.get("fileUrl") or ""
        decoded_sub = urllib.parse.unquote(file_url.lstrip("/"))
        if decoded_sub.startswith("files/"):
            decoded_sub = decoded_sub[len("files/") :]
        # Normalize to NFC for Linux GitHub Pages servers
        nfc_sub = unicodedata.normalize("NFC", decoded_sub)
        dest = DIST_DIR / "files" / Path(nfc_sub)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dest)
        copied += 1
        total_copied_bytes += src.stat().st_size

    # Create .nojekyll
    (DIST_DIR / ".nojekyll").write_text("", encoding="utf-8")

    # Audit dist/
    total_size = 0
    file_count = 0
    oversized: list[tuple[str, int]] = []
    for p in DIST_DIR.rglob("*"):
        if p.is_file():
            sz = p.stat().st_size
            total_size += sz
            file_count += 1
            if sz > MAX_FILE_BYTES:
                oversized.append((str(p.relative_to(DIST_DIR)), sz))

    print(
        f"Prepared GH Pages dist/: copied {copied} PDFs ({total_copied_bytes / 1024 / 1024:.2f} MB), skipped {skipped} items."
    )
    print(f"Total dist/ size: {total_size / 1024 / 1024:.2f} MB across {file_count} files.")
    if oversized:
        raise SystemExit(f"Found oversized files > 50MB: {oversized}")


if __name__ == "__main__":
    main()
