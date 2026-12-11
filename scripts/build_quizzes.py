#!/usr/bin/env python3
"""
Build app/public/data/quizzes.json from verified paired exams and answer keys
in the workspace (using rendered HTML with preserved formatting/inline equations
and clean PDF text).
"""
from __future__ import annotations

import html as htmllib
import json
import re
from pathlib import Path
from typing import Any

import pymupdf

APP_DIR = Path(__file__).resolve().parent.parent
WORKSPACE_ROOT = APP_DIR.parent
PUBLIC_DIR = APP_DIR / "public"
CATALOG_PATH = PUBLIC_DIR / "data" / "catalog.json"
EXPLANATIONS_PATH = APP_DIR / "scripts" / "quiz_explanations.json"
OUT_PATH = PUBLIC_DIR / "data" / "quizzes.json"


def sanitize_inline_html(frag: str, doc_id: str | None = None) -> str:
    """Keep safe inline formatting & rewrite ./media/ image URLs for a doc."""
    if not frag:
        return ""
    if doc_id:
        frag = re.sub(
            r'src=(["\'])\.?/media/([^"\']+)\1',
            rf'src="./rendered/{doc_id}/media/\2"',
            frag,
            flags=re.I,
        )
    frag = re.sub(r"</?(?:p|div|span|font|tbody|thead|table|tr|td|th)[^>]*>", " ", frag, flags=re.I)

    def keep_tag(m: re.Match[str]) -> str:
        raw = m.group(0)
        tag = m.group(1).lower()
        if tag in ("strong", "b", "em", "i", "u", "sup", "sub"):
            return f"</{tag}>" if raw.startswith("</") else f"<{tag}>"
        if tag == "br":
            return "<br />"
        if tag == "img":
            src_m = re.search(r'src="([^"]+)"', raw)
            style_m = re.search(r'style="([^"]+)"', raw)
            if not src_m:
                return ""
            src = src_m.group(1)
            style = style_m.group(1) if style_m else ""
            w_m = re.search(r"width:\s*([\d.]+)pt", style)
            h_m = re.search(r"height:\s*([\d.]+)pt", style)
            is_diagram = bool(w_m and float(w_m.group(1)) >= 75)
            cls = "quiz-diagram" if is_diagram else "quiz-inline-eq"
            size_style = ""
            if w_m and h_m and not is_diagram:
                w_pt = float(w_m.group(1)) * 1.1
                h_pt = float(h_m.group(1)) * 1.1
                size_style = f' style="width:{w_pt:.1f}pt;height:{h_pt:.1f}pt;"'
            return f'<img src="{src}" alt="" class="{cls}"{size_style} />'
        return " "

    frag = re.sub(r"</?([a-zA-Z0-9]+)(?:\s[^>]*)?>", keep_tag, frag)
    frag = htmllib.unescape(frag)
    frag = re.sub(r"[\u00a0\u2003\u2002\t]+", " ", frag)
    frag = re.sub(r"\s{2,}", " ", frag).strip()
    # Balance unclosed inline tags minimally if truncated at split boundaries
    for tag in ("strong", "em", "u", "sup", "sub"):
        opens = len(re.findall(rf"<{tag}>", frag))
        closes = len(re.findall(rf"</{tag}>", frag))
        if opens > closes:
            frag += f"</{tag}>" * (opens - closes)
        elif closes > opens:
            for _ in range(closes - opens):
                frag = re.sub(rf"^</{tag}>", "", frag).strip()
    return frag


def html_to_plain(frag: str) -> str:
    txt = re.sub(r"<img[^>]*>", " ", frag, flags=re.I)
    txt = re.sub(r"<br\s*/?>", "\n", txt, flags=re.I)
    txt = re.sub(r"<[^>]+>", "", txt)
    txt = htmllib.unescape(txt)
    txt = re.sub(r"[\u00a0\u2003\u2002\t ]+", " ", txt)
    return "\n".join(l.strip() for l in txt.splitlines() if l.strip()).strip()


