#!/usr/bin/env python3
"""
Deterministic, idempotent corpus processing & indexing pipeline (M1: F1–F5)
for Grade 5 Study Web App (Nguyễn Đăng Đạo & Lê Quý Đôn).

Strictly read-only on all 124 original study files outside `app/`.
Never invokes Word.Application COM or ExportAsFixedFormat.
"""

from __future__ import annotations

import argparse
import bisect
from dataclasses import dataclass, field
from datetime import datetime, timezone
import hashlib
import html
import io
import json
import os
from pathlib import Path
import re
import shutil
import struct
import sys
import unicodedata
import urllib.parse
import zipfile

from lxml import etree
from PIL import Image
import pymupdf


# ---------------------------------------------------------------------------
# Paths & Constants
# ---------------------------------------------------------------------------

SCRIPT_DIR = Path(__file__).resolve().parent
APP_DIR = SCRIPT_DIR.parent
WORKSPACE_ROOT = APP_DIR.parent
PUBLIC_DIR = APP_DIR / "public"
DATA_DIR = PUBLIC_DIR / "data"
RENDERED_DIR = PUBLIC_DIR / "rendered"

ALLOWED_EXTENSIONS = {"pdf", "docx", "doc", "rar"}
EXCLUDED_ROOT_DIRS = {"app", ".git", ".agents", "node_modules", "__pycache__", ".venv"}
EXCLUDED_FILES = {"Mo_App_On_Tap.bat", "desktop.ini", "Thumbs.db", ".DS_Store"}

GROUPS_META = [
    {
        "id": "chuyen_de_toan",
        "name": "21 Chuyên đề nâng cao Toán 5",
        "description": "Tuyển tập 21 chuyên đề bồi dưỡng học sinh giỏi Toán lớp 5 (số học, phân số, tỉ số, hình học, chuyển động).",
        "subject": "Toán",
    },
    {
        "id": "ti_so_phan_tram",
        "name": "Toán Tỉ số phần trăm",
        "description": "Tài liệu chuyên sâu các dạng toán về tỉ số phần trăm lớp 5.",
        "subject": "Toán",
    },
    {
        "id": "nguyen_dang_dao",
        "name": "Đề Nguyễn Đăng Đạo (2019–2025)",
        "description": "Bộ đề thi tuyển sinh lớp 6 trường THCS Nguyễn Đăng Đạo (THCS Trọng điểm TP Bắc Ninh) kèm hướng dẫn chấm các năm 2019–2025.",
        "subject": "Tổng hợp",
    },
    {
        "id": "le_quy_don_clc",
        "name": "Đề CLC Lê Quý Đôn (2023–2025)",
        "description": "Đề thi và hướng dẫn chấm tuyển sinh lớp 6 Chất lượng cao trường THCS Lê Quý Đôn các năm 2023–2024 và 2024–2025.",
        "subject": "Tổng hợp",
    },
    {
        "id": "de_thi_thu_toan",
        "name": "20 Đề thi thử Toán",
        "description": "Bộ 20 đề thi thử và khảo sát môn Toán ôn thi vào lớp 6 chất lượng cao.",
        "subject": "Toán",
    },
    {
        "id": "tap_lam_van",
        "name": "Tập Làm Văn Kỳ 1 Lớp 5",
        "description": "Sách tham khảo Tập làm văn Kỳ 1 lớp 5 (Minh Dương) gồm 71 trang scan sắc nét.",
        "subject": "Tập làm văn",
    },
]
GROUP_NAME_BY_ID = {g["id"]: g["name"] for g in GROUPS_META}

CTRL_STRIP_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


# ---------------------------------------------------------------------------
# Vietnamese Text Normalization & Slug Helpers
# ---------------------------------------------------------------------------

def fold_vi(text: str) -> str:
    """Fold Vietnamese text to lowercase ASCII-compatible search string."""
    s = unicodedata.normalize("NFC", text or "")
    s = s.replace("đ", "d").replace("Đ", "D")
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return s.lower()


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", fold_vi(text)).strip("-")


def clean_plain_text(text: str, max_len: int | None = None) -> str:
    s = unicodedata.normalize("NFC", text or "")
    s = CTRL_STRIP_RE.sub(" ", s)
    s = re.sub(r"\s+", " ", s).strip()
    if max_len is not None and len(s) > max_len:
        cut = s[:max_len].rsplit(" ", 1)[0]
        s = (cut if len(cut) > max_len * 0.6 else s[:max_len]).rstrip() + "…"
    return s


def compute_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


# ---------------------------------------------------------------------------
# HTML Shell (Soft Claymorphism Theme)
# ---------------------------------------------------------------------------

RENDERED_HTML_CSS = """
:root {
  --bg: #EFF6FF;
  --card: #FFFFFF;
  --text: #0F172A;
  --muted: #475569;
  --primary: #2563EB;
  --border: #DCE7FE;
  --soft: #F1F5FD;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--text);
  font-family: 'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 16px;
  line-height: 1.65;
  -webkit-font-smoothing: antialiased;
}
.doc-page {
  max-width: 920px;
  margin: 20px auto;
  padding: 32px 36px;
  background: var(--card);
  border: 2px solid var(--border);
  border-radius: 20px;
  box-shadow: 0 10px 25px -8px rgba(37, 99, 235, 0.12), 0 2px 6px rgba(15, 23, 42, 0.05);
}
.doc-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 14px;
  margin-bottom: 20px;
  border-bottom: 2px solid var(--border);
}
.doc-banner-title {
  font-family: 'Baloo 2', 'Be Vietnam Pro', sans-serif;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--primary);
  margin: 0;
}
.doc-banner-meta {
  font-size: 0.85rem;
  color: var(--muted);
  background: var(--soft);
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
}
.doc-content p {
  margin: 0.45em 0;
  word-wrap: break-word;
}
.doc-content p.align-center { text-align: center; }
.doc-content p.align-right { text-align: right; }
.doc-content p.align-justify { text-align: justify; }
.doc-content p.ascii-diagram {
  white-space: pre-wrap;
  font-family: 'Consolas', 'Courier New', monospace;
  font-size: 0.94em;
  line-height: 1.45;
  background: #F8FAFC;
  border-left: 3px solid #93C5FD;
  padding: 6px 12px;
  border-radius: 8px;
  overflow-x: auto;
}
.doc-content img {
  max-width: 100%;
  height: auto;
}
.doc-content img.inline-eq {
  vertical-align: middle;
  display: inline-block;
  margin: 0 2px;
}
.doc-content img.block-fig {
  display: block;
  margin: 10px auto;
  border-radius: 8px;
}
.doc-table-wrap {
  width: 100%;
  overflow-x: auto;
  margin: 14px 0;
}
.doc-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.96em;
  background: #FFFFFF;
}
.doc-table td, .doc-table th {
  border: 1px solid #CBD5E1;
  padding: 8px 10px;
  vertical-align: top;
}
.doc-table tr:nth-child(even) td {
  background: #F8FAFC;
}
.doc-textbox {
  background: #F8FAFF;
  border: 1.5px solid #BFDBFE;
  border-radius: 14px;
  padding: 12px 16px;
  margin: 12px 0;
}
.doc-svg-wrap {
  margin: 14px 0;
  text-align: center;
  overflow-x: auto;
}
.doc-svg-wrap svg {
  max-width: 100%;
  height: auto;
  background: #FFFFFF;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 6px;
}
.math-expr {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  font-family: 'Cambria Math', 'Times New Roman', serif;
  margin: 0 2px;
}
.math-frac {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  vertical-align: middle;
  margin: 0 3px;
  font-size: 0.92em;
  line-height: 1.1;
}
.math-frac .num {
  padding: 0 3px 2px;
  border-bottom: 1.5px solid currentColor;
}
.math-frac .den {
  padding: 2px 3px 0;
}
hr.page-break {
  border: 0;
  border-top: 2px dashed #CBD5E1;
  margin: 20px 0;
}
@media (max-width: 640px) {
  .doc-page {
    margin: 8px;
    padding: 18px 16px;
    border-radius: 14px;
  }
}
@media print {
  body { background: #FFFFFF; }
  .doc-page {
    margin: 0;
    padding: 0;
    border: none;
    box-shadow: none;
    max-width: none;
  }
}
""".strip()


def wrap_html_document(title: str, meta_label: str, body_html: str) -> str:
    return (
        "<!DOCTYPE html>\n"
        '<html lang="vi">\n'
        "<head>\n"
        '  <meta charset="utf-8" />\n'
        '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n'
        f"  <title>{html.escape(title)}</title>\n"
        f"  <style>\n{RENDERED_HTML_CSS}\n  </style>\n"
        "</head>\n"
        "<body>\n"
        '  <article class="doc-page">\n'
        '    <header class="doc-banner">\n'
        f'      <h1 class="doc-banner-title">{html.escape(title)}</h1>\n'
        f'      <span class="doc-banner-meta">{html.escape(meta_label)}</span>\n'
        "    </header>\n"
        '    <main class="doc-content">\n'
        f"{body_html}\n"
        "    </main>\n"
        "  </article>\n"
        "</body>\n"
        "</html>\n"
    )


# ---------------------------------------------------------------------------
# F1: Discovery, Classification & Pairing
# ---------------------------------------------------------------------------

def discover_corpus_files(root: Path) -> list[Path]:
    found: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(root):
        rel_dir = Path(dirpath).relative_to(root)
        # Prune excluded top-level or hidden dirs
        dirnames[:] = sorted(
            d for d in dirnames
            if d not in EXCLUDED_ROOT_DIRS and not d.startswith(".")
        )
        if rel_dir.parts and rel_dir.parts[0] in EXCLUDED_ROOT_DIRS:
            continue
        for fname in sorted(filenames):
            if fname in EXCLUDED_FILES or fname.startswith("~$"):
                continue
            p = Path(dirpath) / fname
            ext = p.suffix.lower().lstrip(".")
            if ext in ALLOWED_EXTENSIONS:
                found.append(p)
    return sorted(found, key=lambda p: p.relative_to(root).as_posix())


