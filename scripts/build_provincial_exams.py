#!/usr/bin/env python3
"""
Generate 24 HTML documents (12 exam sheets + 12 answer keys) from provincial_exams_data.py
and idempotently merge them into:
  - app/public/rendered/<doc_id>/index.html
  - app/public/data/catalog.json   (groupId = "de_tham_khao_cac_tinh")
  - app/public/data/search-index.json
  - app/public/data/quizzes.json   (with province & school metadata + 17 verified skills)
"""
from __future__ import annotations

import html as htmllib
import json
import re
import unicodedata
from pathlib import Path
from typing import Any

from provincial_exams_data import PROVINCIAL_EXAMS

APP_DIR = Path(__file__).resolve().parent.parent
PUBLIC_DIR = APP_DIR / "public"
DATA_DIR = PUBLIC_DIR / "data"
RENDERED_DIR = PUBLIC_DIR / "rendered"

CATALOG_PATH = DATA_DIR / "catalog.json"
SEARCH_PATH = DATA_DIR / "search-index.json"
QUIZZES_PATH = DATA_DIR / "quizzes.json"

GROUP_ID = "de_tham_khao_cac_tinh"
GROUP_NAME = "Đề tham khảo các tỉnh thành (7 tỉnh)"
GROUP_DESC = (
    "Tuyển chọn 12 bộ đề tham khảo tuyển sinh vào lớp 6 chất lượng cao từ Hà Nội, "
    "TP.HCM, Thanh Hóa, Nghệ An, Nam Định, Vĩnh Phúc và Hải Phòng kèm đáp án và giải thích chi tiết."
)

HTML_CSS = """
:root {
  --bg: #EFF6FF;
  --card: #FFFFFF;
  --text: #0F172A;
  --muted: #475569;
  --primary: #2563EB;
  --accent: #7C3AED;
  --border: #DCE7FE;
  --soft: #F1F5FD;
  --ok-bg: #ECFDF5;
  --ok-border: #A7F3D0;
  --ok-text: #065F46;
}
* { box-sizing: border-box; }
html, body {
  margin: 0; padding: 0;
  background: var(--bg); color: var(--text);
  font-family: 'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 16px; line-height: 1.65;
}
.doc-page {
  max-width: 900px; margin: 20px auto; padding: 28px 34px;
  background: var(--card); border: 2px solid var(--border);
  border-radius: 20px;
  box-shadow: 0 10px 25px -8px rgba(37, 99, 235, 0.12);
}
.doc-banner {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: 8px; padding-bottom: 14px; margin-bottom: 20px;
  border-bottom: 2px solid var(--border);
}
.doc-banner-title {
  font-family: 'Baloo 2', 'Be Vietnam Pro', sans-serif;
  font-size: 1.35rem; font-weight: 800; color: var(--primary); margin: 0;
}
.doc-banner-meta {
  font-size: 0.85rem; color: var(--accent); font-weight: 700;
  background: #F5F3FF; padding: 4px 12px; border-radius: 999px; border: 1px solid #DDD6FE;
}
.doc-note {
  background: var(--soft); border: 1px solid var(--border);
  border-radius: 12px; padding: 12px 16px; font-size: 0.92rem; color: var(--muted);
  margin-bottom: 20px;
}
h2.section-title {
  font-family: 'Baloo 2', 'Be Vietnam Pro', sans-serif;
  font-size: 1.15rem; color: var(--primary);
  margin: 22px 0 12px; padding-bottom: 6px; border-bottom: 1px dashed #BFDBFE;
}
.q-item {
  margin-bottom: 16px; padding: 12px 16px;
  background: #F8FAFF; border: 1px solid var(--border); border-radius: 14px;
}
.q-stem { font-weight: 600; margin: 0 0 8px; }
.opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 6px 14px; margin-top: 6px; }
.opt { font-size: 0.95rem; }
.opt-correct { font-weight: 700; color: var(--ok-text); background: var(--ok-bg); border: 1px solid var(--ok-border); border-radius: 8px; padding: 2px 8px; display: inline-block; }
.sol-box {
  margin-top: 8px; padding: 10px 14px;
  background: var(--ok-bg); border: 1px solid var(--ok-border);
  border-radius: 10px; font-size: 0.92rem; color: var(--ok-text);
}
.essay-box {
  margin-bottom: 16px; padding: 14px 18px;
  background: #FFFBEB; border: 1px solid #FDE68A; border-radius: 14px;
}
.essay-title { font-weight: 800; color: #92400E; margin: 0 0 6px; }
@media (max-width: 640px) {
  .doc-page { margin: 10px; padding: 18px 16px; }
}
""".strip()