def extract_html_blocks(doc_id: str) -> list[str]:
    p = PUBLIC_DIR / "rendered" / doc_id / "index.html"
    raw = p.read_text(encoding="utf-8", errors="ignore")
    m = re.search(r'<main class="doc-content">(.*)</main>', raw, flags=re.S | re.I)
    body = m.group(1) if m else raw
    # Drop cover-page boilerplate textboxes (ĐỀ CHÍNH THỨC / Số phách / Cán bộ coi kiểm tra)
    def drop_cover_box(tm: re.Match[str]) -> str:
        inner = tm.group(0)
        if re.search(
            r"Số phách|Cán bộ coi|ĐỀ CHÍNH THỨC|HỘI ĐỒNG TUYỂN SINH|SỞ GIÁO DỤC|Điểm bài kiểm tra|Họ,? tên thí sinh|Họ và tên học sinh",
            inner,
            re.I,
        ):
            return ""
        return inner

    body = re.sub(r'<div class="doc-textbox">.*?</div>', drop_cover_box, body, flags=re.S | re.I)
    body = re.sub(r"<hr[^>]*>", "\n", body, flags=re.I)
    blocks = re.findall(r"<p[^>]*>(.*?)</p>", body, flags=re.S | re.I)
    if not blocks:
        blocks = [b for b in re.split(r"<br\s*/?>|\n", body) if b.strip()]
    return [b.strip() for b in blocks if b.strip()]


def extract_plain_lines_from_html(doc_id: str) -> list[str]:
    p = PUBLIC_DIR / "rendered" / doc_id / "index.html"
    raw = p.read_text(encoding="utf-8", errors="ignore")
    raw = re.sub(r"<(style|script)[^>]*>.*?</\1>", " ", raw, flags=re.S | re.I)
    raw = re.sub(r"<(br|p|div|tr|li|h[1-6])[^>]*>", "\n", raw, flags=re.I)
    raw = re.sub(r"<td[^>]*>", "\t", raw, flags=re.I)
    raw = re.sub(r"<[^>]+>", "", raw)
    txt = htmllib.unescape(raw)
    return [re.sub(r"[\u00a0\u2003\u2002\t ]+", " ", l).strip() for l in txt.splitlines() if l.strip()]


PDF_BOILERPLATE_RE = re.compile(
    r"^(Trang\s+\d+/\d+|SỞ GIÁO DỤC|UBND|BẮC NINH|¯¯¯¯|ĐỀ KIỂM TRA|TRƯỜNG THCS|"
    r"Môn thành phần|Môn\s*:|Thời gian làm bài|Học sinh làm|ĐỀ CHÍNH THỨC|Mã đề:|"
    r"Số phách|Cán bộ|-?\s*Giám khảo|Điểm bài kiểm tra|Bằng chữ|Bằng số|"
    r"Họ,?\s*tên|Ngày sinh|Số báo danh|Học sinh trường|\(Đề có|\(gồm có|"
    r"CHÚ Ý|Học sinh phải|Học sinh không|ĐÂY|VÀO|KHÔNG VIẾT|PHÒNG GD|HĐ TUYỂN SINH|"
    r"Ngày kiểm tra|Phòng kiểm tra)",
    re.I,
)


def extract_pdf_lines(rel_path: str) -> list[str]:
    doc = pymupdf.open(WORKSPACE_ROOT / rel_path)
    lines: list[str] = []
    for page in doc:
        txt = page.get_text("text")
        for l in txt.splitlines():
            s = re.sub(r"\s+", " ", l).strip()
            if s and not PDF_BOILERPLATE_RE.match(s) and not re.fullmatch(r"[.…_\-¯]+", s):
                lines.append(s)
    return lines


def parse_ndd_answer_table(lines: list[str], target_code: str) -> dict[int, str]:
    answers: dict[int, str] = {}
    header_idx = -1
    codes: list[str] = []
    for i, l in enumerate(lines):
        if target_code in l and re.search(r"\b\d{3}\b", l):
            found = re.findall(r"\b([123]0[1-4])\b", l)
            if len(found) >= 2:
                codes = found
                header_idx = i
                break
        if l.strip() in (target_code, f"Mã {target_code}"):
            window = " ".join(lines[max(0, i - 2) : min(len(lines), i + 6)])
            found = re.findall(r"\b([123]0[1-4])\b", window)
            if len(found) >= 4:
                codes = found[:4]
                header_idx = i
                break
    if header_idx == -1 or target_code not in codes:
        return {}
    col_pos = codes.index(target_code)

    tokens: list[str] = []
    for l in lines[header_idx + 1 :]:
        if re.search(r"PHẦN\s*(?:2|II|B)\b|TỰ LUẬN", l, re.I):
            break
        if re.search(r"\b[123]0[1-4]\b", l) and not re.match(r"^\d+\s+[A-D]", l):
            continue
        for p in l.split():
            p_clean = p.strip(".:")
            if re.fullmatch(r"\d{1,2}", p_clean) or re.fullmatch(r"[A-D]", p_clean):
                tokens.append(p_clean)

    idx = 0
    while idx < len(tokens):
        t = tokens[idx]
        if re.fullmatch(r"\d{1,2}", t) and 1 <= int(t) <= 30:
            if idx + 4 < len(tokens) and all(re.fullmatch(r"[A-D]", tokens[idx + 1 + k]) for k in range(4)):
                answers[int(t)] = tokens[idx + 1 + col_pos]
                idx += 5
                continue
        idx += 1
    return answers