def classify_file(rel_path: str) -> dict:
    parts = rel_path.split("/")
    fname = parts[-1]
    stem = Path(fname).stem
    ext = Path(fname).suffix.lower().lstrip(".")
    f_stem = fold_vi(stem)
    top = parts[0]

    # 1. Tap Lam Van
    if len(parts) == 1 and ext == "pdf" and "tap lam van" in f_stem:
        return {
            "id": "tlv-ky-1-lop-5-minh-duong",
            "title": "Tập Làm Văn Kỳ 1 Lớp 5 (Minh Dương)",
            "groupId": "tap_lam_van",
            "subject": "Tập làm văn",
            "schoolYear": None,
            "role": "sach_tham_khao",
        }

    # 2. Toan Ti so phan tram
    if len(parts) == 1 and "ti so phan tram" in f_stem:
        return {
            "id": "toan-ti-so-phan-tram",
            "title": "Toán Tỉ số phần trăm",
            "groupId": "ti_so_phan_tram",
            "subject": "Toán",
            "schoolYear": None,
            "role": "chuyen_de",
        }

    # 3. 21 Chuyen de nang cao Toan 5
    if top == "21 CHUYÊN ĐỀ NÂNG CAO TOÁN 5":
        m = re.match(r"CHUYEN DE\s+(\d+)\s*[-–]\s*(.+)", stem, flags=re.IGNORECASE)
        if m:
            num = int(m.group(1))
            rest = m.group(2).strip()
            doc_id = f"cd-{num:02d}-{slugify(rest)}"
            title = f"Chuyên đề {num}: {rest}"
        else:
            doc_id = f"cd-{slugify(stem)}"
            title = stem
        return {
            "id": doc_id,
            "title": title,
            "groupId": "chuyen_de_toan",
            "subject": "Toán",
            "schoolYear": None,
            "role": "chuyen_de",
        }

    # 4. De thi thu Toan
    if top == "De thi":
        role = "dap_an" if "dap an" in f_stem else "de_thi"
        return {
            "id": f"dtt-{slugify(stem)}",
            "title": stem,
            "groupId": "de_thi_thu_toan",
            "subject": "Toán",
            "schoolYear": None,
            "role": role,
        }

    # 5. Le Quy Don CLC
    if ext == "rar" and "clc" in f_stem:
        return {
            "id": "archive-clc-2023-2024-rar",
            "title": "Lưu trữ Đề thi TS lớp 6 CLC năm học 2023–2024 (.rar)",
            "groupId": "le_quy_don_clc",
            "subject": "Tổng hợp",
            "schoolYear": "2023-2024",
            "role": "tai_lieu_luu_tru",
        }

    if top == "2024-2025":
        if "toan" in f_stem:
            subj = "Toán"
        elif "tieng viet" in f_stem:
            subj = "Tiếng Việt"
        elif "tieng anh" in f_stem:
            subj = "Tiếng Anh"
        else:
            subj = "Tổng hợp"
        role = "dap_an" if ("hdc" in f_stem or f_stem.startswith("hd ")) else "de_thi"
        return {
            "id": f"clc-24-25-{slugify(stem)}",
            "title": stem,
            "groupId": "le_quy_don_clc",
            "subject": subj,
            "schoolYear": "2024-2025",
            "role": role,
        }

    if top == "Đề thi TS lớp 6 CLC, năm học 2023-2024":
        if "toan" in f_stem:
            subj = "Toán"
        elif "tv" in f_stem or "tieng viet" in f_stem:
            subj = "Tiếng Việt"
        elif "ta" in f_stem or "tieng anh" in f_stem:
            subj = "Tiếng Anh"
        else:
            subj = "Tổng hợp"
        role = "de_va_dap_an" if "de+ hdc" in f_stem or "hdc" in f_stem else "de_thi"
        return {
            "id": f"clc-23-24-{slugify(stem)}",
            "title": stem,
            "groupId": "le_quy_don_clc",
            "subject": subj,
            "schoolYear": "2023-2024",
            "role": role,
        }

    # 6. Nguyen Dang Dao (2019-2025)
    if top == "ĐỀ ĐĂNG ĐẠO 2018-2024":
        sub = parts[1]
        if "2019 - 2020" in sub:
            year = "2019-2020"
            prefix = "ndd-19-20"
            if f_stem.startswith("t_") or "toan" in f_stem:
                subj = "Toán"
            elif f_stem.startswith("tv_") or "tieng_viet" in f_stem or "tieng viet" in f_stem:
                subj = "Tiếng Việt"
            elif f_stem.startswith("ta_") or "tieng_anh" in f_stem or "tieng anh" in f_stem:
                subj = "Tiếng Anh"
            else:
                subj = "Tổng hợp"
            role = "dap_an" if "dap_an" in f_stem or "dap an" in f_stem else "de_thi"
        elif "2020 - 2021" in sub:
            misplaced_names = {
                "Mã 101 (Toán)",
                "Mã 201 (Tiếng Việt)",
                "Mã 301 (Tiếng Anh)",
                "HD cham Tieng Viet 6 (2022-2023)",
                "HD cham Toan 6 (2022-2023)",
                "HDC Tieng Anh (2022-2023)",
            }
            if stem in misplaced_names:
                year = "2022-2023"
                prefix = "ndd-20-21-misplaced"
            else:
                year = "2020-2021"
                prefix = "ndd-20-21"

            if "toan" in f_stem or re.search(r"\b10[1-4]\b", f_stem):
                subj = "Toán"
            elif "tieng viet" in f_stem or re.search(r"\b20[1-4]\b", f_stem):
                subj = "Tiếng Việt"
            elif "tieng anh" in f_stem or re.search(r"\b30[1-4]\b", f_stem):
                subj = "Tiếng Anh"
            else:
                subj = "Tổng hợp"
            role = "dap_an" if ("dap an" in f_stem or "hd cham" in f_stem or "hdc" in f_stem) else "de_thi"
        elif "2021-2022" in sub:
            year = "2021-2022"
            prefix = "ndd-21-22"
            folder_subj = fold_vi(parts[2])
            if "toan" in folder_subj:
                subj = "Toán"
            elif "tieng viet" in folder_subj:
                subj = "Tiếng Việt"
            elif "tieng anh" in folder_subj:
                subj = "Tiếng Anh"
            else:
                subj = "Tổng hợp"
            role = "dap_an" if ("hd cham" in f_stem or "hdc" in f_stem) else "de_thi"
        elif "2022" in sub and "2023" in sub:
            year = "2022-2023"
            prefix = "ndd-22-23"
            if "toan" in f_stem:
                subj = "Toán"
            elif "tieng_viet" in f_stem or "tieng viet" in f_stem:
                subj = "Tiếng Việt"
            elif "tieng_anh" in f_stem or "tieng anh" in f_stem:
                subj = "Tiếng Anh"
            else:
                subj = "Tổng hợp"
            role = "dap_an" if ("hd_cham" in f_stem or "hdc" in f_stem) else "de_thi"
        elif "2023 - 2024" in sub:
            year = "2023-2024"
            prefix = "ndd-23-24"
            if "toan" in f_stem:
                subj = "Toán"
            elif "tieng_viet" in f_stem or "tieng viet" in f_stem:
                subj = "Tiếng Việt"
            elif "tieng_anh" in f_stem or "tieng anh" in f_stem:
                subj = "Tiếng Anh"
            else:
                subj = "Tổng hợp"
            role = "dap_an" if ("hd_cham" in f_stem or "hdc" in f_stem) else "de_thi"
        elif "2024 - 2025" in sub:
            year = "2024-2025"
            prefix = "ndd-24-25"
            # CRITICAL subject-code fix for Đăng Đạo 2024-2025:
            # 103 = Tiếng Việt, 201..204 = Toán, 301..304 = Tiếng Anh
            if f_stem == "103":
                subj = "Tiếng Việt"
                role = "de_thi"
            elif re.match(r"^20[1-4](\s*\(1\))?$", f_stem) or "toan" in f_stem:
                subj = "Toán"
                role = "dap_an" if "hd cham" in f_stem else "de_thi"
            elif re.match(r"^30[1-4](\s*\(1\))?$", f_stem) or "tieng anh" in f_stem:
                subj = "Tiếng Anh"
                role = "dap_an" if "hdc" in f_stem else "de_thi"
            else:
                subj = "Tổng hợp"
                role = "de_thi"
        else:
            raise ValueError(f"Unknown Nguyen Dang Dao subfolder: {sub}")

        # Pretty title for numeric NDD files
        if re.match(r"^(10\d|20\d|30\d)(\s*\(1\))?$", stem):
            title = f"Đề Nguyễn Đăng Đạo {year} - Mã {stem} ({subj})"
        elif stem.startswith("De "):
            title = f"Đề Nguyễn Đăng Đạo {year} - {stem} ({subj})"
        else:
            title = stem
        return {
            "id": f"{prefix}-{slugify(stem)}",
            "title": title,
            "groupId": "nguyen_dang_dao",
            "subject": subj,
            "schoolYear": year,
            "role": role,
        }

    raise ValueError(f"Unclassified file: {rel_path}")


# ---------------------------------------------------------------------------
# F2: Safe .docx Renderer (zipfile + lxml + Pillow, no Word COM)
# ---------------------------------------------------------------------------

DOCX_NS = {
    "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "wp": "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
    "pic": "http://schemas.openxmlformats.org/drawingml/2006/picture",
    "mc": "http://schemas.openxmlformats.org/markup-compatibility/2006",
    "wps": "http://schemas.microsoft.com/office/word/2010/wordprocessingShape",
    "v": "urn:schemas-microsoft-com:vml",
    "o": "urn:schemas-microsoft-com:office:office",
    "m": "http://schemas.openxmlformats.org/officeDocument/2006/math",
}


def _qn(prefix: str, tag: str) -> str:
    return f"{{{DOCX_NS[prefix]}}}{tag}"


def _local_tag(el: etree._Element) -> str:
    return etree.QName(el.tag).localname


def _parse_vml_style_pt(style_str: str) -> tuple[float | None, float | None]:
    w_pt = None
    h_pt = None
    if not style_str:
        return None, None
    mw = re.search(r"width\s*:\s*([0-9.]+)\s*(pt|in|px)", style_str, re.I)
    mh = re.search(r"height\s*:\s*([0-9.]+)\s*(pt|in|px)", style_str, re.I)
    if mw:
        val, unit = float(mw.group(1)), mw.group(2).lower()
        w_pt = val * 72.0 if unit == "in" else (val * 0.75 if unit == "px" else val)
    if mh:
        val, unit = float(mh.group(1)), mh.group(2).lower()
        h_pt = val * 72.0 if unit == "in" else (val * 0.75 if unit == "px" else val)
    return w_pt, h_pt


def _convert_image_bytes_to_png(data: bytes, ext: str, out_path: Path) -> None:
    ext = ext.lower().lstrip(".")
    if ext in ("wmf", "emf"):
        im = Image.open(io.BytesIO(data))
        im.load(dpi=300)
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA")
        im.save(out_path, "PNG")
    elif ext == "png":
        out_path.write_bytes(data)
    else:
        im = Image.open(io.BytesIO(data))
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA")
        im.save(out_path, "PNG")