def fold_vi(text: str) -> str:
    s = unicodedata.normalize("NFD", text.lower())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = s.replace("đ", "d")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def strip_tags(frag: str) -> str:
    t = re.sub(r"<br\s*/?>", " ", frag, flags=re.I)
    t = re.sub(r"<[^>]+>", "", t)
    t = htmllib.unescape(t)
    return re.sub(r"\s+", " ", t).strip()


def render_exam_html(exam: dict[str, Any], is_answer_key: bool) -> str:
    kind_label = "HƯỚNG DẪN CHẤM & GIẢI THÍCH" if is_answer_key else "ĐỀ THAM KHẢO"
    doc_title = f"[{exam['province']}] {kind_label} — {exam['title']}"
    meta = f"{exam['province']} • {exam['school']} • {exam['durationMin']} phút"
    parts: list[str] = [
        f"<!DOCTYPE html><html lang='vi'><head><meta charset='utf-8' />",
        f"<meta name='viewport' content='width=device-width, initial-scale=1.0' />",
        f"<title>{htmllib.escape(doc_title)}</title><style>{HTML_CSS}</style></head><body>",
        f"<div class='doc-page'>",
        f"<div class='doc-banner'><h1 class='doc-banner-title'>{htmllib.escape(doc_title)}</h1>",
        f"<span class='doc-banner-meta'>{htmllib.escape(meta)}</span></div>",
        f"<main class='doc-content'>",
        f"<div class='doc-note'><strong>Ghi chú:</strong> {htmllib.escape(exam['note'])}</div>",
        f"<h2 class='section-title'>PHẦN I. TRẮC NGHIỆM ({len(exam['mcqs'])} câu)</h2>",
    ]
    for idx, q in enumerate(exam["mcqs"], start=1):
        parts.append("<div class='q-item'>")
        parts.append(f"<p class='q-stem'>Câu {idx}: {q['question']}</p>")
        parts.append("<div class='opts'>")
        for key in ("A", "B", "C", "D"):
            cls = "opt opt-correct" if (is_answer_key and key == q["answer"]) else "opt"
            parts.append(f"<div class='{cls}'><strong>{key}.</strong> {q['options'][key]}</div>")
        parts.append("</div>")
        if is_answer_key:
            parts.append(
                f"<div class='sol-box'><strong>Đáp án đúng: {q['answer']}.</strong> "
                f"{htmllib.escape(q['explanation'])}</div>"
            )
        parts.append("</div>")

    essays = exam.get("essays") or []
    if essays:
        parts.append(f"<h2 class='section-title'>PHẦN II. TỰ LUẬN ({len(essays)} bài)</h2>")
        for es in essays:
            parts.append("<div class='essay-box'>")
            parts.append(f"<p class='essay-title'>{htmllib.escape(es['title'])}</p>")
            parts.append(f"<div>{es['prompt']}</div>")
            if is_answer_key:
                parts.append(f"<div class='sol-box'><strong>Hướng dẫn giải:</strong><br />{es['solution']}</div>")
            parts.append("</div>")

    parts.append("</main></div></body></html>")
    return "\n".join(parts)