def parse_lqd_answer_list(lines: list[str], max_q: int = 20) -> dict[int, str]:
    answers: dict[int, str] = {}
    start_idx = 0
    for i, l in enumerate(lines):
        if "HƯỚNG DẪN CHẤM" in l.upper():
            start_idx = i
            break
    for i in range(start_idx, len(lines)):
        l = lines[i]
        if re.search(r"Phần\s*(?:II|IV)\b|TỰ LUẬN|Put the verbs", l, re.I):
            if len(answers) >= 10:
                break
        m = re.match(r"^(?:Câu\s*)?(\d{1,2})\s*[.:)]\s*([A-D])\b", l)
        if m:
            q = int(m.group(1))
            if 1 <= q <= max_q:
                answers[q] = m.group(2)
        elif re.match(r"^Câu\s*(\d{1,2})$", l) and i + 1 < len(lines):
            q = int(re.match(r"^Câu\s*(\d{1,2})$", l).group(1))
            nxt = lines[i + 1].strip()
            if re.fullmatch(r"[A-D]", nxt) and 1 <= q <= max_q:
                answers[q] = nxt
    return answers


def parse_dtt18_answers(lines: list[str]) -> dict[int, str]:
    answers: dict[int, str] = {}
    in_section = False
    for l in lines:
        if "HƯỚNG DẪN CHẤM" in l.upper():
            in_section = True
            continue
        if in_section and re.search(r"PHẦN\s*2|TỰ LUẬN", l, re.I):
            break
        if in_section:
            for q_s, ans in re.findall(r"\b(\d{1,2})\s*:\s*([A-D])\b", l):
                answers[int(q_s)] = ans
    return answers


def split_options_from_html(opt_html: str, doc_id: str | None) -> dict[str, str]:
    """
    Split HTML containing A. ... B. ... C. ... D. ... into {A: html, B: html, C: html, D: html}.
    Handles spaces inside <strong>  B.</strong> or &emsp;<strong>B.</strong> cleanly.
    """
    # Normalize entities so boundaries are visible
    norm = opt_html.replace("&emsp;", " ").replace("&nbsp;", " ")
    # Move leading whitespace out of <strong>...</strong> so boundary checks work cleanly
    norm = re.sub(r"<strong>(\s+)([A-D]\s*\.)", r"\1<strong>\2", norm)

    pattern = re.compile(r"(?:<strong>\s*)?\b([A-D])\s*\.(?:\s*</strong>)?")
    matches = list(pattern.finditer(norm))
    picked: list[re.Match[str]] = []
    expected = ["A", "B", "C", "D"]
    exp_idx = 0
    for m in matches:
        letter = m.group(1)
        if exp_idx < len(expected) and letter == expected[exp_idx]:
            pre = norm[: m.start()]
            # Must be at start or preceded by whitespace / tag boundary
            if (
                not pre
                or pre[-1] in " \t\n\r>;"
                or re.search(r"(?:<strong>|<em>|<u>)\s*$", pre)
            ):
                picked.append(m)
                exp_idx += 1
    if len(picked) < 3:
        return {}
    opts: dict[str, str] = {}
    for idx, m in enumerate(picked):
        letter = m.group(1)
        start = m.end()
        end = picked[idx + 1].start() if idx + 1 < len(picked) else len(norm)
        seg = norm[start:end]
        seg = re.sub(r"^\s*</strong>|<strong>\s*$", "", seg).strip()
        cleaned = sanitize_inline_html(seg, doc_id)
        if cleaned:
            opts[letter] = cleaned
    return opts if len(opts) >= 3 else {}