class DocxRenderer:
    def __init__(self, docx_path: Path, out_dir: Path):
        self.docx_path = docx_path
        self.out_dir = out_dir
        self.media_dir = out_dir / "media"
        self.rels: dict[str, str] = {}
        self.media_map: dict[str, str] = {}  # zip_member -> local filename in media/
        self.plain_parts: list[str] = []

    def render(self) -> tuple[str, str]:
        self.media_dir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(self.docx_path, "r") as zf:
            # Parse relationships
            if "word/_rels/document.xml.rels" in zf.namelist():
                rels_root = etree.fromstring(zf.read("word/_rels/document.xml.rels"))
                for rel in rels_root:
                    rid = rel.get("Id")
                    target = rel.get("Target", "")
                    if rid and target:
                        if target.startswith("/"):
                            norm = target.lstrip("/")
                        elif target.startswith("word/"):
                            norm = target
                        else:
                            norm = f"word/{target}"
                        self.rels[rid] = norm

            # Extract & convert media referenced in word/media/
            used_names: set[str] = set()
            for name in sorted(zf.namelist()):
                if name.startswith("word/media/") and not name.endswith("/"):
                    raw = zf.read(name)
                    orig = Path(name).name
                    stem = re.sub(r"[^A-Za-z0-9_.-]+", "_", Path(orig).stem) or "img"
                    ext = Path(orig).suffix.lower().lstrip(".")
                    if ext in ("wmf", "emf"):
                        cand = f"{stem}_{ext}.png"
                    else:
                        cand = f"{stem}.png"
                    idx = 2
                    while cand in used_names:
                        cand = f"{stem}_{ext}_{idx}.png"
                        idx += 1
                    used_names.add(cand)
                    _convert_image_bytes_to_png(raw, ext, self.media_dir / cand)
                    self.media_map[name] = cand

            doc_root = etree.fromstring(zf.read("word/document.xml"))

        body = doc_root.find(_qn("w", "body"))
        if body is None:
            return "<p>(Không có nội dung)</p>", ""

        # Check A3 landscape booklet layout
        is_a3_booklet = False
        sect_pr = body.find(_qn("w", "sectPr"))
        if sect_pr is not None:
            pg_sz = sect_pr.find(_qn("w", "pgSz"))
            if pg_sz is not None:
                orient = pg_sz.get(_qn("w", "orient"), "")
                w_val = int(pg_sz.get(_qn("w", "w"), "0") or "0")
                if orient == "landscape" and w_val > 20000:
                    is_a3_booklet = True

        if is_a3_booklet:
            html_out = self._render_a3_booklet(body)
        else:
            html_out = self._render_block_children(body)

        plain_text = clean_plain_text(" ".join(self.plain_parts))
        return html_out, plain_text

    def _resolve_rid_img(self, rid: str | None) -> str | None:
        if not rid:
            return None
        target = self.rels.get(rid)
        if not target:
            return None
        local = self.media_map.get(target)
        if not local:
            return None
        return f"./media/{local}"

    def _choice_is_renderable(self, choice_el: etree._Element) -> bool:
        for tag in ("txbxContent", "tbl"):
            if choice_el.find(f".//{_qn('w', tag)}") is not None:
                return True
        if choice_el.find(f".//{_qn('a', 'blip')}") is not None:
            return True
        if choice_el.find(f".//{_qn('w', 'object')}") is not None:
            return True
        for t_el in choice_el.findall(f".//{_qn('w', 't')}"):
            if (t_el.text or "").strip():
                return True
        return False

    def _render_a3_booklet(self, body: etree._Element) -> str:
        """Spatially sort floating textboxes across the 4 A4 halves of 2 A3 sheets."""
        boxes: list[tuple[int, int, int, int, etree._Element]] = []
        extra_blocks: list[str] = []

        for child in body:
            ltag = _local_tag(child)
            if ltag == "sectPr":
                continue
            if ltag == "p":
                # Collect any AlternateContent/anchors in this paragraph
                anchors = []
                for ac in child.findall(f".//{_qn('mc', 'AlternateContent')}"):
                    choice = ac.find(_qn("mc", "Choice"))
                    if choice is not None and self._choice_is_renderable(choice):
                        anchor = choice.find(f".//{_qn('wp', 'anchor')}")
                        txbx = choice.find(f".//{_qn('w', 'txbxContent')}")
                        if anchor is not None and txbx is not None:
                            anchors.append((anchor, txbx))
                for idx, (anchor, txbx) in enumerate(anchors):
                    pos_h = anchor.find(_qn("wp", "positionH"))
                    pos_v = anchor.find(_qn("wp", "positionV"))
                    h_off = int(pos_h.findtext(_qn("wp", "posOffset"), "0")) if pos_h is not None else 0
                    v_off = int(pos_v.findtext(_qn("wp", "posOffset"), "0")) if pos_v is not None else 0
                    # Extract raw text to filter fold/margin boilerplate
                    raw_txt = "".join(t.text or "" for t in txbx.findall(f".//{_qn('w', 't')}")).strip()
                    folded = fold_vi(raw_txt)
                    if h_off < 1_000_000 or v_off >= 4_000_000:
                        continue
                    if not raw_txt and txbx.find(f".//{_qn('a', 'blip')}") is None and txbx.find(f".//{_qn('w', 'object')}") is None:
                        continue
                    if "khong viet vao" in folded or "thi sinh gap to giay" in folded:
                        continue
                    if re.fullmatch(r"[\s.\-_…—]+", raw_txt):
                        continue

                    # Bucket mapping per Explorer 1 § 2.3 (Page 1 header/questions first, then candidate box, Page 2, Page 3)
                    if 5_000_000 <= h_off < 7_000_000:
                        bucket = 0
                    elif h_off >= 11_000_000:
                        bucket = 1
                    elif 2_000_000 <= h_off < 5_000_000:
                        bucket = 2
                    elif 7_000_000 <= h_off < 11_000_000:
                        bucket = 3
                    else:
                        bucket = 4
                    boxes.append((bucket, v_off, h_off, len(boxes), txbx))
                if not anchors:
                    rendered = self._render_paragraph(child)
                    if rendered:
                        extra_blocks.append(rendered)
            elif ltag == "tbl":
                extra_blocks.append(self._render_table(child))

        boxes.sort(key=lambda item: (item[0], item[1], item[2], item[3]))
        out: list[str] = []
        for _, _, _, _, txbx in boxes:
            inner = self._render_block_children(txbx)
            if inner.strip():
                out.append(f'<div class="doc-textbox">{inner}</div>')
        out.extend(extra_blocks)
        return "\n".join(out)

    def _render_block_children(self, parent: etree._Element) -> str:
        parts: list[str] = []
        for child in parent:
            ltag = _local_tag(child)
            if ltag == "p":
                p_html = self._render_paragraph(child)
                if p_html:
                    parts.append(p_html)
            elif ltag == "tbl":
                parts.append(self._render_table(child))
            elif ltag == "sdt":
                sdt_content = child.find(_qn("w", "sdtContent"))
                if sdt_content is not None:
                    parts.append(self._render_block_children(sdt_content))
        return "\n".join(parts)

    def _render_paragraph(self, p_el: etree._Element) -> str:
        p_pr = p_el.find(_qn("w", "pPr"))
        align_cls = ""
        if p_pr is not None:
            jc = p_pr.find(_qn("w", "jc"))
            if jc is not None:
                val = jc.get(_qn("w", "val"), "")
                if val in ("center", "right", "both", "distribute"):
                    align_cls = "align-center" if val == "center" else ("align-right" if val == "right" else "align-justify")

        inline_chunks: list[str] = []
        block_chunks: list[str] = []

        def walk_para_node(node: etree._Element) -> None:
            ltag = _local_tag(node)
            if ltag == "r":
                r_html, r_blocks = self._render_run(node)
                if r_html:
                    inline_chunks.append(r_html)
                block_chunks.extend(r_blocks)
            elif ltag in ("oMath", "oMathPara"):
                inline_chunks.append(self._render_omath(node))
            elif ltag == "hyperlink":
                inner = []
                for sub in node:
                    if _local_tag(sub) == "r":
                        rh, rb = self._render_run(sub)
                        if rh:
                            inner.append(rh)
                        block_chunks.extend(rb)
                inline_chunks.append("".join(inner))
            elif ltag == "AlternateContent":
                choice = node.find(_qn("mc", "Choice"))
                fallback = node.find(_qn("mc", "Fallback"))
                target = choice if (choice is not None and self._choice_is_renderable(choice)) else fallback
                if target is not None:
                    for sub in target:
                        walk_para_node(sub)
            elif ltag in ("drawing", "pict", "object"):
                h_res, b_res = self._render_visual_container(node)
                if h_res:
                    inline_chunks.append(h_res)
                block_chunks.extend(b_res)
            elif ltag == "smartTag":
                for sub in node:
                    walk_para_node(sub)
            elif ltag == "ins":
                for sub in node:
                    walk_para_node(sub)

        for child in p_el:
            if _local_tag(child) == "pPr":
                continue
            walk_para_node(child)

        inline_str = "".join(inline_chunks)
        result_parts: list[str] = []
        if inline_str.strip():
            cls_attr = f' class="{align_cls}"' if align_cls else ""
            result_parts.append(f"<p{cls_attr}>{inline_str}</p>")
        result_parts.extend(block_chunks)
        return "\n".join(result_parts)

    def _render_run(self, r_el: etree._Element) -> tuple[str, list[str]]:
        r_pr = r_el.find(_qn("w", "rPr"))
        bold = italic = underline = False
        vert_align = None
        color_hex = None
        if r_pr is not None:
            b_el = r_pr.find(_qn("w", "b"))
            if b_el is not None and b_el.get(_qn("w", "val"), "1") not in ("0", "false"):
                bold = True
            i_el = r_pr.find(_qn("w", "i"))
            if i_el is not None and i_el.get(_qn("w", "val"), "1") not in ("0", "false"):
                italic = True
            u_el = r_pr.find(_qn("w", "u"))
            if u_el is not None and u_el.get(_qn("w", "val"), "single") != "none":
                underline = True
            va_el = r_pr.find(_qn("w", "vertAlign"))
            if va_el is not None:
                vert_align = va_el.get(_qn("w", "val"))
            c_el = r_pr.find(_qn("w", "color"))
            if c_el is not None:
                cval = c_el.get(_qn("w", "val"), "")
                if re.fullmatch(r"[0-9A-Fa-f]{6}", cval) and cval.upper() not in ("000000", "AUTO"):
                    color_hex = cval

        inline_buf: list[str] = []
        blocks: list[str] = []

        for child in r_el:
            ltag = _local_tag(child)
            if ltag == "rPr":
                continue
            elif ltag == "t":
                txt = child.text or ""
                if txt:
                    self.plain_parts.append(txt)
                    inline_buf.append(html.escape(txt))
            elif ltag == "tab":
                self.plain_parts.append(" ")
                inline_buf.append("&emsp;")
            elif ltag == "br":
                btype = child.get(_qn("w", "type"), "")
                if btype == "page":
                    blocks.append('<hr class="page-break" />')
                else:
                    inline_buf.append("<br />")
            elif ltag == "sym":
                char_code = child.get(_qn("w", "char"), "")
                if char_code:
                    try:
                        ch = chr(int(char_code, 16))
                        self.plain_parts.append(ch)
                        inline_buf.append(html.escape(ch))
                    except ValueError:
                        pass
            elif ltag in ("drawing", "pict", "object"):
                ih, bh = self._render_visual_container(child)
                if ih:
                    inline_buf.append(ih)
                blocks.extend(bh)
            elif ltag == "AlternateContent":
                choice = child.find(_qn("mc", "Choice"))
                fallback = child.find(_qn("mc", "Fallback"))
                target = choice if (choice is not None and self._choice_is_renderable(choice)) else fallback
                if target is not None:
                    for sub in target:
                        if _local_tag(sub) in ("drawing", "pict", "object"):
                            ih, bh = self._render_visual_container(sub)
                            if ih:
                                inline_buf.append(ih)
                            blocks.extend(bh)

        res = "".join(inline_buf)
        if res:
            if vert_align == "superscript":
                res = f"<sup>{res}</sup>"
            elif vert_align == "subscript":
                res = f"<sub>{res}</sub>"
            if bold:
                res = f"<strong>{res}</strong>"
            if italic:
                res = f"<em>{res}</em>"
            if underline:
                res = f"<u>{res}</u>"
            if color_hex:
                res = f'<span style="color:#{color_hex}">{res}</span>'
        return res, blocks

    def _render_visual_container(self, el: etree._Element) -> tuple[str, list[str]]:
        inline_parts: list[str] = []
        blocks: list[str] = []

        # 1. Check for w:txbxContent inside drawing
        txbx = el.find(f".//{_qn('w', 'txbxContent')}")
        if txbx is not None:
            raw_txt = "".join(t.text or "" for t in txbx.findall(f".//{_qn('w', 't')}")).strip()
            folded = fold_vi(raw_txt)
            if "khong viet vao" not in folded and not re.fullmatch(r"[\s.\-_…—]+", raw_txt):
                inner = self._render_block_children(txbx)
                if inner.strip():
                    blocks.append(f'<div class="doc-textbox">{inner}</div>')
            return "", blocks

        # 2. Check for DrawingML a:blip
        blip = el.find(f".//{_qn('a', 'blip')}")
        if blip is not None:
            rid = blip.get(_qn("r", "embed")) or blip.get(_qn("r", "link"))
            src = self._resolve_rid_img(rid)
            if src:
                ext_el = el.find(f".//{_qn('wp', 'extent')}")
                style_str = ""
                cls = "block-fig"
                if ext_el is not None:
                    cx = int(ext_el.get("cx", "0") or "0")
                    cy = int(ext_el.get("cy", "0") or "0")
                    w_pt = cx / 12700.0
                    h_pt = cy / 12700.0
                    if 0 < w_pt <= 240 and 0 < h_pt <= 100:
                        cls = "inline-eq"
                        style_str = f' style="width:{w_pt:.1f}pt;height:{h_pt:.1f}pt;"'
                inline_parts.append(f'<img src="{src}" alt="" class="{cls}"{style_str} />')
            return "".join(inline_parts), blocks

        # 3. Check for VML v:imagedata (in w:pict or w:object)
        imgdata = el.find(f".//{_qn('v', 'imagedata')}")
        if imgdata is not None:
            rid = imgdata.get(_qn("r", "id")) or imgdata.get(_qn("r", "href"))
            src = self._resolve_rid_img(rid)
            if src:
                shape = el.find(f".//{_qn('v', 'shape')}")
                w_pt, h_pt = _parse_vml_style_pt(shape.get("style", "") if shape is not None else "")
                if w_pt and h_pt and w_pt <= 260 and h_pt <= 110:
                    inline_parts.append(
                        f'<img src="{src}" alt="" class="inline-eq" style="width:{w_pt:.1f}pt;height:{h_pt:.1f}pt;" />'
                    )
                else:
                    inline_parts.append(f'<img src="{src}" alt="" class="block-fig" />')
            return "".join(inline_parts), blocks

        return "", blocks

    def _render_omath(self, el: etree._Element) -> str:
        ltag = _local_tag(el)
        if ltag == "oMathPara":
            inner = "".join(self._render_omath(c) for c in el)
            return f'<span class="math-expr">{inner}</span>'
        if ltag == "oMath":
            inner = "".join(self._render_omath(c) for c in el)
            return f'<span class="math-expr">{inner}</span>'
        if ltag == "f":
            num_el = el.find(_qn("m", "num"))
            den_el = el.find(_qn("m", "den"))
            num_h = self._render_omath(num_el) if num_el is not None else ""
            den_h = self._render_omath(den_el) if den_el is not None else ""
            self.plain_parts.append("/")
            return f'<span class="math-frac"><span class="num">{num_h}</span><span class="den">{den_h}</span></span>'
        if ltag == "sSub":
            e_el = el.find(_qn("m", "e"))
            sub_el = el.find(_qn("m", "sub"))
            eh = self._render_omath(e_el) if e_el is not None else ""
            sh = self._render_omath(sub_el) if sub_el is not None else ""
            return f"<span>{eh}<sub>{sh}</sub></span>"
        if ltag == "sSup":
            e_el = el.find(_qn("m", "e"))
            sup_el = el.find(_qn("m", "sup"))
            eh = self._render_omath(e_el) if e_el is not None else ""
            sh = self._render_omath(sup_el) if sup_el is not None else ""
            return f"<span>{eh}<sup>{sh}</sup></span>"
        if ltag in ("num", "den", "e", "sub", "sup", "r"):
            return "".join(self._render_omath(c) for c in el)
        if ltag == "t":
            txt = el.text or ""
            if txt:
                self.plain_parts.append(txt)
            return html.escape(txt)
        if ltag in ("ctrlPr", "fPr", "rPr", "sSubPr", "sty"):
            return ""
        return "".join(self._render_omath(c) for c in el)

    def _render_table(self, tbl_el: etree._Element) -> str:
        trs = tbl_el.findall(_qn("w", "tr"))
        if not trs:
            return ""

        # First pass: collect logical grid with colspan & vMerge tracking
        grid_rows: list[list[dict]] = []
        active_vmerge: dict[int, dict] = {}

        for tr in trs:
            row_cells: list[dict] = []
            col_idx = 0
            for tc in tr.findall(_qn("w", "tc")):
                tc_pr = tc.find(_qn("w", "tcPr"))
                colspan = 1
                vmerge_mode = None  # None | 'restart' | 'continue'
                if tc_pr is not None:
                    gs = tc_pr.find(_qn("w", "gridSpan"))
                    if gs is not None:
                        colspan = max(1, int(gs.get(_qn("w", "val"), "1") or "1"))
                    vm = tc_pr.find(_qn("w", "vMerge"))
                    if vm is not None:
                        vmerge_mode = vm.get(_qn("w", "val"), "continue")

                if vmerge_mode == "continue" and col_idx in active_vmerge:
                    active_vmerge[col_idx]["rowspan"] += 1
                    col_idx += colspan
                    continue

                cell_html = self._render_block_children(tc) or "&nbsp;"
                cell_obj = {
                    "html": cell_html,
                    "colspan": colspan,
                    "rowspan": 1,
                }
                row_cells.append(cell_obj)
                if vmerge_mode == "restart":
                    for c in range(col_idx, col_idx + colspan):
                        active_vmerge[c] = cell_obj
                else:
                    for c in range(col_idx, col_idx + colspan):
                        active_vmerge.pop(c, None)
                col_idx += colspan
            grid_rows.append(row_cells)

        tr_htmls: list[str] = []
        for row_cells in grid_rows:
            if not row_cells:
                continue
            tds: list[str] = []
            for cell in row_cells:
                attrs = ""
                if cell["colspan"] > 1:
                    attrs += f' colspan="{cell["colspan"]}"'
                if cell["rowspan"] > 1:
                    attrs += f' rowspan="{cell["rowspan"]}"'
                tds.append(f"<td{attrs}>{cell['html']}</td>")
            tr_htmls.append(f"<tr>{''.join(tds)}</tr>")

        return f'<div class="doc-table-wrap"><table class="doc-table">{"".join(tr_htmls)}</table></div>'