def main() -> None:
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    search_idx = json.loads(SEARCH_PATH.read_text(encoding="utf-8"))
    quizzes = json.loads(QUIZZES_PATH.read_text(encoding="utf-8"))

    # Remove previous generated provincial items cleanly (idempotent)
    catalog["groups"] = [g for g in catalog["groups"] if g["id"] != GROUP_ID]
    catalog["items"] = [it for it in catalog["items"] if not it["id"].startswith("tinh-")]
    search_idx = [s for s in search_idx if not s["id"].startswith("tinh-")]
    quizzes["sets"] = [s for s in quizzes["sets"] if not s["id"].startswith("quiz-tinh-")]
    quizzes["questions"] = [q for q in quizzes["questions"] if not q["setId"].startswith("quiz-tinh-")]

    skill_map: dict[str, dict[str, Any]] = {s["id"]: s for s in (quizzes.get("skills") or [])}

    new_catalog_items: list[dict[str, Any]] = []
    new_search_entries: list[dict[str, Any]] = []
    new_quiz_sets: list[dict[str, Any]] = []
    new_quiz_questions: list[dict[str, Any]] = []

    for exam in PROVINCIAL_EXAMS:
        base_id = exam["id"]
        de_id = f"{base_id}-de"
        hdc_id = f"{base_id}-hdc"
        quiz_set_id = f"quiz-{base_id}"

        de_dir = RENDERED_DIR / de_id
        hdc_dir = RENDERED_DIR / hdc_id
        de_dir.mkdir(parents=True, exist_ok=True)
        hdc_dir.mkdir(parents=True, exist_ok=True)

        de_html = render_exam_html(exam, is_answer_key=False)
        hdc_html = render_exam_html(exam, is_answer_key=True)
        (de_dir / "index.html").write_text(de_html, encoding="utf-8")
        (hdc_dir / "index.html").write_text(hdc_html, encoding="utf-8")

        de_plain = strip_tags(de_html)
        hdc_plain = strip_tags(hdc_html)
        excerpt = f"[{exam['province']} — {exam['school']}] {exam['note']}"

        de_title = f"[{exam['province']}] {exam['title']}"
        hdc_title = f"[{exam['province']}] HDC — {exam['title']}"

        new_catalog_items.append(
            {
                "id": de_id,
                "title": de_title,
                "fileName": f"{de_id}.html",
                "relativePath": f"rendered/{de_id}/index.html",
                "fileUrl": f"/rendered/{de_id}/index.html",
                "format": "html",
                "sizeBytes": len(de_html.encode("utf-8")),
                "sha256": "",
                "groupId": GROUP_ID,
                "groupName": GROUP_NAME,
                "subject": exam["subject"],
                "schoolYear": exam["schoolYear"],
                "role": "de_thi",
                "renderMode": "html",
                "renderedHtmlUrl": f"/rendered/{de_id}/index.html",
                "pageImages": [],
                "pageCount": None,
                "isScanned": False,
                "hasTextLayer": True,
                "excerpt": excerpt,
                "pairedDocIds": [hdc_id],
                "duplicateOfId": None,
                "fallbackTargetId": None,
                "warnings": [],
            }
        )
        new_catalog_items.append(
            {
                "id": hdc_id,
                "title": hdc_title,
                "fileName": f"{hdc_id}.html",
                "relativePath": f"rendered/{hdc_id}/index.html",
                "fileUrl": f"/rendered/{hdc_id}/index.html",
                "format": "html",
                "sizeBytes": len(hdc_html.encode("utf-8")),
                "sha256": "",
                "groupId": GROUP_ID,
                "groupName": GROUP_NAME,
                "subject": exam["subject"],
                "schoolYear": exam["schoolYear"],
                "role": "dap_an",
                "renderMode": "html",
                "renderedHtmlUrl": f"/rendered/{hdc_id}/index.html",
                "pageImages": [],
                "pageCount": None,
                "isScanned": False,
                "hasTextLayer": True,
                "excerpt": f"Hướng dẫn chấm & giải thích chi tiết: {exam['title']}",
                "pairedDocIds": [de_id],
                "duplicateOfId": None,
                "fallbackTargetId": None,
                "warnings": [],
            }
        )

        new_search_entries.append(
            {
                "id": de_id,
                "titleFolded": fold_vi(f"{de_title} {exam['school']} {GROUP_NAME} {exam['subject']}"),
                "text": de_plain[:2500],
                "textFolded": fold_vi(de_plain[:2500]),
            }
        )
        new_search_entries.append(
            {
                "id": hdc_id,
                "titleFolded": fold_vi(f"{hdc_title} {exam['school']} {GROUP_NAME} {exam['subject']}"),
                "text": hdc_plain[:2500],
                "textFolded": fold_vi(hdc_plain[:2500]),
            }
        )

        new_quiz_sets.append(
            {
                "id": quiz_set_id,
                "title": exam["title"],
                "subject": exam["subject"],
                "schoolYear": exam["schoolYear"],
                "province": exam["province"],
                "school": exam["school"],
                "sourceDocId": de_id,
                "answerDocId": hdc_id,
                "questionCount": len(exam["mcqs"]),
            }
        )

        for idx, q in enumerate(exam["mcqs"], start=1):
            sid = q["skillId"]
            if sid not in skill_map:
                raise SystemExit(f"Invalid skillId '{sid}' in {base_id} Q{idx}")
            if q["answer"] not in ("A", "B", "C", "D"):
                raise SystemExit(f"Invalid answer '{q['answer']}' in {base_id} Q{idx}")
            smeta = skill_map[sid]
            opts = [
                {
                    "key": key,
                    "html": q["options"][key],
                    "text": strip_tags(q["options"][key]),
                }
                for key in ("A", "B", "C", "D")
            ]
            new_quiz_questions.append(
                {
                    "id": f"{quiz_set_id}-q{idx}",
                    "setId": quiz_set_id,
                    "subject": exam["subject"],
                    "schoolYear": exam["schoolYear"],
                    "sourceDocId": de_id,
                    "number": idx,
                    "questionHtml": q["question"],
                    "questionText": strip_tags(q["question"]),
                    "options": opts,
                    "answer": q["answer"],
                    "explanation": q["explanation"],
                    "skillId": sid,
                    "skillName": smeta["name"],
                    "relatedTopicIds": smeta["relatedTopicIds"],
                }
            )

    catalog["groups"].append(
        {
            "id": GROUP_ID,
            "name": GROUP_NAME,
            "description": GROUP_DESC,
            "subject": "Tổng hợp",
            "count": len(new_catalog_items),
        }
    )
    catalog["items"].extend(new_catalog_items)
    search_idx.extend(new_search_entries)

    quizzes["sets"].extend(new_quiz_sets)
    quizzes["questions"].extend(new_quiz_questions)
    quizzes["totalSets"] = len(quizzes["sets"])
    quizzes["totalQuestions"] = len(quizzes["questions"])

    # Recompute skill counts
    skill_counts: dict[str, int] = {}
    for q in quizzes["questions"]:
        sid = q.get("skillId")
        if sid:
            skill_counts[sid] = skill_counts.get(sid, 0) + 1
    for s in quizzes.get("skills") or []:
        s["questionCount"] = skill_counts.get(s["id"], 0)

    CATALOG_PATH.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    SEARCH_PATH.write_text(json.dumps(search_idx, ensure_ascii=False, indent=2), encoding="utf-8")
    QUIZZES_PATH.write_text(json.dumps(quizzes, ensure_ascii=False, indent=2), encoding="utf-8")

    print(
        f"Added {len(new_quiz_sets)} provincial quiz sets ({len(new_quiz_questions)} MCQs) "
        f"and {len(new_catalog_items)} HTML docs."
    )
    print(f"Totals -> catalog: {len(catalog['items'])} items | search: {len(search_idx)} | quizzes: {quizzes['totalSets']} sets, {quizzes['totalQuestions']} questions")


if __name__ == "__main__":
    main()