def infer_section_prompt(header: str) -> str:
    h = header.lower()
    if "different stressed" in h or "trọng âm" in h:
        return "Chọn một từ có trọng âm khác với các từ còn lại:"
    if "pronounced differently" in h or "phát âm khác" in h:
        return "Chọn một từ có phần gạch chân được phát âm khác với các từ còn lại:"
    if "odd one out" in h or "khác loại" in h:
        return "Chọn từ khác loại (Odd one out):"
    if "mistake" in h or "lỗi sai" in h:
        return "Tìm lỗi sai trong câu sau:"
    return "Chọn đáp án đúng nhất:"


def parse_html_mcq_exam(
    doc_id: str,
    answers: dict[int, str],
    max_q: int = 24,
    stop_pattern: str = r"PHẦN\s*(?:2|II|B)\b|TỰ LUẬN|Put the verbs",
) -> list[dict[str, Any]]:
    blocks = extract_html_blocks(doc_id)
    q_blocks: list[tuple[int, list[str], str]] = []
    cur_q: int | None = None
    cur_parts: list[str] = []
    cur_section = ""
    seen_q: set[int] = set()

    for b in blocks:
        plain = html_to_plain(b)
        if not plain:
            # Attach standalone diagram image to current question!
            if cur_q is not None and "<img" in b.lower():
                cur_parts.append(b)
            continue
        if re.search(stop_pattern, plain, re.I) and len(q_blocks) >= 5:
            break
        if re.match(
            r"^(Trang\s+\d+/\d+|SỞ GIÁO DỤC|HỘI ĐỒNG|CHÚ Ý:|Họ và tên|Số báo danh|Học sinh phải)",
            plain,
            re.I,
        ):
            continue
        if re.fullmatch(r"[.…\s_]+", plain):
            continue

        # Detect section headers like I. Choose... / II. Circle...
        if re.match(r"^(?:I|II|III|IV|V|VI)\s*\.\s+[A-ZÀ-Ỹ]", plain):
            if cur_q is not None:
                q_blocks.append((cur_q, cur_parts, cur_section))
                cur_q = None
                cur_parts = []
            cur_section = plain
            continue

        m_q = re.match(r"^(?:Câu\s*(\d{1,2})\s*(?:\([^)]*\))?\s*[.:]|(\d{1,2})\s*\.\s+)", plain)
        if m_q:
            qnum = int(m_q.group(1) or m_q.group(2))
            if 1 <= qnum <= max_q and qnum not in seen_q:
                if cur_q is not None:
                    q_blocks.append((cur_q, cur_parts, cur_section))
                cur_q = qnum
                seen_q.add(qnum)
                cur_parts = [b]
                continue
        if cur_q is not None:
            cur_parts.append(b)

    if cur_q is not None:
        q_blocks.append((cur_q, cur_parts, cur_section))

    results: list[dict[str, Any]] = []
    for qnum, parts, section_hdr in q_blocks:
        if qnum not in answers:
            continue

        # Separate any trailing standalone diagram images (like in Math Q8)
        diagram_parts: list[str] = []
        content_parts: list[str] = []
        for p_idx, part in enumerate(parts):
            p_plain = html_to_plain(part)
            if p_idx > 0 and not p_plain and "<img" in part.lower():
                diagram_parts.append(part)
            else:
                content_parts.append(part)

        # Find first block that starts with A. (options block)
        opt_start_idx = -1
        for i, part in enumerate(content_parts):
            p_plain = html_to_plain(part)
            if re.match(r"^A\s*\.", p_plain):
                opt_start_idx = i
                break

        if opt_start_idx > 0:
            stem_raw = "<br />".join(content_parts[:opt_start_idx])
            opts_raw = " ".join(content_parts[opt_start_idx:])
        else:
            combined_html = "<br />".join(content_parts)
            norm_comb = combined_html.replace("&emsp;", " ").replace("&nbsp;", " ")
            norm_comb = re.sub(r"<strong>(\s+)([A-D]\s*\.)", r"\1<strong>\2", norm_comb)
            m_a = re.search(r"(?:<strong>\s*)?\bA\s*\.(?:\s*</strong>)?", norm_comb)
            if not m_a:
                continue
            stem_raw = norm_comb[: m_a.start()]
            opts_raw = norm_comb[m_a.start() :]

        stem_clean = sanitize_inline_html(stem_raw, doc_id)
        stem_clean = re.sub(
            r"^(?:<strong>\s*)?(?:Câu\s*\d{1,2}(?:\s*</strong>)?(?:\s*\([^)]*\))?\s*[.:]|\d{1,2}\s*\.)\s*(?:</strong>)?\s*",
            "",
            stem_clean,
        ).strip()

        # If stem is empty (e.g., "Câu 1. A. teach B. meat..."), use section prompt!
        if not html_to_plain(stem_clean) and "<img" not in stem_clean:
            stem_clean = infer_section_prompt(section_hdr)

        if diagram_parts:
            diag_html = " ".join(sanitize_inline_html(dp, doc_id) for dp in diagram_parts)
            stem_clean = f"{stem_clean}<br />{diag_html}".strip()

        opts = split_options_from_html(opts_raw, doc_id)
        ans_letter = answers[qnum]
        if ans_letter not in opts:
            continue
        stem_plain = html_to_plain(stem_clean)
        if len(stem_plain) < 3 and "<img" not in stem_clean:
            continue
        results.append(
            {
                "number": qnum,
                "questionHtml": stem_clean,
                "questionText": stem_plain,
                "options": [
                    {
                        "key": k,
                        "html": opts[k],
                        "text": html_to_plain(opts[k]),
                    }
                    for k in ("A", "B", "C", "D")
                    if k in opts
                ],
                "answer": ans_letter,
            }
        )
    return results