# ---------------------------------------------------------------------------
# F3: Pure-Python OLE2 & Word 97–2003 (.doc) Renderer (no Word COM)
# ---------------------------------------------------------------------------

OLE2_MAGIC = b"\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1"
FREESECT = 0xFFFFFFFF
ENDOFCHAIN = 0xFFFFFFFE
FATSECT = 0xFFFFFFFD
DIFSECT = 0xFFFFFFFC


class OLE2Reader:
    def __init__(self, data: bytes):
        if len(data) < 512 or data[:8] != OLE2_MAGIC:
            raise ValueError("Not a valid OLE2 compound file")
        self.data = data
        sector_shift = struct.unpack_from("<H", data, 0x1E)[0]
        mini_shift = struct.unpack_from("<H", data, 0x20)[0]
        self.sector_size = 1 << sector_shift
        self.mini_sector_size = 1 << mini_shift
        self.num_fat = struct.unpack_from("<I", data, 0x2C)[0]
        self.first_dir = struct.unpack_from("<I", data, 0x30)[0]
        self.mini_cutoff = struct.unpack_from("<I", data, 0x38)[0]
        self.first_minifat = struct.unpack_from("<I", data, 0x3C)[0]
        self.num_minifat = struct.unpack_from("<I", data, 0x40)[0]
        self.first_difat = struct.unpack_from("<I", data, 0x44)[0]
        self.num_difat = struct.unpack_from("<I", data, 0x48)[0]

        difat_entries = list(struct.unpack_from("<109I", data, 0x4C))
        difat_entries = [s for s in difat_entries if s < DIFSECT]
        next_difat = self.first_difat
        seen_difat: set[int] = set()
        while next_difat < DIFSECT and next_difat not in seen_difat:
            seen_difat.add(next_difat)
            sec = self._read_sector(next_difat)
            ints_per_sec = self.sector_size // 4
            vals = struct.unpack_from(f"<{ints_per_sec}I", sec, 0)
            for s in vals[:-1]:
                if s < DIFSECT:
                    difat_entries.append(s)
            next_difat = vals[-1]

        self.fat: list[int] = []
        ints_per_sec = self.sector_size // 4
        for fsec in difat_entries[: self.num_fat]:
            sec = self._read_sector(fsec)
            self.fat.extend(struct.unpack_from(f"<{ints_per_sec}I", sec, 0))

        dir_bytes = self._read_chain(self.first_dir)
        self.entries: dict[str, tuple[int, int, int]] = {}  # name -> (obj_type, start_sec, size)
        root_start = ENDOFCHAIN
        root_size = 0
        for off in range(0, len(dir_bytes), 128):
            rec = dir_bytes[off : off + 128]
            if len(rec) < 128:
                break
            cb_name = struct.unpack_from("<H", rec, 64)[0]
            obj_type = rec[66]
            if obj_type == 0 or cb_name < 2:
                continue
            name = rec[: cb_name - 2].decode("utf-16-le", errors="replace")
            start_sec = struct.unpack_from("<I", rec, 116)[0]
            size = struct.unpack_from("<Q", rec, 120)[0]
            if self.sector_size == 512:
                size &= 0xFFFFFFFF
            if obj_type == 5:
                root_start = start_sec
                root_size = size
            else:
                self.entries[name] = (obj_type, start_sec, size)

        self.ministream = self._read_chain(root_start, root_size) if root_start < DIFSECT and root_size > 0 else b""
        self.minifat: list[int] = []
        if self.first_minifat < DIFSECT and self.num_minifat > 0:
            mf_bytes = self._read_chain(self.first_minifat)
            count = len(mf_bytes) // 4
            self.minifat = list(struct.unpack_from(f"<{count}I", mf_bytes, 0))

    def _read_sector(self, sec_idx: int) -> bytes:
        off = (sec_idx + 1) * self.sector_size
        return self.data[off : off + self.sector_size]

    def _read_chain(self, start_sec: int, max_len: int | None = None) -> bytes:
        chunks: list[bytes] = []
        cur = start_sec
        seen: set[int] = set()
        total = 0
        while cur < DIFSECT and cur not in seen:
            seen.add(cur)
            chunk = self._read_sector(cur)
            chunks.append(chunk)
            total += len(chunk)
            if max_len is not None and total >= max_len:
                break
            cur = self.fat[cur] if cur < len(self.fat) else ENDOFCHAIN
        out = b"".join(chunks)
        return out[:max_len] if max_len is not None else out

    def _read_mini_chain(self, start_sec: int, size: int) -> bytes:
        chunks: list[bytes] = []
        cur = start_sec
        seen: set[int] = set()
        total = 0
        while cur < DIFSECT and cur not in seen:
            seen.add(cur)
            off = cur * self.mini_sector_size
            chunk = self.ministream[off : off + self.mini_sector_size]
            chunks.append(chunk)
            total += len(chunk)
            if total >= size:
                break
            cur = self.minifat[cur] if cur < len(self.minifat) else ENDOFCHAIN
        return b"".join(chunks)[:size]

    def has_stream(self, name: str) -> bool:
        return name in self.entries

    def read_stream(self, name: str) -> bytes:
        obj_type, start_sec, size = self.entries[name]
        if size == 0:
            return b""
        if size < self.mini_cutoff:
            return self._read_mini_chain(start_sec, size)
        return self._read_chain(start_sec, size)


def _iter_sprms(grpprl: bytes, start_pos: int = 0):
    pos = start_pos
    n = len(grpprl)
    while pos + 2 <= n:
        sprm = struct.unpack_from("<H", grpprl, pos)[0]
        pos += 2
        spra = (sprm >> 13) & 7
        if spra in (0, 1):
            op_len = 1
        elif spra in (2, 4, 5):
            op_len = 2
        elif spra == 3:
            op_len = 4
        elif spra == 7:
            op_len = 3
        else:  # spra == 6: variable
            if sprm == 0xD608:  # sprmTDefTable
                if pos + 2 > n:
                    break
                cb = struct.unpack_from("<H", grpprl, pos)[0]
                op_len = cb + 1
            elif sprm == 0xC615:  # sprmPChgTabs
                if pos >= n:
                    break
                cb = grpprl[pos]
                if cb == 255 and pos + 2 < n:
                    del_cnt = grpprl[pos + 1]
                    add_pos = pos + 2 + del_cnt * 2
                    add_cnt = grpprl[add_pos] if add_pos < n else 0
                    op_len = 2 + del_cnt * 2 + 1 + add_cnt * 3
                else:
                    op_len = 1 + cb
            else:
                if pos >= n:
                    break
                op_len = 1 + grpprl[pos]
        if pos + op_len > n:
            break
        yield sprm, grpprl[pos : pos + op_len]
        pos += op_len


def _parse_escher_records(buf: bytes, start: int = 0, end: int | None = None) -> list[tuple[int, int, int, bytes, int, int]]:
    if end is None:
        end = len(buf)
    recs = []
    pos = start
    while pos + 8 <= end:
        ver_inst, fbt, rec_len = struct.unpack_from("<HHI", buf, pos)
        ver = ver_inst & 0xF
        inst = ver_inst >> 4
        pay_start = pos + 8
        pay_end = min(end, pay_start + rec_len)
        recs.append((ver, inst, fbt, buf[pay_start:pay_end], pos, pay_end))
        pos = pay_end
    return recs


def _decode_escher_blip_to_png(fbt: int, inst: int, payload: bytes, out_path: Path) -> tuple[int, int] | None:
    """Decode OfficeArtBlip (0xF01A..0xF01F) into a PNG file and return (w_pt, h_pt) if known."""
    # uid count: 16 bytes normally, 32 bytes if (inst ^ blip_sig) & 1 == 1; specifically for each fbt:
    # EMF (0xF01A): base sig 0x3D4; WMF (0xF01B): 0x216; PICT (0xF01C): 0x542; JPG (0xF01D): 0x46A; PNG (0xF01E): 0x6E0; DIB (0xF01F): 0x7A8
    base_sigs = {0xF01A: 0x3D4, 0xF01B: 0x216, 0xF01C: 0x542, 0xF01D: 0x46A, 0xF01E: 0x6E0, 0xF01F: 0x7A8}
    base = base_sigs.get(fbt, 0)
    has_second_uid = (inst ^ base) == 1
    uid_len = 32 if has_second_uid else 16

    if fbt in (0xF01D, 0xF01E, 0xF01F):  # JPEG / PNG / DIB
        raw = payload[uid_len + 1 :]
        if not raw:
            return None
        if fbt == 0xF01E:
            out_path.write_bytes(raw)
            im = Image.open(io.BytesIO(raw))
            w_px, h_px = im.size
            return round(w_px * 0.75), round(h_px * 0.75)
        elif fbt == 0xF01D:
            im = Image.open(io.BytesIO(raw))
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGB")
            im.save(out_path, "PNG")
            w_px, h_px = im.size
            return round(w_px * 0.75), round(h_px * 0.75)
        else:  # DIB
            # Prepend 14-byte BITMAPFILEHEADER
            hdr_sz = struct.unpack_from("<I", raw, 0)[0]
            bf_off = 14 + hdr_sz
            bmp = struct.pack("<2sIHHI", b"BM", 14 + len(raw), 0, 0, bf_off) + raw
            im = Image.open(io.BytesIO(bmp))
            im.save(out_path, "PNG")
            w_px, h_px = im.size
            return round(w_px * 0.75), round(h_px * 0.75)

    if fbt in (0xF01A, 0xF01B):  # EMF / WMF
        if len(payload) < uid_len + 34:
            return None
        cb, left, top, right, bottom, w_emu, h_emu, cb_save, comp, _filt = struct.unpack_from(
            "<IiiiiiiIBB", payload, uid_len
        )
        comp_data = payload[uid_len + 34 :]
        raw = zlib.decompress(comp_data) if comp == 0 else comp_data
        if fbt == 0xF01B:  # WMF needs dynamic Aldus Placeable WMF Header
            if (
                right <= left
                or bottom <= top
                or any(v < -32768 or v > 32767 for v in (left, top, right, bottom))
            ):
                left, top = 0, 0
                right = max(20, w_emu // 635)
                bottom = max(20, h_emu // 635)
                inch = 1440
            else:
                dx, dy = right - left, bottom - top
                inch = max(1, round(dx * 914400 / w_emu)) if w_emu > 0 else 1440
                while (dx * 72 // inch) < 1 or (dy * 72 // inch) < 1:
                    inch = max(1, inch // 2)
            aldus_no_chk = struct.pack("<IHhhhhHI", 0x9AC6CDD7, 0, left, top, right, bottom, inch, 0)
            words = struct.unpack("<10H", aldus_no_chk)
            chk = 0
            for w in words:
                chk ^= w
            raw = aldus_no_chk + struct.pack("<H", chk) + raw

        im = Image.open(io.BytesIO(raw))
        im.load(dpi=300)
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA")
        if max(im.size) > 1800:
            im.thumbnail((1800, 1800), Image.Resampling.LANCZOS)
        im.save(out_path, "PNG")
        w_pt = round(w_emu / 12700.0, 1) if w_emu > 0 else round(im.size[0] * 0.75, 1)
        h_pt = round(h_emu / 12700.0, 1) if h_emu > 0 else round(im.size[1] * 0.75, 1)
        return w_pt, h_pt

    return None


import zlib


def _find_blip_in_escher(buf: bytes) -> tuple[int, int, bytes] | None:
    for ver, inst, fbt, payload, _, _ in _parse_escher_records(buf):
        if 0xF01A <= fbt <= 0xF01F:
            return fbt, inst, payload
        if fbt == 0xF007 and len(payload) >= 36:  # OfficeArtFBSE
            cb_name = payload[33]
            sub_start = 36 + cb_name
            if sub_start < len(payload):
                res = _find_blip_in_escher(payload[sub_start:])
                if res is not None:
                    return res
        elif ver == 0xF:
            res = _find_blip_in_escher(payload)
            if res is not None:
                return res
    return None


@dataclass
class DocShape:
    spid: int
    shape_type: int = 0
    is_group: bool = False
    is_patriarch: bool = False
    txid: int | None = None
    pib: int | None = None
    rotation_deg: float = 0.0
    arrow_start: int = 0
    arrow_end: int = 0
    child_rect: tuple[int, int, int, int] | None = None  # (l, t, r, b)
    spgr_rect: tuple[int, int, int, int] | None = None
    vertices: list[tuple[int, int]] = field(default_factory=list)
    segments: list[int] = field(default_factory=list)
    children: list["DocShape"] = field(default_factory=list)


def _parse_opt_props(payload: bytes, inst: int) -> dict[int, tuple[bool, int, bytes]]:
    props: dict[int, tuple[bool, int, bytes]] = {}
    base_len = inst * 6
    if len(payload) < base_len:
        return props
    complex_pos = base_len
    for i in range(inst):
        pid_flags, op = struct.unpack_from("<HI", payload, i * 6)
        pid = pid_flags & 0x3FFF
        is_complex = bool(pid_flags & 0x8000)
        if is_complex:
            cdata = payload[complex_pos : complex_pos + op]
            complex_pos += op
            props[pid] = (True, op, cdata)
        else:
            props[pid] = (False, op, b"")
    return props


def _parse_sp_container(payload: bytes) -> DocShape:
    shape = DocShape(spid=0)
    for ver, inst, fbt, rec_pay, _, _ in _parse_escher_records(payload):
        if fbt == 0xF009 and len(rec_pay) >= 16:  # FSPGR
            shape.spgr_rect = struct.unpack_from("<4i", rec_pay, 0)
        elif fbt == 0xF00A and len(rec_pay) >= 8:  # FSP
            spid, flags = struct.unpack_from("<II", rec_pay, 0)
            shape.spid = spid
            shape.shape_type = inst
            shape.is_patriarch = bool(flags & 0x0004)  # 0x0002 is fChild, 0x0004 is fPatriarch
        elif fbt in (0xF00B, 0xF122):  # OPT / SecondaryOPT
            props = _parse_opt_props(rec_pay, inst)
            if 128 in props:
                shape.txid = props[128][1]
            if 260 in props:
                shape.pib = props[260][1]
            if 4 in props:
                raw_rot = struct.unpack("<i", struct.pack("<I", props[4][1]))[0]
                shape.rotation_deg = raw_rot / 65536.0
            if 464 in props:
                shape.arrow_start = props[464][1]
            if 465 in props:
                shape.arrow_end = props[465][1]
            if 325 in props and props[325][0]:  # pVertices IMsoArray
                vd = props[325][2]
                if len(vd) >= 6:
                    n_elems, _n_alloc, cb_elem = struct.unpack_from("<HHH", vd, 0)
                    pts = []
                    for k in range(n_elems):
                        off = 6 + k * cb_elem
                        if off + cb_elem <= len(vd):
                            if cb_elem == 4:
                                pts.append(struct.unpack_from("<hh", vd, off))
                            elif cb_elem == 8:
                                pts.append(struct.unpack_from("<ii", vd, off))
                    shape.vertices = pts
            if 326 in props and props[326][0]:  # pSegmentInfo
                sd = props[326][2]
                if len(sd) >= 6:
                    n_elems, _n_alloc, cb_elem = struct.unpack_from("<HHH", sd, 0)
                    segs = []
                    for k in range(n_elems):
                        off = 6 + k * cb_elem
                        if off + 2 <= len(sd):
                            segs.append(struct.unpack_from("<H", sd, off)[0])
                    shape.segments = segs
        elif fbt == 0xF00F and len(rec_pay) >= 16:  # ChildAnchor
            shape.child_rect = struct.unpack_from("<4i", rec_pay, 0)
        elif fbt == 0xF00D and len(rec_pay) >= 4:  # ClientTextbox
            if shape.txid is None:
                shape.txid = struct.unpack_from("<I", rec_pay, 0)[0]
    return shape


def _collect_dg_shapes(dg_payload: bytes) -> dict[int, DocShape]:
    shapes_by_spid: dict[int, DocShape] = {}

    def walk_group(spgr_payload: bytes, is_root: bool) -> DocShape | None:
        children: list[DocShape] = []
        for ver, inst, fbt, rec_pay, _, _ in _parse_escher_records(spgr_payload):
            if fbt == 0xF004:  # SpContainer
                sp = _parse_sp_container(rec_pay)
                if not sp.is_patriarch and sp.spid:
                    shapes_by_spid[sp.spid] = sp
                    children.append(sp)
            elif fbt == 0xF003:  # SpgrContainer
                sub = walk_group(rec_pay, is_root=False)
                if sub is not None:
                    children.append(sub)
        if is_root or not children:
            return None
        grp_head = children[0]
        grp = DocShape(
            spid=grp_head.spid,
            shape_type=grp_head.shape_type,
            is_group=True,
            spgr_rect=grp_head.spgr_rect,
            child_rect=grp_head.child_rect,
            children=children[1:],
        )
        shapes_by_spid[grp.spid] = grp
        return grp

    for ver, inst, fbt, rec_pay, _, _ in _parse_escher_records(dg_payload):
        if fbt == 0xF003:
            walk_group(rec_pay, is_root=True)
        elif fbt == 0xF004:
            sp = _parse_sp_container(rec_pay)
            if not sp.is_patriarch and sp.spid:
                shapes_by_spid[sp.spid] = sp
    return shapes_by_spid


class DocRenderer:
    def __init__(self, doc_path: Path, out_dir: Path):
        self.doc_path = doc_path
        self.out_dir = out_dir
        self.media_dir = out_dir / "media"
        self.plain_parts: list[str] = []

        self.ole = OLE2Reader(doc_path.read_bytes())
        self.word_doc = self.ole.read_stream("WordDocument")
        flags1 = struct.unpack_from("<H", self.word_doc, 0x0A)[0]
        tbl_name = "1Table" if ((flags1 >> 9) & 1) else "0Table"
        self.table_stm = self.ole.read_stream(tbl_name)
        self.data_stm = self.ole.read_stream("Data") if self.ole.has_stream("Data") else b""

        self.pic_cache: dict[tuple[str, int], tuple[str, tuple[float, float] | None]] = {}
        self.img_counter = 0

        self._parse_fib_and_pieces()
        self._parse_chpx_fkps()
        self._parse_papx_fkps()
        self._parse_dgg_and_shapes()

    def _parse_fib_and_pieces(self) -> None:
        csw = struct.unpack_from("<H", self.word_doc, 0x20)[0]
        off = 0x22 + csw * 2
        cslw = struct.unpack_from("<H", self.word_doc, off)[0]
        off += 2
        lw = struct.unpack_from(f"<{cslw}I", self.word_doc, off)
        off += cslw * 4
        self.ccpText = lw[3]
        self.ccpFtn = lw[4]
        self.ccpHdd = lw[5]
        self.ccpMcr = lw[6]
        self.ccpAtn = lw[7]
        self.ccpEdn = lw[8]
        self.ccpTxbx = lw[9]
        self.txbx_base = self.ccpText + self.ccpFtn + self.ccpHdd + self.ccpMcr + self.ccpAtn + self.ccpEdn

        cb_rg_fc_lcb = struct.unpack_from("<H", self.word_doc, off)[0]
        off += 2
        pairs = [struct.unpack_from("<II", self.word_doc, off + i * 8) for i in range(cb_rg_fc_lcb)]

        self.pair_chpx = pairs[12]
        self.pair_papx = pairs[13]
        self.pair_clx = pairs[33]
        self.pair_spa_mom = pairs[40]
        self.pair_dgg = pairs[50]
        self.pair_txbx_txt = pairs[56]

        # Walk Clx -> Pcdt -> PlcPcd
        fc_clx, lcb_clx = self.pair_clx
        clx = self.table_stm[fc_clx : fc_clx + lcb_clx]
        cpos = 0
        while cpos < len(clx) and clx[cpos] == 1:
            cb_grp = struct.unpack_from("<H", clx, cpos + 1)[0]
            cpos += 3 + cb_grp
        if cpos >= len(clx) or clx[cpos] != 2:
            raise ValueError(f"Missing Pcdt clxt=2 in {self.doc_path.name}")
        lcb_pcd = struct.unpack_from("<I", clx, cpos + 1)[0]
        pcd_buf = clx[cpos + 5 : cpos + 5 + lcb_pcd]
        n_pieces = (lcb_pcd - 4) // 12
        cps = struct.unpack_from(f"<{n_pieces + 1}I", pcd_buf, 0)

        self.pieces: list[tuple[int, int, bool, int]] = []
        self.piece_cp_starts: list[int] = []
        text_chunks: list[str] = []
        pcd_base = (n_pieces + 1) * 4
        for i in range(n_pieces):
            cp0, cp1 = cps[i], cps[i + 1]
            fc_raw = struct.unpack_from("<I", pcd_buf, pcd_base + i * 8 + 2)[0]
            is_comp = bool(fc_raw & 0x40000000)
            byte_off = (fc_raw & 0x3FFFFFFF) // 2 if is_comp else (fc_raw & 0x3FFFFFFF)
            char_cnt = cp1 - cp0
            if is_comp:
                txt = self.word_doc[byte_off : byte_off + char_cnt].decode("cp1252", errors="replace")
            else:
                txt = self.word_doc[byte_off : byte_off + char_cnt * 2].decode("utf-16-le", errors="replace")
            self.pieces.append((cp0, cp1, is_comp, byte_off))
            self.piece_cp_starts.append(cp0)
            text_chunks.append(txt)

        self.full_text = "".join(text_chunks)

    def _cp_to_fc(self, cp: int) -> int:
        idx = bisect.bisect_right(self.piece_cp_starts, cp) - 1
        idx = max(0, min(idx, len(self.pieces) - 1))
        cp0, _cp1, is_comp, byte_off = self.pieces[idx]
        delta = cp - cp0
        return byte_off + (delta if is_comp else delta * 2)

    def _parse_chpx_fkps(self) -> None:
        fc_bte, lcb_bte = self.pair_chpx
        bte = self.table_stm[fc_bte : fc_bte + lcb_bte]
        n = (lcb_bte - 4) // 8
        pns = struct.unpack_from(f"<{n}I", bte, (n + 1) * 4)

        self.chpx_runs: list[tuple[int, int, dict]] = []
        for pn_val in pns:
            pn = pn_val & 0x3FFFFF
            page = self.word_doc[pn * 512 : (pn + 1) * 512]
            if len(page) < 512:
                continue
            crun = page[511]
            rgfc = struct.unpack_from(f"<{crun + 1}I", page, 0)
            rgb = page[4 * (crun + 1) : 4 * (crun + 1) + crun]
            for i in range(crun):
                props: dict = {}
                if rgb[i] != 0:
                    chpx_off = rgb[i] * 2
                    cb = page[chpx_off]
                    grpprl = page[chpx_off + 1 : chpx_off + 1 + cb]
                    for sprm, op in _iter_sprms(grpprl):
                        if sprm == 0x6A03:
                            props["pic_loc"] = struct.unpack_from("<I", op, 0)[0]
                        elif sprm == 0x0835:
                            props["bold"] = bool(op[0] & 1)
                        elif sprm == 0x0836:
                            props["italic"] = bool(op[0] & 1)
                        elif sprm == 0x2A3E:
                            props["underline"] = op[0] != 0
                        elif sprm == 0x2A48:
                            props["iss"] = op[0]
                        elif sprm == 0x6870:
                            r, g, b, a = op[0], op[1], op[2], op[3]
                            if a != 0xFF and (r, g, b) != (0, 0, 0):
                                props["color"] = f"{r:02x}{g:02x}{b:02x}"
                self.chpx_runs.append((rgfc[i], rgfc[i + 1], props))
        self.chpx_runs.sort(key=lambda x: x[0])
        self.chpx_starts = [r[0] for r in self.chpx_runs]

    def _get_chpx_at_cp(self, cp: int) -> dict:
        fc = self._cp_to_fc(cp)
        idx = bisect.bisect_right(self.chpx_starts, fc) - 1
        if 0 <= idx < len(self.chpx_runs):
            fc0, fc1, props = self.chpx_runs[idx]
            if fc0 <= fc < fc1:
                return props
        return {}

    def _parse_papx_fkps(self) -> None:
        fc_bte, lcb_bte = self.pair_papx
        bte = self.table_stm[fc_bte : fc_bte + lcb_bte]
        n = (lcb_bte - 4) // 8
        pns = struct.unpack_from(f"<{n}I", bte, (n + 1) * 4)

        self.papx_runs: list[tuple[int, int, dict]] = []
        for pn_val in pns:
            pn = pn_val & 0x3FFFFF
            page = self.word_doc[pn * 512 : (pn + 1) * 512]
            if len(page) < 512:
                continue
            crun = page[511]
            rgfc = struct.unpack_from(f"<{crun + 1}I", page, 0)
            bx_base = 4 * (crun + 1)
            for i in range(crun):
                bx_off = bx_base + i * 13
                b_offset = page[bx_off]
                props: dict = {}
                if b_offset != 0:
                    papx_off = b_offset * 2
                    cw = page[papx_off]
                    if cw == 0:
                        cb = 2 * page[papx_off + 1]
                        grpprl = page[papx_off + 2 : papx_off + 2 + cb]
                    else:
                        cb = 2 * cw - 1
                        grpprl = page[papx_off + 1 : papx_off + 1 + cb]
                    for sprm, op in _iter_sprms(grpprl, start_pos=2):
                        if sprm == 0x2416:
                            props["in_table"] = bool(op[0])
                        elif sprm == 0x2417:
                            props["ttp"] = bool(op[0])
                        elif sprm in (0x2403, 0x2461):
                            props["jc"] = op[0]
                        elif sprm == 0xD608:
                            if len(op) >= 3:
                                itc_mac = op[2]
                                tc_off = 3 + (itc_mac + 1) * 2
                                tcs = []
                                for c in range(itc_mac):
                                    if tc_off + c * 20 + 2 <= len(op):
                                        grf = struct.unpack_from("<H", op, tc_off + c * 20)[0]
                                        tcs.append({
                                            "first_merged": bool(grf & 1),
                                            "merged": bool((grf >> 1) & 1),
                                            "v_merge": bool((grf >> 5) & 1),
                                            "v_restart": bool((grf >> 6) & 1),
                                        })
                                props["t_def"] = tcs
                self.papx_runs.append((rgfc[i], rgfc[i + 1], props))
        self.papx_runs.sort(key=lambda x: x[0])
        self.papx_starts = [r[0] for r in self.papx_runs]

    def _get_papx_at_cp(self, cp: int) -> dict:
        fc = self._cp_to_fc(cp)
        idx = bisect.bisect_right(self.papx_starts, fc) - 1
        if 0 <= idx < len(self.papx_runs):
            fc0, fc1, props = self.papx_runs[idx]
            if fc0 <= fc < fc1:
                return props
        return {}

    def _parse_dgg_and_shapes(self) -> None:
        # 1. PlcSpaMom
        self.cp_to_spa: dict[int, tuple[int, int, int, int, int]] = {}
        fc_spa, lcb_spa = self.pair_spa_mom
        if lcb_spa >= 34:
            buf = self.table_stm[fc_spa : fc_spa + lcb_spa]
            n = (lcb_spa - 4) // 30
            cps = struct.unpack_from(f"<{n + 1}I", buf, 0)
            spa_base = (n + 1) * 4
            for i in range(n):
                spid, xl, yt, xr, yb, _flags, _ctxbx = struct.unpack_from("<IiiiiHI", buf, spa_base + i * 26)
                self.cp_to_spa[cps[i]] = (spid, xl, yt, xr, yb)

        # 2. PlcftxbxTxt
        self.lid_to_txbx: dict[int, tuple[int, int]] = {}
        fc_tb, lcb_tb = self.pair_txbx_txt
        if lcb_tb >= 30 and self.ccpTxbx > 0:
            buf = self.table_stm[fc_tb : fc_tb + lcb_tb]
            n = (lcb_tb - 4) // 26
            cps = struct.unpack_from(f"<{n + 1}I", buf, 0)
            ftx_base = (n + 1) * 4
            for i in range(n):
                lid = struct.unpack_from("<I", buf, ftx_base + i * 22 + 14)[0]
                if lid and cps[i + 1] > cps[i]:
                    self.lid_to_txbx[lid] = (self.txbx_base + cps[i], self.txbx_base + cps[i + 1])

        # 3. DggInfo (OfficeArtDggContainer + 1-byte dgglbl + OfficeArtDgContainer)
        self.fbse_list: list[tuple[int, bytes | None]] = []
        self.shapes_by_spid: dict[int, DocShape] = {}
        fc_dgg, lcb_dgg = self.pair_dgg
        if lcb_dgg > 8:
            dgg_buf = self.table_stm[fc_dgg : fc_dgg + lcb_dgg]
            pos = 0
            # First record is OfficeArtDggContainer (0xF000)
            if len(dgg_buf) >= 8:
                _vi, fbt, rlen = struct.unpack_from("<HHI", dgg_buf, 0)
                if fbt == 0xF000:
                    dgg_pay = dgg_buf[8 : 8 + rlen]
                    for _sv, _si, sfbt, spay, _, _ in _parse_escher_records(dgg_pay):
                        if sfbt == 0xF001:  # BStoreContainer
                            for _bv, _bi, bfbt, bpay, _, _ in _parse_escher_records(spay):
                                if bfbt == 0xF007 and len(bpay) >= 36:
                                    fo_delay = struct.unpack_from("<I", bpay, 28)[0]
                                    cb_name = bpay[33]
                                    emb = bpay[36 + cb_name :] if 36 + cb_name < len(bpay) else None
                                    self.fbse_list.append((fo_delay, emb))
                    pos = 8 + rlen
            # Skip 1-byte dgglbl (0x00 = main doc)
            while pos + 9 <= len(dgg_buf):
                dgglbl = dgg_buf[pos]
                pos += 1
                if pos + 8 > len(dgg_buf):
                    break
                _vi, fbt, rlen = struct.unpack_from("<HHI", dgg_buf, pos)
                dg_pay = dgg_buf[pos + 8 : pos + 8 + rlen]
                pos += 8 + rlen
                if dgglbl == 0 and fbt == 0xF002:
                    self.shapes_by_spid.update(_collect_dg_shapes(dg_pay))

    def _save_inline_pic(self, pic_loc: int) -> tuple[str, tuple[float, float] | None] | None:
        key = ("Data", pic_loc)
        if key in self.pic_cache:
            return self.pic_cache[key]
        if pic_loc + 68 > len(self.data_stm):
            return None
        lcb, cb_header = struct.unpack_from("<IH", self.data_stm, pic_loc)
        if lcb <= cb_header or pic_loc + lcb > len(self.data_stm):
            return None
        # Read PICF dxaGoal, dyaGoal, mx, my for bitmap fallback sizing
        dxa_goal, dya_goal, mx, my = struct.unpack_from("<HHhh", self.data_stm, pic_loc + 28)
        payload = self.data_stm[pic_loc + cb_header : pic_loc + lcb]
        blip = _find_blip_in_escher(payload)
        if blip is None:
            return None
        fbt, inst, bpay = blip
        self.img_counter += 1
        fname = f"img-{self.img_counter:04d}.png"
        dims = _decode_escher_blip_to_png(fbt, inst, bpay, self.media_dir / fname)
        if dims is None:
            return None
        if fbt in (0xF01D, 0xF01E, 0xF01F) and dxa_goal > 0 and dya_goal > 0 and mx > 0 and my > 0:
            dims = (round(dxa_goal * mx / 1000.0 / 20.0, 1), round(dya_goal * my / 1000.0 / 20.0, 1))
        res = (f"./media/{fname}", dims)
        self.pic_cache[key] = res
        return res

    def _save_fbse_pic(self, pib: int) -> tuple[str, tuple[float, float] | None] | None:
        idx = pib - 1
        if idx < 0 or idx >= len(self.fbse_list):
            return None
        fo_delay, emb = self.fbse_list[idx]
        key = ("FBSE", idx)
        if key in self.pic_cache:
            return self.pic_cache[key]
        blip = None
        if fo_delay != 0xFFFFFFFF and fo_delay + 8 < len(self.word_doc):
            recs = _parse_escher_records(self.word_doc, fo_delay, len(self.word_doc))
            if recs:
                _v, inst, fbt, pay, _, _ = recs[0]
                if 0xF01A <= fbt <= 0xF01F:
                    blip = (fbt, inst, pay)
        if blip is None and emb:
            blip = _find_blip_in_escher(emb)
        if blip is None:
            return None
        self.img_counter += 1
        fname = f"img-{self.img_counter:04d}.png"
        dims = _decode_escher_blip_to_png(blip[0], blip[1], blip[2], self.media_dir / fname)
        if dims is None:
            return None
        res = (f"./media/{fname}", dims)
        self.pic_cache[key] = res
        return res

    def _compute_visible_mask(self, cp_start: int, cp_end: int) -> list[bool]:
        """Single stack pass marking \\x13..instr..\\x14 and field markers invisible (0 nested fields)."""
        n = cp_end - cp_start
        visible = [True] * n
        stack: list[bool] = []  # True = currently in instruction part (hide!)
        for i in range(n):
            ch = self.full_text[cp_start + i]
            if ch == "\x13":
                visible[i] = False
                stack.append(True)
            elif ch == "\x14":
                visible[i] = False
                if stack:
                    stack[-1] = False
            elif ch == "\x15":
                visible[i] = False
                if stack:
                    stack.pop()
            else:
                if stack and stack[-1]:
                    visible[i] = False
        return visible

    def _render_shape_svg(self, shapes_with_offsets: list[tuple[DocShape, tuple[int, int, int, int], int]]) -> str:
        """Render grouped or clustered vector shapes (CHUYEN DE 8 tank, CHUYEN DE 16 motion) into inline SVG."""
        items: list[dict] = []

        def collect_leaf(sp: DocShape, rect: tuple[int, int, int, int], y_shift: int, sx: float = 1.0, sy: float = 1.0, ox: float = 0.0, oy: float = 0.0):
            if sp.is_group and sp.spgr_rect and sp.children:
                gl, gt, gr, gb = sp.spgr_rect
                gw = max(1, gr - gl)
                gh = max(1, gb - gt)
                rl, rt, rr, rb = rect
                rw = max(1, rr - rl)
                rh = max(1, rb - rt)
                nsx = sx * (rw / gw)
                nsy = sy * (rh / gh)
                nox = ox + (rl * sx - gl * nsx)
                noy = oy + ((rt + y_shift) * sy - gt * nsy)
                for ch in sp.children:
                    if ch.child_rect:
                        collect_leaf(ch, ch.child_rect, 0, nsx, nsy, nox, noy)
                return

            l, t, r, b = rect
            x0 = ox + l * sx
            y0 = oy + (t + y_shift) * sy
            x1 = ox + r * sx
            y1 = oy + (b + y_shift) * sy
            items.append({
                "sp": sp,
                "x0": x0, "y0": y0, "x1": x1, "y1": y1,
            })

        for sp, rect, y_shift in shapes_with_offsets:
            collect_leaf(sp, rect, y_shift)

        if not items:
            return ""

        min_x = min(min(it["x0"], it["x1"]) for it in items) - 180
        min_y = min(min(it["y0"], it["y1"]) for it in items) - 180
        max_x = max(max(it["x0"], it["x1"]) for it in items) + 180
        max_y = max(max(it["y0"], it["y1"]) for it in items) + 180
        vw = max(200, max_x - min_x)
        vh = max(100, max_y - min_y)

        # Scale twips cleanly to px (width ~680px max)
        svg_w = min(720, max(320, round(vw / 15)))
        svg_h = max(110, round(svg_w * vh / vw))
        font_sz = max(140, round(vw / 42))

        svg_elems: list[str] = [
            f'<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">'
            f'<path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB"/></marker></defs>'
        ]

        for it in items:
            sp: DocShape = it["sp"]
            x0, y0, x1, y1 = it["x0"], it["y0"], it["x1"], it["y1"]
            rx0, rx1 = min(x0, x1), max(x0, x1)
            ry0, ry1 = min(y0, y1), max(y0, y1)
            w, h = rx1 - rx0, ry1 - ry0

            # Text inside TextBox or Rect
            tb_text = ""
            if sp.spid in self.lid_to_txbx:
                cs, ce = self.lid_to_txbx[sp.spid]
                vis = self._compute_visible_mask(cs, ce)
                raw = "".join(
                    self.full_text[cs + k] for k in range(ce - cs) if vis[k]
                )
                tb_text = clean_plain_text(raw)
                self.plain_parts.append(tb_text)

            if sp.shape_type == 20:  # Line
                m_start = ' marker-start="url(#arr)"' if sp.arrow_start else ""
                m_end = ' marker-end="url(#arr)"' if sp.arrow_end else ""
                svg_elems.append(
                    f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" '
                    f'stroke="#0F172A" stroke-width="{max(12, vw/400):.1f}"{m_start}{m_end}/>'
                )
            elif sp.shape_type == 0 and sp.vertices:  # Freeform
                pts = " ".join(
                    f"{rx0 + (vx / 21600.0) * w:.1f},{ry0 + (vy / 21600.0) * h:.1f}"
                    for vx, vy in sp.vertices
                )
                m_end = ' marker-end="url(#arr)"' if sp.arrow_end else ""
                svg_elems.append(
                    f'<polyline points="{pts}" fill="none" stroke="#2563EB" '
                    f'stroke-width="{max(12, vw/380):.1f}"{m_end}/>'
                )
            elif sp.shape_type in (1, 2, 202):  # Rectangle / RoundRect / TextBox
                if sp.shape_type != 202 or tb_text:
                    fill = "#EFF6FF" if sp.shape_type != 202 else "#FFFFFF"
                    stroke = "#2563EB" if sp.shape_type != 202 else "none"
                    svg_elems.append(
                        f'<rect x="{rx0:.1f}" y="{ry0:.1f}" width="{max(10, w):.1f}" height="{max(10, h):.1f}" '
                        f'rx="30" fill="{fill}" stroke="{stroke}" stroke-width="{max(10, vw/450):.1f}"/>'
                    )
                if tb_text:
                    cx = (rx0 + rx1) / 2.0
                    cy = (ry0 + ry1) / 2.0 + font_sz * 0.35
                    svg_elems.append(
                        f'<text x="{cx:.1f}" y="{cy:.1f}" text-anchor="middle" '
                        f'font-family="Be Vietnam Pro, sans-serif" font-size="{font_sz}" fill="#0F172A">'
                        f'{html.escape(tb_text)}</text>'
                    )

        return (
            f'<div class="doc-svg-wrap">'
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{min_x:.1f} {min_y:.1f} {vw:.1f} {vh:.1f}" '
            f'width="{svg_w}" height="{svg_h}">{"".join(svg_elems)}</svg>'
            f'</div>'
        )

    def _render_range(self, cp_start: int, cp_end: int, rendered_spids: set[int]) -> str:
        if cp_end <= cp_start:
            return ""
        vis = self._compute_visible_mask(cp_start, cp_end)

        # Split range into paragraphs terminated by \r, \x07, \x0c
        paras: list[dict] = []
        p_start = cp_start
        for cp in range(cp_start, cp_end):
            ch = self.full_text[cp]
            if ch in ("\r", "\x07", "\x0c"):
                papx = self._get_papx_at_cp(cp)
                paras.append({
                    "cp0": p_start,
                    "cp1": cp,
                    "term": ch,
                    "papx": papx,
                })
                p_start = cp + 1
        if p_start < cp_end:
            paras.append({
                "cp0": p_start,
                "cp1": cp_end,
                "term": "\r",
                "papx": self._get_papx_at_cp(cp_end - 1),
            })

        # Detect consecutive \x08-only paragraphs forming a multi-shape diagram cluster (e.g. CHUYEN DE 16)
        para_is_x08_cluster_candidate: list[bool] = []
        for p in paras:
            chars = [
                self.full_text[k]
                for k in range(p["cp0"], p["cp1"])
                if vis[k - cp_start] and self.full_text[k] not in (" ", "\t", "\x0b", "\x1f")
            ]
            has_x08 = any(c == "\x08" for c in chars)
            only_x08 = has_x08 and all(c == "\x08" for c in chars)
            para_is_x08_cluster_candidate.append(only_x08)

        # Group consecutive only_x08 paragraphs if total shapes >= 3
        cluster_spans: dict[int, int] = {}  # start_idx -> end_idx (exclusive)
        i = 0
        while i < len(paras):
            if para_is_x08_cluster_candidate[i]:
                j = i
                shape_cnt = 0
                while j < len(paras) and para_is_x08_cluster_candidate[j]:
                    for cp in range(paras[j]["cp0"], paras[j]["cp1"]):
                        if vis[cp - cp_start] and self.full_text[cp] == "\x08":
                            shape_cnt += 1
                    j += 1
                if shape_cnt >= 3:
                    cluster_spans[i] = j
                i = j
            else:
                i += 1

        # Render paragraphs & tables
        out_blocks: list[str] = []
        in_table = False
        table_rows: list[tuple[list[str], list[dict]]] = []
        current_row_cells: list[str] = []
        current_cell_paras: list[str] = []

        def flush_table():
            nonlocal in_table, table_rows, current_row_cells, current_cell_paras
            if not table_rows and not current_row_cells and not current_cell_paras:
                in_table = False
                return
            if current_cell_paras:
                current_row_cells.append("".join(current_cell_paras))
                current_cell_paras = []
            if current_row_cells:
                table_rows.append((current_row_cells, []))
                current_row_cells = []

            # Compute vertical merge (rowspan) & horizontal merge (colspan) from t_def
            tr_htmls: list[str] = []
            active_vmerge: dict[int, dict] = {}
            grid_rows: list[list[dict]] = []

            for r_cells, t_def in table_rows:
                row_objs: list[dict] = []
                c_idx = 0
                raw_i = 0
                while raw_i < len(r_cells):
                    tc = t_def[c_idx] if c_idx < len(t_def) else {}
                    if tc.get("v_merge") and not tc.get("v_restart") and c_idx in active_vmerge:
                        active_vmerge[c_idx]["rowspan"] += 1
                        c_idx += 1
                        raw_i += 1
                        continue

                    # Count horizontal merge span
                    colspan = 1
                    if tc.get("first_merged"):
                        k = c_idx + 1
                        while k < len(t_def) and t_def[k].get("merged") and not t_def[k].get("first_merged"):
                            colspan += 1
                            k += 1

                    cell_html = r_cells[raw_i] or "&nbsp;"
                    cell_obj = {"html": cell_html, "colspan": colspan, "rowspan": 1}
                    row_objs.append(cell_obj)
                    if tc.get("v_restart"):
                        for col in range(c_idx, c_idx + colspan):
                            active_vmerge[col] = cell_obj
                    else:
                        for col in range(c_idx, c_idx + colspan):
                            active_vmerge.pop(col, None)
                    c_idx += colspan
                    raw_i += colspan
                grid_rows.append(row_objs)

            for row_objs in grid_rows:
                if not row_objs:
                    continue
                tds = []
                for cell in row_objs:
                    attrs = ""
                    if cell["colspan"] > 1:
                        attrs += f' colspan="{cell["colspan"]}"'
                    if cell["rowspan"] > 1:
                        attrs += f' rowspan="{cell["rowspan"]}"'
                    tds.append(f"<td{attrs}>{cell['html']}</td>")
                tr_htmls.append(f"<tr>{''.join(tds)}</tr>")

            out_blocks.append(f'<div class="doc-table-wrap"><table class="doc-table">{"".join(tr_htmls)}</table></div>')
            table_rows = []
            current_row_cells = []
            current_cell_paras = []
            in_table = False

        idx = 0
        while idx < len(paras):
            if idx in cluster_spans:
                if in_table:
                    flush_table()
                end_idx = cluster_spans[idx]
                cluster_shapes: list[tuple[DocShape, tuple[int, int, int, int], int]] = []
                for p_i in range(idx, end_idx):
                    y_shift = (p_i - idx) * 320
                    for cp in range(paras[p_i]["cp0"], paras[p_i]["cp1"]):
                        if vis[cp - cp_start] and self.full_text[cp] == "\x08":
                            spa = self.cp_to_spa.get(cp)
                            if spa:
                                spid, xl, yt, xr, yb = spa
                                sp = self.shapes_by_spid.get(spid)
                                if sp and spid not in rendered_spids:
                                    rendered_spids.add(spid)
                                    cluster_shapes.append((sp, (xl, yt, xr, yb), y_shift))
                svg = self._render_shape_svg(cluster_shapes)
                if svg:
                    out_blocks.append(svg)
                idx = end_idx
                continue

            p = paras[idx]
            papx = p["papx"]
            in_tbl_para = p["term"] == "\x07" or papx.get("in_table", False)
            if in_table and not in_tbl_para:
                flush_table()

            # Build paragraph content with run merging
            p_inline: list[str] = []
            p_blocks: list[str] = []
            p_raw_chars: list[str] = []
            run_style: tuple | None = None
            run_buf: list[str] = []

            def flush_run():
                nonlocal run_style, run_buf
                if not run_buf:
                    return
                esc = html.escape("".join(run_buf))
                bold, italic, underline, iss, color = run_style or (False, False, False, None, None)
                if iss == 1:
                    esc = f"<sup>{esc}</sup>"
                elif iss == 2:
                    esc = f"<sub>{esc}</sub>"
                if bold:
                    esc = f"<strong>{esc}</strong>"
                if italic:
                    esc = f"<em>{esc}</em>"
                if underline:
                    esc = f"<u>{esc}</u>"
                if color:
                    esc = f'<span style="color:#{color}">{esc}</span>'
                p_inline.append(esc)
                run_buf = []
                run_style = None

            for cp in range(p["cp0"], p["cp1"]):
                if not vis[cp - cp_start]:
                    continue
                ch = self.full_text[cp]
                if ch == "\x1f":
                    continue
                elif ch == "\x0b":
                    flush_run()
                    p_inline.append("<br />")
                elif ch == "\t":
                    flush_run()
                    p_raw_chars.append("\t")
                    p_inline.append("&emsp;")
                elif ch == "\x01":
                    flush_run()
                    chpx = self._get_chpx_at_cp(cp)
                    pic_loc = chpx.get("pic_loc")
                    if pic_loc is not None:
                        saved = self._save_inline_pic(pic_loc)
                        if saved is not None:
                            src, dims = saved
                            if dims and dims[0] <= 260 and dims[1] <= 110:
                                p_inline.append(
                                    f'<img src="{src}" alt="" class="inline-eq" style="width:{dims[0]}pt;height:{dims[1]}pt;" />'
                                )
                            else:
                                p_inline.append(f'<img src="{src}" alt="" class="block-fig" />')
                elif ch == "\x08":
                    flush_run()
                    spa = self.cp_to_spa.get(cp)
                    if spa:
                        spid, xl, yt, xr, yb = spa
                        if spid not in rendered_spids:
                            sp = self.shapes_by_spid.get(spid)
                            if sp is not None:
                                if sp.is_group:
                                    rendered_spids.add(spid)
                                    svg = self._render_shape_svg([(sp, (xl, yt, xr, yb), 0)])
                                    if svg:
                                        p_blocks.append(svg)
                                elif sp.shape_type == 75 and sp.pib:  # PicFrame
                                    if xr > 0:  # Skip left-margin paper border (xaRight <= 0)
                                        rendered_spids.add(spid)
                                        saved = self._save_fbse_pic(sp.pib)
                                        if saved:
                                            src, _ = saved
                                            p_blocks.append(f'<img src="{src}" alt="" class="block-fig" />')
                                elif spid in self.lid_to_txbx:
                                    rendered_spids.add(spid)
                                    cs, ce = self.lid_to_txbx[spid]
                                    inner = self._render_range(cs, ce, rendered_spids)
                                    if inner.strip():
                                        p_blocks.append(f'<div class="doc-textbox">{inner}</div>')
                                # Standalone Line (st=20) or rotated LeftBrace (st=88): skip noise
                else:
                    p_raw_chars.append(ch)
                    self.plain_parts.append(ch)
                    chpx = self._get_chpx_at_cp(cp)
                    st = (
                        bool(chpx.get("bold")),
                        bool(chpx.get("italic")),
                        bool(chpx.get("underline")),
                        chpx.get("iss"),
                        chpx.get("color"),
                    )
                    if st != run_style and run_buf:
                        flush_run()
                    run_style = st
                    run_buf.append(ch)
            flush_run()

            self.plain_parts.append(" ")
            raw_line = "".join(p_raw_chars)
            is_ascii_diag = "|---" in raw_line or (
                idx + 1 < len(paras)
                and "|---" in self.full_text[paras[idx + 1]["cp0"] : paras[idx + 1]["cp1"]]
            ) or (
                idx > 0
                and "|---" in self.full_text[paras[idx - 1]["cp0"] : paras[idx - 1]["cp1"]]
            )

            jc = papx.get("jc", 0)
            align_cls = "align-center" if jc == 1 else ("align-right" if jc == 2 else ("align-justify" if jc == 3 else ""))
            cls_list = [c for c in (align_cls, "ascii-diagram" if is_ascii_diag else "") if c]
            cls_attr = f' class="{" ".join(cls_list)}"' if cls_list else ""

            if is_ascii_diag:
                # Preserve exact whitespace for ASCII segment diagrams
                p_html = f"<p{cls_attr}>{''.join(p_inline)}</p>" if "".join(p_inline).strip() else ""
            else:
                p_html = f"<p{cls_attr}>{''.join(p_inline)}</p>" if "".join(p_inline).strip() else ""

            if in_tbl_para:
                in_table = True
                if p["term"] == "\x07" and papx.get("ttp"):
                    table_rows.append((current_row_cells, papx.get("t_def", [])))
                    current_row_cells = []
                    current_cell_paras = []
                elif p["term"] == "\x07":
                    if p_html:
                        current_cell_paras.append(p_html)
                    current_cell_paras.extend(p_blocks)
                    current_row_cells.append("".join(current_cell_paras))
                    current_cell_paras = []
                else:
                    if p_html:
                        current_cell_paras.append(p_html)
                    current_cell_paras.extend(p_blocks)
            else:
                if p_html:
                    out_blocks.append(p_html)
                out_blocks.extend(p_blocks)
                if p["term"] == "\x0c":
                    out_blocks.append('<hr class="page-break" />')

            idx += 1

        if in_table:
            flush_table()

        return "\n".join(out_blocks)

    def render(self) -> tuple[str, str]:
        self.media_dir.mkdir(parents=True, exist_ok=True)
        rendered_spids: set[int] = set()
        body_html = self._render_range(0, self.ccpText, rendered_spids)
        plain_text = clean_plain_text(" ".join(self.plain_parts))
        return body_html, plain_text


# ---------------------------------------------------------------------------
# Main Corpus Pipeline (F1–F5)
# ---------------------------------------------------------------------------

def process_corpus(force_pdf_render: bool = False) -> dict:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    RENDERED_DIR.mkdir(parents=True, exist_ok=True)

    files = discover_corpus_files(WORKSPACE_ROOT)
    items: list[dict] = []
    search_entries: list[dict] = []
    seen_ids: set[str] = set()
    ext_counts = {"pdf": 0, "docx": 0, "doc": 0, "rar": 0}

    # Pass 1: Inventory, hashes, classification
    raw_records: list[dict] = []
    for fpath in files:
        rel_path = fpath.relative_to(WORKSPACE_ROOT).as_posix()
        ext = fpath.suffix.lower().lstrip(".")
        ext_counts[ext] += 1
        meta = classify_file(rel_path)
        doc_id = meta["id"]
        if doc_id in seen_ids:
            raise ValueError(f"Duplicate slug generated: {doc_id} for {rel_path}")
        seen_ids.add(doc_id)

        size_bytes = fpath.stat().st_size
        sha = compute_sha256(fpath)
        file_url = "/files/" + "/".join(urllib.parse.quote(seg, safe="") for seg in rel_path.split("/"))

        raw_records.append({
            "path": fpath,
            "rel_path": rel_path,
            "fileName": fpath.name,
            "ext": ext,
            "sizeBytes": size_bytes,
            "sha256": sha,
            "fileUrl": file_url,
            **meta,
        })

    # Assert exact F1 totals
    assert len(raw_records) == 124, f"Expected 124 files, got {len(raw_records)}"
    assert ext_counts == {"pdf": 65, "docx": 17, "doc": 41, "rar": 1}, f"Unexpected ext counts: {ext_counts}"

    # Detect exact SHA-256 duplicates (non-empty)
    by_sha: dict[str, list[dict]] = {}
    for rec in raw_records:
        if rec["sizeBytes"] > 0:
            by_sha.setdefault(rec["sha256"], []).append(rec)

    dup_map: dict[str, str] = {}
    for sha, grp in by_sha.items():
        if len(grp) > 1:
            # Prefer canonical file NOT in "ĐĂNG ĐẠO 2020 - 2021" and without " (1)"
            grp_sorted = sorted(
                grp,
                key=lambda r: (
                    1 if "ĐĂNG ĐẠO 2020 - 2021" in r["rel_path"] else 0,
                    1 if "(1)" in r["fileName"] else 0,
                    r["rel_path"],
                ),
            )
            primary = grp_sorted[0]
            for dup in grp_sorted[1:]:
                dup_map[dup["id"]] = primary["id"]

    # Collect CLC 2023-2024 IDs for .rar archive mirror
    clc_23_24_ids = sorted(
        r["id"] for r in raw_records
        if r["groupId"] == "le_quy_don_clc" and r["schoolYear"] == "2023-2024" and r["ext"] != "rar"
    )

    # Pass 2: Render & Extract Text (F2, F3, F4)
    print(f"Processing {len(raw_records)} files...")
    for idx, rec in enumerate(raw_records, 1):
        doc_id = rec["id"]
        ext = rec["ext"]
        fpath: Path = rec["path"]
        warnings: list[str] = []
        if doc_id in dup_map:
            warnings.append("exact_duplicate")

        rendered_html_url: str | None = None
        page_images: list[str] = []
        page_count: int | None = None
        is_scanned = False
        has_text_layer = False
        fallback_target_id: str | None = None
        contained_file_ids: list[str] | None = None
        full_text = ""

        if ext == "rar":
            render_mode = "archive_mirror"
            contained_file_ids = clc_23_24_ids
            warnings.append("archive_mirror")
            full_text = (
                f"Tệp nén lưu trữ {rec['fileName']} chứa bản sao của 6 tài liệu tuyển sinh lớp 6 CLC Lê Quý Đôn 2023-2024: "
                "DE+ HDC TA 23-24.docx, DE+ HDC TOÁN 23-24.docx, DE+ HDC TV 23-24.doc, "
                "ĐỀ TA 23-24 (A3).docx, ĐỀ TOÁN 23-24 (A3).docx, ĐỀ TV 23-24 (A3).docx."
            )

        elif ext == "docx" and rec["sizeBytes"] == 0:
            render_mode = "empty_fallback"
            fallback_target_id = "clc-23-24-de-hdc-toan-23-24"
            warnings.append("empty_file_0_bytes")
            full_text = (
                f"Tệp {rec['fileName']} có dung lượng 0 byte (trống). "
                "Vui lòng xem tài liệu đầy đủ gồm đề và hướng dẫn chấm tại DE+ HDC TOÁN 23-24.docx."
            )

        elif ext == "docx":
            render_mode = "html"
            out_dir = RENDERED_DIR / doc_id
            if out_dir.exists():
                shutil.rmtree(out_dir)
            renderer = DocxRenderer(fpath, out_dir)
            body_html, full_text = renderer.render()
            meta_lbl = f"{GROUP_NAME_BY_ID[rec['groupId']]} • {rec['subject']}" + (f" • {rec['schoolYear']}" if rec["schoolYear"] else "")
            (out_dir / "index.html").write_text(
                wrap_html_document(rec["title"], meta_lbl, body_html),
                encoding="utf-8",
            )
            rendered_html_url = f"/rendered/{doc_id}/index.html"

        elif ext == "doc":
            render_mode = "html"
            out_dir = RENDERED_DIR / doc_id
            if out_dir.exists():
                shutil.rmtree(out_dir)
            renderer = DocRenderer(fpath, out_dir)
            body_html, full_text = renderer.render()
            meta_lbl = f"{GROUP_NAME_BY_ID[rec['groupId']]} • {rec['subject']}" + (f" • {rec['schoolYear']}" if rec["schoolYear"] else "")
            (out_dir / "index.html").write_text(
                wrap_html_document(rec["title"], meta_lbl, body_html),
                encoding="utf-8",
            )
            rendered_html_url = f"/rendered/{doc_id}/index.html"

        elif ext == "pdf":
            pdf_doc = pymupdf.open(str(fpath))
            page_count = pdf_doc.page_count
            page_texts = [pdf_doc[p].get_text("text") for p in range(page_count)]
            raw_joined = clean_plain_text(" ".join(page_texts))
            chars_per_page = len(raw_joined) / max(1, page_count)
            if len(raw_joined) < 500 or chars_per_page < 40:
                # Image-only scanned PDF
                is_scanned = True
                has_text_layer = False
                render_mode = "pdf_pages"
                warnings.append("scanned_pdf")
                pages_dir = RENDERED_DIR / doc_id / "pages"
                pages_dir.mkdir(parents=True, exist_ok=True)
                existing_pages = sorted(pages_dir.glob("page-*.webp"))
                need_render = force_pdf_render or len(existing_pages) != page_count
                if need_render:
                    for old_p in existing_pages:
                        old_p.unlink()
                    for p_idx in range(page_count):
                        page = pdf_doc[p_idx]
                        max_dim = max(page.rect.width, page.rect.height)
                        scale = 1600.0 / max_dim if max_dim > 0 else 2.0
                        pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
                        img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                        out_webp = pages_dir / f"page-{p_idx + 1:03d}.webp"
                        img.save(out_webp, "WEBP", quality=80, method=4)
                page_images = [
                    f"/rendered/{doc_id}/pages/page-{p_idx + 1:03d}.webp"
                    for p_idx in range(page_count)
                ]
                full_text = (
                    f"{rec['title']} — {GROUP_NAME_BY_ID[rec['groupId']]}, môn {rec['subject']}"
                    + (f", năm học {rec['schoolYear']}" if rec["schoolYear"] else "")
                    + f". Tài liệu PDF bản scan ảnh gồm {page_count} trang."
                )
            else:
                is_scanned = False
                has_text_layer = True
                render_mode = "pdf_native"
                full_text = raw_joined
            pdf_doc.close()

        excerpt = clean_plain_text(full_text, max_len=230)
        item = {
            "id": doc_id,
            "title": rec["title"],
            "fileName": rec["fileName"],
            "relativePath": rec["rel_path"],
            "fileUrl": rec["fileUrl"],
            "format": ext,
            "sizeBytes": rec["sizeBytes"],
            "sha256": rec["sha256"],
            "groupId": rec["groupId"],
            "groupName": GROUP_NAME_BY_ID[rec["groupId"]],
            "subject": rec["subject"],
            "schoolYear": rec["schoolYear"],
            "role": rec["role"],
            "renderMode": render_mode,
            "renderedHtmlUrl": rendered_html_url,
            "pageImages": page_images,
            "pageCount": page_count,
            "isScanned": is_scanned,
            "hasTextLayer": has_text_layer,
            "excerpt": excerpt,
            "pairedDocIds": [],
            "duplicateOfId": dup_map.get(doc_id),
            "fallbackTargetId": fallback_target_id,
            "warnings": warnings,
        }
        if contained_file_ids is not None:
            item["containedFileIds"] = contained_file_ids
        items.append(item)

        truncated_text = clean_plain_text(full_text, max_len=8000)
        title_meta = f"{rec['title']} {rec['fileName']} {GROUP_NAME_BY_ID[rec['groupId']]} {rec['subject']} {rec['schoolYear'] or ''}"
        search_entries.append({
            "id": doc_id,
            "titleFolded": fold_vi(title_meta),
            "text": truncated_text,
            "textFolded": fold_vi(truncated_text),
        })

        if idx % 20 == 0 or idx == len(raw_records):
            print(f"  [{idx}/{len(raw_records)}] processed ({doc_id} -> {render_mode})")

    # Pass 3: Symmetric pairedDocIds (F5)
    by_id = {it["id"]: it for it in items}

    def link_symmetric(a_id: str, b_id: str) -> None:
        if a_id == b_id:
            return
        if b_id not in by_id[a_id]["pairedDocIds"]:
            by_id[a_id]["pairedDocIds"].append(b_id)
        if a_id not in by_id[b_id]["pairedDocIds"]:
            by_id[b_id]["pairedDocIds"].append(a_id)

    # 1. De thi thu 18 <-> 18 (dap an)
    if "dtt-de-thi-thu-18" in by_id and "dtt-de-thi-thu-18-dap-an" in by_id:
        link_symmetric("dtt-de-thi-thu-18", "dtt-de-thi-thu-18-dap-an")

    # 2. Le Quy Don CLC (pair de_thi <-> dap_an / de_va_dap_an by (schoolYear, subject))
    for yr in ("2023-2024", "2024-2025"):
        for subj in ("Toán", "Tiếng Việt", "Tiếng Anh"):
            exams = [
                it for it in items
                if it["groupId"] == "le_quy_don_clc" and it["schoolYear"] == yr and it["subject"] == subj
                and it["role"] == "de_thi" and it["duplicateOfId"] is None
            ]
            keys = [
                it for it in items
                if it["groupId"] == "le_quy_don_clc" and it["schoolYear"] == yr and it["subject"] == subj
                and it["role"] in ("dap_an", "de_va_dap_an") and it["duplicateOfId"] is None
            ]
            for ex in exams:
                for ky in keys:
                    link_symmetric(ex["id"], ky["id"])

    # 3. Nguyen Dang Dao (pair primary de_thi <-> primary dap_an by (schoolYear, subject))
    ndd_years = sorted({it["schoolYear"] for it in items if it["groupId"] == "nguyen_dang_dao" and it["schoolYear"]})
    for yr in ndd_years:
        for subj in ("Toán", "Tiếng Việt", "Tiếng Anh"):
            exams = [
                it for it in items
                if it["groupId"] == "nguyen_dang_dao" and it["schoolYear"] == yr and it["subject"] == subj
                and it["role"] == "de_thi" and it["duplicateOfId"] is None
            ]
            keys = [
                it for it in items
                if it["groupId"] == "nguyen_dang_dao" and it["schoolYear"] == yr and it["subject"] == subj
                and it["role"] == "dap_an" and it["duplicateOfId"] is None
            ]
            for ex in exams:
                for ky in keys:
                    link_symmetric(ex["id"], ky["id"])

    # Build group summaries
    groups_out = []
    for gm in GROUPS_META:
        cnt = sum(1 for it in items if it["groupId"] == gm["id"])
        groups_out.append({**gm, "count": cnt})

    catalog = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "totalFilesOnDisk": len(items),
        "countsByExtension": ext_counts,
        "groups": groups_out,
        "items": items,
    }

    (DATA_DIR / "catalog.json").write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (DATA_DIR / "search-index.json").write_text(
        json.dumps(search_entries, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {DATA_DIR / 'catalog.json'} and {DATA_DIR / 'search-index.json'}")
    return catalog


def main() -> None:
    parser = argparse.ArgumentParser(description="Process Grade 5 study corpus (F1-F5).")
    parser.add_argument("--force-pdf", action="store_true", help="Re-render scanned PDF pages even if already present.")
    args = parser.parse_args()
    process_corpus(force_pdf_render=args.force_pdf)


if __name__ == "__main__":
    main()