def parse_pdf_mcq_exam(
    rel_path: str,
    answers: dict[int, str],
    min_q: int = 1,
    max_q: int = 24,
    skip_img_questions: bool = False,
) -> list[dict[str, Any]]:
    lines = extract_pdf_lines(rel_path)
    q_blocks: list[tuple[int, list[str]]] = []
    cur_q: int | None = None
    cur_parts: list[str] = []
    seen_q: set[int] = set()

    for l in lines:
        if re.search(r"PHẦN\s*(?:2|II|B|TỰ LUẬN)\b|TỰ LUẬN", l, re.I) and len(q_blocks) >= 4:
            break
        if re.match(
            r"^(Trang\s+\d+/\d+|Học sinh không viết|ĐÂY|VÀO|KHÔNG VIẾT|CHÚ Ý|Số phách|Cán bộ|Họ,? tên)",
            l,
            re.I,
        ):
            continue
        m_q = re.match(r"^Câu\s*(\d{1,2})\s*[.:]\s*(.*)$", l)
        if m_q:
            qnum = int(m_q.group(1))
            if 1 <= qnum <= max_q and qnum not in seen_q:
                if cur_q is not None:
                    q_blocks.append((cur_q, cur_parts))
                cur_q = qnum
                seen_q.add(qnum)
                cur_parts = [m_q.group(2).strip()] if m_q.group(2).strip() else []
                continue
        if cur_q is not None:
            if re.match(r"^(?:I|II|III|IV|V|VI)\s*\.\s+[A-ZÀ-Ỹ]", l):
                q_blocks.append((cur_q, cur_parts))
                cur_q = None
                cur_parts = []
                continue
            cur_parts.append(l)

    if cur_q is not None:
        q_blocks.append((cur_q, cur_parts))

    results: list[dict[str, Any]] = []
    for qnum, parts in q_blocks:
        if qnum < min_q or qnum not in answers:
            continue
        full = " ".join(parts)
        full = re.sub(r"\s{2,}", " ", full).strip()
        if skip_img_questions and re.search(r"hình bên|hình vẽ|phần tô đậm|phần gạch chéo|Phân số\s+\d+\s+\d+|hỗn số", full, re.I):
            continue
        m_a = re.search(r"(?:^|\s)A\s*\.", full)
        if not m_a:
            continue
        stem = full[: m_a.start()].strip()
        opts_raw = full[m_a.start() :].strip()
        opts = split_options_from_html(htmllib.escape(opts_raw, quote=False), None)
        ans = answers[qnum]
        if not stem or ans not in opts:
            continue
        if any(len(opts[k].strip()) == 0 for k in opts):
            continue
        results.append(
            {
                "number": qnum,
                "questionHtml": htmllib.escape(stem, quote=False),
                "questionText": stem,
                "options": [
                    {"key": k, "html": opts[k], "text": html_to_plain(opts[k])}
                    for k in ("A", "B", "C", "D")
                    if k in opts
                ],
                "answer": ans,
            }
        )
    return results


def main() -> None:
    cat = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    by_id = {it["id"]: it for it in cat["items"]}
    explanations: dict[str, str] = {}
    if EXPLANATIONS_PATH.exists():
        explanations = json.loads(EXPLANATIONS_PATH.read_text(encoding="utf-8"))

    configs = [
        # --- TIẾNG ANH ---
        {
            "setId": "quiz-ta-lqd-24-25",
            "title": "Tiếng Anh — Lê Quý Đôn CLC (2024–2025)",
            "subject": "Tiếng Anh",
            "schoolYear": "2024-2025",
            "sourceDocId": "clc-24-25-lqd-tieng-anh-2024-2025",
            "answerDocId": "clc-24-25-lqd-hdc-tieng-anh-2024-2025",
            "mode": "html",
            "ansParser": "lqd",
            "maxQ": 20,
            "stopPattern": r"IV\.\s*Put the verbs",
        },
        {
            "setId": "quiz-ta-lqd-23-24",
            "title": "Tiếng Anh — Lê Quý Đôn CLC (2023–2024)",
            "subject": "Tiếng Anh",
            "schoolYear": "2023-2024",
            "sourceDocId": "clc-23-24-de-ta-23-24-a3",
            "answerDocId": "clc-23-24-de-hdc-ta-23-24",
            "mode": "html",
            "ansParser": "lqd",
            "maxQ": 20,
            "stopPattern": r"IV\.\s*Put the verbs",
        },
        {
            "setId": "quiz-ta-ndd-24-25",
            "title": "Tiếng Anh — Nguyễn Đăng Đạo (2024–2025, Mã 301)",
            "subject": "Tiếng Anh",
            "schoolYear": "2024-2025",
            "sourceDocId": "ndd-24-25-301",
            "answerDocId": "ndd-24-25-hdc-tieng-anh-6-2024-2025",
            "mode": "html",
            "ansParser": "ndd",
            "code": "301",
            "maxQ": 24,
        },
        {
            "setId": "quiz-ta-ndd-22-23",
            "title": "Tiếng Anh — Nguyễn Đăng Đạo (2022–2023, Mã 301)",
            "subject": "Tiếng Anh",
            "schoolYear": "2022-2023",
            "sourceDocId": "ndd-20-21-misplaced-ma-301-tieng-anh",
            "answerDocId": "ndd-22-23-hdc-tieng-anh-2022-2023-3487a",
            "mode": "html",
            "ansParser": "ndd",
            "code": "301",
            "maxQ": 24,
        },
        {
            "setId": "quiz-ta-ndd-19-20",
            "title": "Tiếng Anh — Nguyễn Đăng Đạo (2019–2020, Mã 302)",
            "subject": "Tiếng Anh",
            "schoolYear": "2019-2020",
            "sourceDocId": "ndd-19-20-ta-268ac",
            "answerDocId": "ndd-19-20-dap-an-tieng-anh-tieu-hoc-09ceb",
            "mode": "html",
            "ansParser": "ndd",
            "code": "302",
            "maxQ": 24,
        },
        {
            "setId": "quiz-ta-ndd-21-22",
            "title": "Tiếng Anh — Nguyễn Đăng Đạo (2021–2022, Mã 301)",
            "subject": "Tiếng Anh",
            "schoolYear": "2021-2022",
            "sourceDocId": "ndd-21-22-301",
            "answerDocId": "ndd-21-22-hdc-tieng-anh-2021-2022",
            "mode": "pdf",
            "ansParser": "ndd",
            "code": "301",
            "minQ": 9,
            "maxQ": 24,
        },
        {
            "setId": "quiz-ta-ndd-20-21",
            "title": "Tiếng Anh — Nguyễn Đăng Đạo (2020–2021, Mã 301)",
            "subject": "Tiếng Anh",
            "schoolYear": "2020-2021",
            "sourceDocId": "ndd-20-21-301",
            "answerDocId": "ndd-20-21-dap-an-tieng-anh-6",
            "mode": "pdf",
            "ansParser": "ndd",
            "code": "301",
            "minQ": 7,
            "maxQ": 19,
        },
        # --- TIẾNG VIỆT ---
        {
            "setId": "quiz-tv-lqd-24-25",
            "title": "Tiếng Việt — Lê Quý Đôn CLC (2024–2025)",
            "subject": "Tiếng Việt",
            "schoolYear": "2024-2025",
            "sourceDocId": "clc-24-25-lqd-tieng-viet-2024-2025",
            "answerDocId": "clc-24-25-lqd-hdc-tieng-viet-2024-2025",
            "mode": "html",
            "ansParser": "lqd",
            "maxQ": 10,
            "stopPattern": r"PHẦN\s*II|TỰ LUẬN",
        },
        {
            "setId": "quiz-tv-lqd-23-24",
            "title": "Tiếng Việt — Lê Quý Đôn CLC (2023–2024)",
            "subject": "Tiếng Việt",
            "schoolYear": "2023-2024",
            "sourceDocId": "clc-23-24-de-tv-23-24-a3",
            "answerDocId": "clc-23-24-de-hdc-tv-23-24",
            "mode": "html",
            "ansParser": "lqd",
            "maxQ": 10,
            "stopPattern": r"PHẦN\s*II|TỰ LUẬN",
        },
        {
            "setId": "quiz-tv-ndd-22-23",
            "title": "Tiếng Việt — Nguyễn Đăng Đạo (2022–2023, Mã 201)",
            "subject": "Tiếng Việt",
            "schoolYear": "2022-2023",
            "sourceDocId": "ndd-20-21-misplaced-ma-201-tieng-viet",
            "answerDocId": "ndd-22-23-hd-cham-tieng-viet-6-2022-2023-77967",
            "mode": "html",
            "ansParser": "ndd",
            "code": "201",
            "maxQ": 24,
        },
        {
            "setId": "quiz-tv-ndd-19-20",
            "title": "Tiếng Việt — Nguyễn Đăng Đạo (2019–2020, Mã 201)",
            "subject": "Tiếng Việt",
            "schoolYear": "2019-2020",
            "sourceDocId": "ndd-19-20-tv-47b83",
            "answerDocId": "ndd-19-20-dap-an-tieng-viet-tieu-hoc-d8325",
            "mode": "html",
            "ansParser": "ndd",
            "code": "201",
            "maxQ": 24,
        },
        {
            "setId": "quiz-tv-ndd-21-22",
            "title": "Tiếng Việt — Nguyễn Đăng Đạo (2021–2022, Mã 201)",
            "subject": "Tiếng Việt",
            "schoolYear": "2021-2022",
            "sourceDocId": "ndd-21-22-201",
            "answerDocId": "ndd-21-22-hd-cham-tieng-viet-6-2021-2022",
            "mode": "pdf",
            "ansParser": "ndd",
            "code": "201",
            "maxQ": 24,
        },
        {
            "setId": "quiz-tv-ndd-20-21",
            "title": "Tiếng Việt — Nguyễn Đăng Đạo (2020–2021, Mã 201)",
            "subject": "Tiếng Việt",
            "schoolYear": "2020-2021",
            "sourceDocId": "ndd-20-21-201",
            "answerDocId": "ndd-20-21-dap-an-tieng-viet-6",
            "mode": "pdf",
            "ansParser": "ndd",
            "code": "201",
            "maxQ": 24,
        },
        # --- TOÁN ---
        {
            "setId": "quiz-toan-ndd-24-25",
            "title": "Toán — Nguyễn Đăng Đạo (2024–2025, Mã 201)",
            "subject": "Toán",
            "schoolYear": "2024-2025",
            "sourceDocId": "ndd-24-25-201",
            "answerDocId": "ndd-24-25-hd-cham-toan-6-2024-2025",
            "mode": "html",
            "ansParser": "ndd",
            "code": "201",
            "maxQ": 24,
        },
        {
            "setId": "quiz-toan-ndd-22-23",
            "title": "Toán — Nguyễn Đăng Đạo (2022–2023, Mã 101)",
            "subject": "Toán",
            "schoolYear": "2022-2023",
            "sourceDocId": "ndd-20-21-misplaced-ma-101-toan",
            "answerDocId": "ndd-22-23-hd-cham-toan-6-2022-2023-9e10c",
            "mode": "html",
            "ansParser": "ndd",
            "code": "101",
            "maxQ": 24,
        },
        {
            "setId": "quiz-toan-ndd-19-20",
            "title": "Toán — Nguyễn Đăng Đạo (2019–2020, Mã 101)",
            "subject": "Toán",
            "schoolYear": "2019-2020",
            "sourceDocId": "ndd-19-20-t-de86a",
            "answerDocId": "ndd-19-20-dap-an-toan-0b910",
            "mode": "html",
            "ansParser": "ndd",
            "code": "101",
            "maxQ": 24,
        },
        {
            "setId": "quiz-toan-dtt-18",
            "title": "Toán — Đề thi thử số 18",
            "subject": "Toán",
            "schoolYear": "2023-2024",
            "sourceDocId": "dtt-de-thi-thu-18",
            "answerDocId": "dtt-de-thi-thu-18-dap-an",
            "mode": "html",
            "ansParser": "dtt18",
            "maxQ": 24,
        },
        {
            "setId": "quiz-toan-ndd-21-22",
            "title": "Toán — Nguyễn Đăng Đạo (2021–2022, Mã 101)",
            "subject": "Toán",
            "schoolYear": "2021-2022",
            "sourceDocId": "ndd-21-22-101",
            "answerDocId": "ndd-21-22-hd-cham-toan-6-2021-2022",
            "mode": "pdf",
            "ansParser": "ndd",
            "code": "101",
            "maxQ": 24,
            "skipImg": True,
        },
    ]

    quiz_sets: list[dict[str, Any]] = []
    all_questions: list[dict[str, Any]] = []

    for cfg in configs:
        src = by_id.get(cfg["sourceDocId"])
        ans_doc = by_id.get(cfg["answerDocId"])
        if not src or not ans_doc:
            print(f"SKIP missing doc: {cfg['setId']}")
            continue

        if ans_doc["renderMode"] == "html":
            ans_lines = extract_plain_lines_from_html(ans_doc["id"])
        else:
            ans_lines = extract_pdf_lines(ans_doc["relativePath"])

        if cfg["ansParser"] == "ndd":
            answers = parse_ndd_answer_table(ans_lines, cfg["code"])
        elif cfg["ansParser"] == "lqd":
            answers = parse_lqd_answer_list(ans_lines, cfg["maxQ"])
        else:
            answers = parse_dtt18_answers(ans_lines)

        if cfg["mode"] == "html":
            qs = parse_html_mcq_exam(
                src["id"],
                answers,
                max_q=cfg["maxQ"],
                stop_pattern=cfg.get("stopPattern", r"PHẦN\s*(?:2|II|B)\b|TỰ LUẬN|Put the verbs"),
            )
        else:
            qs = parse_pdf_mcq_exam(
                src["relativePath"],
                answers,
                min_q=cfg.get("minQ", 1),
                max_q=cfg["maxQ"],
                skip_img_questions=cfg.get("skipImg", False),
            )

        print(f"{cfg['setId']}: answers={len(answers)}, parsed_questions={len(qs)}")
        if not qs:
            continue

        quiz_sets.append(
            {
                "id": cfg["setId"],
                "title": cfg["title"],
                "subject": cfg["subject"],
                "schoolYear": cfg["schoolYear"],
                "sourceDocId": cfg["sourceDocId"],
                "answerDocId": cfg["answerDocId"],
                "questionCount": len(qs),
            }
        )
        for q in qs:
            qid = f"{cfg['setId']}-q{q['number']}"
            all_questions.append(
                {
                    "id": qid,
                    "setId": cfg["setId"],
                    "subject": cfg["subject"],
                    "schoolYear": cfg["schoolYear"],
                    "sourceDocId": cfg["sourceDocId"],
                    "number": q["number"],
                    "questionHtml": q["questionHtml"],
                    "questionText": q["questionText"],
                    "options": q["options"],
                    "answer": q["answer"],
                    "explanation": explanations.get(qid, ""),
                }
            )

    # Fix floating Word diagram anchors in ndd-19-20-t-de86a (q21 -> q22 -> q23)
    by_qid = {q["id"]: q for q in all_questions}
    q21 = by_qid.get("quiz-toan-ndd-19-20-q21")
    q22 = by_qid.get("quiz-toan-ndd-19-20-q22")
    q23 = by_qid.get("quiz-toan-ndd-19-20-q23")
    if q21 and q22 and q23:
        m154 = re.search(r'<img[^>]*image154\.png[^>]*>', q21["questionHtml"])
        m165 = re.search(r'<img[^>]*image165_emf\.png[^>]*>', q22["questionHtml"])
        if m154:
            q21["questionHtml"] = q21["questionHtml"].replace(m154.group(0), "").strip()
            q22["questionHtml"] = f"{q22['questionHtml']}<br />{m154.group(0).replace('quiz-inline-eq', 'quiz-diagram')}"
        if m165:
            q22["questionHtml"] = q22["questionHtml"].replace(m165.group(0), "").strip()
            q23["questionHtml"] = f"{q23['questionHtml']}<br />{m165.group(0).replace('quiz-inline-eq', 'quiz-diagram')}"

    payload = {
        "totalSets": len(quiz_sets),
        "totalQuestions": len(all_questions),
        "sets": quiz_sets,
        "questions": all_questions,
    }
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_PATH} -> {len(quiz_sets)} sets, {len(all_questions)} questions")


if __name__ == "__main__":
    main()
