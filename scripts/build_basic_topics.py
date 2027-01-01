#!/usr/bin/env python3
"""
Build the 12 Basic Math topics ("Mức Cơ Bản — Luyện Tập") from the newly added
`Luyện tập/` folder (ignoring .rar and deduplicating 18 exact SHA-256 duplicates).

Idempotently updates:
  - app/public/rendered/<doc_id>/crops/*.webp  (clean watermark-free crops for math/diagrams)
  - app/public/data/catalog.json               (adds group `luyen_tap_co_ban`, 12 PDF items)
  - app/public/data/search-index.json          (adds 12 folded search entries)
  - app/public/data/topics_content.json        (marks existing 22 as level="advanced",
                                                adds 12 new as level="basic")
"""
from __future__ import annotations

import hashlib
import html as htmllib
import io
import json
import re
import shutil
import sys
import unicodedata
import urllib.parse
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from PIL import Image
import pymupdf

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))
from build_topics import extract_checkable_answer  # noqa: E402

APP_DIR = SCRIPT_DIR.parent
WORKSPACE_ROOT = APP_DIR.parent
LUYEN_TAP_DIR = WORKSPACE_ROOT / "Luyện tập"
PUBLIC_DIR = APP_DIR / "public"
DATA_DIR = PUBLIC_DIR / "data"
RENDERED_DIR = PUBLIC_DIR / "rendered"

CATALOG_PATH = DATA_DIR / "catalog.json"
SEARCH_PATH = DATA_DIR / "search-index.json"
TOPICS_PATH = DATA_DIR / "topics_content.json"

GROUP_ID = "luyen_tap_co_ban"
GROUP_NAME = "Bài tập Toán Cơ bản (Luyện tập)"
GROUP_DESC = (
    "12 chủ đề luyện tập Toán lớp 5 mức cơ bản (đã lọc trùng từ thư mục Luyện tập), "
    "kèm công thức trọng tâm, bài tập tách từng bài có chấm đúng/sai tự động và file PDF gốc."
)

# Canonical ordering mapped by exact SHA-256 prefix (12 unique PDFs)
CANONICAL_TOPICS: list[dict[str, Any]] = [
    {
        "order": 1,
        "sha": "a4f81ea413a3",
        "id": "lt-cb-01-phan-tich-cau-tao-so",
        "title": "Cơ bản 1: Phân tích cấu tạo số tự nhiên",
        "summary": "Luyện tập các dạng viết thêm, xóa bớt chữ số và quan hệ giữa số tự nhiên với tổng, hiệu, tích các chữ số.",
        "formulas": [
            {"title": "Cấu tạo thập phân", "formula": "ab = 10 × a + b\nabc = 100 × a + 10 × b + c", "note": "a khác 0; các chữ số từ 0 đến 9."},
            {"title": "Viết thêm chữ số d vào bên phải", "formula": "ab_d = ab × 10 + d", "note": "Số mới gấp 10 lần số cũ cộng thêm d."},
            {"title": "Viết thêm chữ số d vào bên trái", "formula": "d_ab = d × 100 + ab\nd_abc = d × 1000 + abc", "note": "Hiệu số mới và số cũ là d × 100 (hoặc d × 1000)."},
            {"title": "Xóa chữ số tận cùng d", "formula": "Số cũ = Số mới × 10 + d", "note": "Đưa về bài toán Hiệu – Tỉ với tỉ số 10 : 1."},
        ],
        "steps": [
            "Gọi số cần tìm là ab, abc… tùy số chữ số đề bài cho.",
            "Biểu diễn số mới sau khi thêm/xóa chữ số theo cấu tạo thập phân.",
            "So sánh hai vế, rút gọn để đưa về Tổng – Tỉ, Hiệu – Tỉ hoặc tìm chữ số tận cùng.",
        ],
        "tips": "Nhớ kiểm tra điều kiện chữ số hàng cao nhất luôn khác 0 và mỗi chữ số chỉ từ 0 đến 9.",
        "example": {
            "question": "Tìm số có 2 chữ số biết nếu viết thêm chữ số 3 vào bên trái ta được số mới gấp 7 lần số cũ.",
            "solution": "Gọi số cần tìm là ab. Số mới là 3ab = 300 + ab.\nTheo đề: 300 + ab = 7 × ab → 6 × ab = 300 → ab = 50.",
        },
    },
    {
        "order": 2,
        "sha": "e92d7f6ca24c",
        "id": "lt-cb-02-ren-luyen-cau-tao-so",
        "title": "Cơ bản 2: Rèn luyện cấu tạo số (Từ dễ đến khó)",
        "summary": "Hệ thống bài tập rèn luyện đầy đủ về lập số lớn nhất/bé nhất, thêm/xóa/xen giữa chữ số và tính tổng các số lập được.",
        "formulas": [
            {"title": "Tìm số lớn nhất khi biết tổng chữ số", "formula": "Ưu tiên đặt chữ số lớn (9, 8, 7…) ở các hàng cao nhất trước", "note": "Nếu yêu cầu khác nhau, giảm dần từ trái sang phải."},
            {"title": "Tìm số bé nhất khi biết tổng chữ số", "formula": "Ưu tiên đặt chữ số lớn ở hàng thấp nhất trước (hàng đầu ≥ 1)", "note": "Giữ số lượng chữ số ít nhất có thể."},
            {"title": "Xen chữ số 0 vào giữa ab", "formula": "a0b = 100 × a + b = ab + 90 × a", "note": "Số mới hơn số cũ đúng 90 × a."},
        ],
        "steps": [
            "Đọc kỹ xem các chữ số có cần 'khác nhau' không.",
            "Với bài viết thêm chữ số ở cả hai bên, tách riêng phần trăm/nghìn và phần ab.",
            "Luôn thử lại đáp số vào điều kiện đề bài.",
        ],
        "tips": "Khi lập số bé nhất có 3 chữ số từ {0; 5; 6}, chữ số 0 không được đứng đầu → số bé nhất là 506 (không phải 056).",
        "example": {
            "question": "Tìm số lớn nhất có 3 chữ số khác nhau mà tổng các chữ số bằng 20.",
            "solution": "Hàng trăm lớn nhất là 9; hàng chục lớn nhất khác 9 là 8.\nHàng đơn vị còn lại: 20 − (9 + 8) = 3.\nSố cần tìm là 983.",
        },
    },
    {
        "order": 3,
        "sha": "e0865a9dce30",
        "id": "lt-cb-03-chu-so-tan-cung",
        "title": "Cơ bản 3: Bài toán về chữ số tận cùng",
        "summary": "Xác định chữ số tận cùng của tổng, hiệu, tích lớn và các tích gồm nhiều thừa số giống nhau theo chu kì.",
        "formulas": [
            {"title": "Đuôi 0, 1, 5, 6", "formula": "Tích bao nhiêu thừa số cũng giữ nguyên chữ số tận cùng", "note": "Ví dụ: …5 × …5 × …5 tận cùng luôn là 5."},
            {"title": "Chu kì 4 (đuôi 2, 3, 7, 8)", "formula": "Nhóm 4 thừa số giống nhau:\n2⁴ → 6 | 3⁴ → 1 | 7⁴ → 1 | 8⁴ → 6", "note": "Lấy số lượng thừa số chia cho 4, xét số dư."},
            {"title": "Chu kì 2 (đuôi 4, 9)", "formula": "Số lẻ thừa số giữ nguyên (4, 9)\nSố chẵn thừa số cho đuôi 6 (với 4) và 1 (với 9)", "note": ""},
        ],
        "steps": [
            "Chỉ quan tâm tới chữ số hàng đơn vị của mỗi thừa số.",
            "Nếu trong tích có thừa số chẵn và thừa số tận cùng 5 → tích có tận cùng là 0.",
            "Với tích n thừa số giống nhau: chia n cho độ dài chu kì rồi xét phần dư.",
        ],
        "tips": "Mẹo nhanh: tích của 1, 3, 5, 7, 9 (toàn số lẻ) có chứa số 5 nên tận cùng luôn là 5!",
        "example": {
            "question": "Tìm chữ số tận cùng của tích gồm 2019 thừa số 2.",
            "solution": "4 thừa số 2 nhân nhau tận cùng là 6. Ta có 2019 : 4 = 504 (dư 3).\n6 × (2 × 2 × 2) = 6 × 8 = 48 → chữ số tận cùng là 8.",
        },
    },
    {
        "order": 4,
        "sha": "0da5f21edb00",
        "id": "lt-cb-04-day-so",
        "title": "Cơ bản 4: Các bài toán về dãy số & quy luật",
        "summary": "Tìm quy luật dãy số, kiểm tra số thuộc dãy, đếm số số hạng, tính tổng dãy cách đều và đếm chữ số đánh số trang.",
        "formulas": [
            {"title": "Số số hạng (dãy cách đều d)", "formula": "Số số hạng = (Số cuối − Số đầu) : d + 1", "note": ""},
            {"title": "Tổng dãy số cách đều", "formula": "Tổng = (Số đầu + Số cuối) × Số số hạng : 2", "note": ""},
            {"title": "Tìm số hạng thứ n", "formula": "Số thứ n = Số đầu + (n − 1) × d", "note": ""},
            {"title": "Đánh số trang sách", "formula": "1–9: 9 chữ số | 10–99: 180 chữ số | 100–999: 2700 chữ số", "note": ""},
        ],
        "steps": [
            "Tính hiệu hai số liên tiếp để xem dãy có cách đều không.",
            "Nếu không cách đều: thử quy luật tổng 2 số trước (Fibonacci), bình phương, hoặc n × (n+1).",
            "Để kiểm tra số A có thuộc dãy cách đều d không: xem (A − Số đầu) có chia hết cho d không.",
        ],
        "tips": "Luôn thử lại công thức với số thứ 1, thứ 2 và thứ 3 trước khi tính số lớn.",
        "example": {
            "question": "Tính tổng dãy số: 2 + 4 + 6 + … + 100.",
            "solution": "Số số hạng: (100 − 2) : 2 + 1 = 50 (số).\nTổng: (2 + 100) × 50 : 2 = 2 550.",
        },
    },
    {
        "order": 5,
        "sha": "1828f7cccb62",
        "id": "lt-cb-05-phan-so",
        "title": "Cơ bản 5: Phân số & Dãy phân số có quy luật",
        "summary": "Thực hành tính nhanh dãy phân số theo quy luật và các bài toán thêm bớt ở tử số, mẫu số của phân số.",
        "formulas": [
            {"title": "Tách hiệu (mẫu = n × (n + k))", "formula": "k / [n × (n + k)] = 1/n − 1/(n + k)", "note": "Khử liên tiếp các phân số ở giữa."},
            {"title": "Mẫu số sau gấp đôi mẫu trước", "formula": "Nhân tổng S với 2 rồi lấy 2×S − S", "note": "Nếu gấp 3 lần thì nhân S với 3 rồi lấy 3×S − S."},
            {"title": "Thêm/bớt tử và mẫu cùng số m", "formula": "Hiệu (mẫu − tử) KHÔNG ĐỔI", "note": "Đưa về bài toán Hiệu – Tỉ."},
            {"title": "Thêm tử, bớt mẫu cùng số m", "formula": "Tổng (tử + mẫu) KHÔNG ĐỔI", "note": "Đưa về bài toán Tổng – Tỉ."},
        ],
        "steps": [
            "Nhận diện quy luật mẫu số (gấp k lần hay tích hai số cách nhau k).",
            "Với bài thêm/bớt tử và mẫu: xác định đại lượng nào (Tổng hay Hiệu) không đổi.",
            "Tìm tử số hoặc mẫu số mới rồi so với ban đầu để ra số cần thêm/bớt.",
        ],
        "tips": "Rút gọn phân số kết quả về dạng tối giản nhất nhé!",
        "example": {
            "question": "Tính nhanh: 1/(1×2) + 1/(2×3) + … + 1/(9×10).",
            "solution": "= (1 − 1/2) + (1/2 − 1/3) + … + (1/9 − 1/10) = 1 − 1/10 = 9/10.",
        },
    },
    {
        "order": 6,
        "sha": "83e8d293abe5",
        "id": "lt-cb-06-ti-so-phan-tram",
        "title": "Cơ bản 6: Các dạng toán Tỉ số phần trăm",
        "summary": "Luyện đầy đủ 7 dạng cơ bản đến ứng dụng: 3 dạng gốc %, dung dịch hỗn hợp, tiền lãi/vốn, tăng giảm % và hạt tươi – hạt khô.",
        "formulas": [
            {"title": "Dạng 1: Tìm tỉ số % của a và b", "formula": "a : b × 100%", "note": ""},
            {"title": "Dạng 2: Tìm x% của số A", "formula": "A × x% = A × x : 100", "note": ""},
            {"title": "Dạng 3: Biết x% của A là B", "formula": "A = B : x% = B × 100 : x", "note": ""},
            {"title": "Hạt tươi – hạt khô & Dung dịch", "formula": "Lượng chất khô (hoặc muối) KHÔNG ĐỔI", "note": "% chất khô = 100% − % nước."},
        ],
        "steps": [
            "Xác định rõ đại lượng nào đóng vai trò 100% (giá vốn, diện tích cũ, tổng cả lớp…).",
            "Áp dụng đúng công thức 1 trong 3 dạng cơ bản.",
            "Với bài tăng rồi giảm %, luôn tính từng bước nối tiếp (không cộng trừ thẳng %).",
        ],
        "tips": "Giảm giá 15% nghĩa là giá bán mới bằng 100% − 15% = 85% giá cũ.",
        "example": {
            "question": "Một chiếc bàn là giá 400 000đ được giảm giá 15%. Tìm giá sau khi giảm.",
            "solution": "Tỉ số % giá mới: 100% − 15% = 85%.\nGiá sau giảm: 400 000 × 85% = 340 000 (đồng).",
        },
    },
    {
        "order": 7,
        "sha": "1ddb5b29d2f7",
        "id": "lt-cb-07-ti-le-thuan-nghich",
        "title": "Cơ bản 7: Đại lượng tỉ lệ thuận – tỉ lệ nghịch",
        "summary": "Luyện cách rút về đơn vị, lập tỉ số cho bài toán tỉ lệ thuận, tỉ lệ nghịch và bài toán tỉ lệ kép cơ bản.",
        "formulas": [
            {"title": "Tỉ lệ thuận", "formula": "A tăng k lần → B tăng k lần", "note": "Ví dụ: thời gian đi tăng → quãng đường đi tăng."},
            {"title": "Tỉ lệ nghịch", "formula": "A tăng k lần → B giảm k lần", "note": "Ví dụ: số người tăng → số ngày làm giảm (Tổng công không đổi)."},
            {"title": "Tỉ lệ kép (3 đại lượng)", "formula": "Tính suất ăn / năng suất của 1 người trong 1 ngày rồi nhân lên", "note": ""},
        ],
        "steps": [
            "Đọc kỹ để phân biệt đại lượng tỉ lệ thuận hay tỉ lệ nghịch.",
            "Nếu đề có dữ kiện 'sau khi làm được k ngày…', tính phần công việc/gạo CÒN LẠI trước.",
            "Kiểm tra xem đáp số có hợp lý thực tế không.",
        ],
        "tips": "Với bài '10 người làm xong trong 7 ngày', tổng số công luôn là 10 × 7 = 70 (công) — không bao giờ chia!",
        "example": {
            "question": "10 người làm xong công việc hết 7 ngày. Muốn xong trong 5 ngày cần bao nhiêu người?",
            "solution": "Tổng số công: 10 × 7 = 70 (công).\nSố người cần: 70 : 5 = 14 (người).",
        },
    },
    {
        "order": 8,
        "sha": "eff630233d83",
        "id": "lt-cb-08-tinh-nguoc-tu-cuoi",
        "title": "Cơ bản 8: Phương pháp tính ngược từ cuối",
        "summary": "Cách giải dễ hiểu các bài toán bán hàng, cho nhận liên tiếp nhiều lần bằng phương pháp đi ngược từ kết quả cuối.",
        "formulas": [
            {"title": "Đảo ngược phép tính", "formula": "(+) ⇄ (−)    |    (×) ⇄ (:)", "note": "Thao tác nào làm sau cùng thì hoàn tác đầu tiên."},
            {"title": "Bán a/b phần còn lại", "formula": "Số trước đó = Số còn lại : (1 − a/b)", "note": "Nếu còn 'và thêm k quả' thì + k trước rồi mới chia."},
        ],
        "steps": [
            "Vẽ sơ đồ các bước thay đổi theo chiều xuôi từ đầu đến cuối.",
            "Lấy kết quả cuối cùng, thực hiện ngược lại từng phép tính.",
            "Thử lại kết quả từ đầu theo chiều xuôi.",
        ],
        "tips": "Đọc kỹ câu 'bán 1/2 số cam VÀ 2 quả': khi tính ngược phải cộng thêm 2 trước rồi mới nhân đôi!",
        "example": {
            "question": "Bán 1/3 số gạo rồi bán tiếp 3/5 số gạo còn lại thì còn 24 kg. Tính số gạo ban đầu.",
            "solution": "24 kg ứng với: 1 − 3/5 = 2/5 (số gạo sau lần 1) → sau lần 1 còn 24 : 2/5 = 60 kg.\n60 kg ứng với: 1 − 1/3 = 2/3 (ban đầu) → ban đầu có 60 : 2/3 = 90 kg.",
        },
    },
    {
        "order": 9,
        "sha": "17316ee0c143",
        "id": "lt-cb-09-gia-thiet-tam",
        "title": "Cơ bản 9: Phương pháp giả thiết tạm (Toán vui & cổ)",
        "summary": "Luyện tập bài toán kinh điển vừa gà vừa chó, xe 2 bánh – 4 bánh, đố vui đúng – sai bằng phương pháp giả thiết tạm.",
        "formulas": [
            {"title": "Bước 1: Giả sử tất cả là loại A", "formula": "Tổng giả thiết = Tổng số × Giá trị mỗi A", "note": ""},
            {"title": "Bước 2: Tìm độ chênh lệch", "formula": "Chênh tổng = |Thực tế − Giả thiết|\nChênh 1 đối tượng = |Giá trị B − Giá trị A|", "note": ""},
            {"title": "Bước 3: Tìm số lượng loại B", "formula": "Số lượng B = Chênh tổng : Chênh 1 đối tượng", "note": ""},
        ],
        "steps": [
            "Giả sử toàn bộ số lượng đều thuộc 1 loại.",
            "So sánh tổng vừa tính với tổng thực tế để tìm phần thừa/thiếu.",
            "Chia phần thừa/thiếu cho độ chênh của mỗi đối tượng để tìm loại còn lại.",
        ],
        "tips": "Trong bài thi 'đúng +5 điểm, sai −2 điểm', độ chênh khi thay 1 câu đúng thành 1 câu sai là 5 − (−2) = 7 điểm.",
        "example": {
            "question": "Vừa gà vừa chó có 36 con, 100 chân. Tìm số gà và số chó.",
            "solution": "Giả sử cả 36 con là gà → 36 × 2 = 72 chân.\nThiếu: 100 − 72 = 28 chân. Số chó: 28 : (4 − 2) = 14 (con). Số gà: 36 − 14 = 22 (con).",
        },
    },
    {
        "order": 10,
        "sha": "4fc48f629a05",
        "id": "lt-cb-10-cong-viec-chung",
        "title": "Cơ bản 10: Bài toán công việc chung – việc riêng",
        "summary": "Quy ước cả công việc (hoặc đầy bể nước) là 1 đơn vị để giải các bài toán làm chung, vòi chảy vào – chảy ra.",
        "formulas": [
            {"title": "Năng suất trong 1 giờ (1 ngày)", "formula": "Làm riêng hết a giờ → 1 giờ làm được 1/a công việc", "note": ""},
            {"title": "Hai người làm chung", "formula": "1 giờ chung = 1/a + 1/b\nThời gian xong = 1 : (1/a + 1/b)", "note": ""},
            {"title": "Làm riêng từ làm chung", "formula": "1 giờ người 2 = 1/t(chung) − 1/t(người 1)", "note": ""},
        ],
        "steps": [
            "Coi cả công việc (hoặc đầy bể) là 1 đơn vị.",
            "Tính phần công việc mỗi người/vòi làm được trong 1 giờ.",
            "Nếu có người làm trước rồi nghỉ, trừ phần đã hoàn thành rồi mới chia tiếp.",
        ],
        "tips": "Tuyệt đối KHÔNG lấy trung bình cộng (a + b) : 2 để tính thời gian làm chung!",
        "example": {
            "question": "Hai người làm chung 8 giờ xong. Người thứ nhất làm riêng 12 giờ xong. Người thứ hai làm riêng hết mấy giờ?",
            "solution": "1 giờ cả hai làm: 1/8 công việc. 1 giờ người 1 làm: 1/12 công việc.\n1 giờ người 2 làm: 1/8 − 1/12 = 1/24 công việc → làm riêng hết 24 giờ.",
        },
    },
    {
        "order": 11,
        "sha": "34783563bcc4",
        "id": "lt-cb-11-hinh-hoc-tam-giac",
        "title": "Cơ bản 11: Hình học – Tỉ số diện tích tam giác",
        "summary": "Nắm vững phương pháp so sánh diện tích hai tam giác có chung chiều cao hoặc chung đáy để giải bài hình lớp 5.",
        "formulas": [
            {"title": "Diện tích tam giác", "formula": "S = (Đáy × Chiều cao) : 2", "note": ""},
            {"title": "Chung chiều cao", "formula": "S₁ / S₂ = Đáy₁ / Đáy₂", "note": "Tỉ số diện tích đúng bằng tỉ số hai đáy tương ứng."},
            {"title": "Chung đáy", "formula": "S₁ / S₂ = Cao₁ / Cao₂", "note": "Tỉ số diện tích đúng bằng tỉ số hai chiều cao."},
        ],
        "steps": [
            "Vẽ hình cẩn thận và đánh dấu rõ các tỉ lệ đoạn thẳng.",
            "Tìm các cặp tam giác có chung đỉnh và đáy thẳng hàng (chung chiều cao).",
            "Lập cầu nối tỉ số từ tam giác đã biết diện tích sang tam giác cần tìm.",
        ],
        "tips": "Đường trung tuyến (đi từ đỉnh tới trung điểm cạnh đối diện) chia tam giác thành 2 phần có diện tích BẰNG NHAU.",
        "example": {
            "question": "Tam giác ABC có M là trung điểm BC, N là trung điểm AM. Biết S(BMN) = 6 cm². Tính S(ABC).",
            "solution": "S(BMN) = 1/2 S(ABM) → S(ABM) = 12 cm².\nM là trung điểm BC nên S(ABC) = 2 × S(ABM) = 24 cm².",
        },
    },
    {
        "order": 12,
        "sha": "35a160739e87",
        "id": "lt-cb-12-chuyen-dong-deu",
        "title": "Cơ bản 12: Các bài toán về chuyển động đều",
        "summary": "Luyện trọn bộ 5 dạng cơ bản: một chuyển động, đuổi kịp nhau, ngược chiều gặp nhau, dòng nước và tàu qua cầu.",
        "formulas": [
            {"title": "3 công thức gốc", "formula": "s = v × t   |   v = s : t   |   t = s : v", "note": "Đồng nhất đơn vị km – giờ – km/giờ hoặc m – giây – m/giây."},
            {"title": "Ngược chiều (gặp nhau)", "formula": "t(gặp) = s : (v₁ + v₂)", "note": ""},
            {"title": "Cùng chiều (đuổi kịp)", "formula": "t(đuổi) = Khoảng cách : (v₁ − v₂)", "note": ""},
            {"title": "Dòng nước & Tàu qua cầu", "formula": "v(xuôi) = v(thực) + v(nước) | v(ngược) = v(thực) − v(nước)\nTàu qua cầu: s = L(tàu) + L(cầu)", "note": ""},
        ],
        "steps": [
            "Đổi đơn vị thời gian cho khớp đơn vị vận tốc (15 phút = 0,25 giờ; 20 phút = 1/3 giờ).",
            "Xác định đúng dạng: 1 xe, cùng chiều, ngược chiều, dòng nước hay qua cầu.",
            "Nếu hai xe xuất phát lệch giờ, tính quãng đường xe đi trước trước khi áp dụng công thức.",
        ],
        "tips": "Chú ý: 1 giờ 30 phút = 1,5 giờ (KHÔNG phải 1,3 giờ!).",
        "example": {
            "question": "Hai xe cách nhau 120 km đi ngược chiều với v₁ = 35 km/giờ, v₂ = 25 km/giờ. Sau bao lâu gặp nhau?",
            "solution": "Tổng vận tốc: 35 + 25 = 60 (km/giờ).\nThời gian gặp nhau: 120 : 60 = 2 (giờ).",
        },
    },
]


def fold_vi(text: str) -> str:
    s = unicodedata.normalize("NFC", text or "")
    s = s.replace("đ", "d").replace("Đ", "D")
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return s.lower()


NOISE_LINE_RE = re.compile(
    r"tailieumontoan\.com|điện\s*thoại\s*\(zalo\)|039\.373\.2038||||"
    r"^trang\s+\d+\s*/\s*\d+|^website\s*:",
    re.I,
)
PUA_RE = re.compile(r"[\uf000-\uf0ff]")

SOL_SECTION_RE = re.compile(
    r"^(?:HƯỚNG\s*DẪN\s*GIẢI(?:\s*CHI\s*TIẾT)?|LỜI\s*GIẢI\s*CHI\s*TIẾT|ĐÁP\s*ÁN(?:\s*CHI\s*TIẾT)?|BÀI\s*GIẢI\s*CHI\s*TIẾT)\s*[:.]?$",
    re.I,
)
PROB_SECTION_RE = re.compile(
    r"^(?:BÀI\s*TẬP\s*(?:TỰ\s*LUYỆN|ÁP\s*DỤNG|RÈN\s*LUYỆN)|Dạng\s*\d+\s*[:.]|Loại\s*\d+\s*[:.])",
    re.I,
)
SOL_START_RE = re.compile(
    r"^(?:Bài\s*giải|Lời\s*giải|Hướng\s*dẫn(?:\s*giải)?|Giải)\s*[:.]?\s*(.*)$",
    re.I,
)
BAI_RE = re.compile(r"^(Bài|Câu|Ví\s*dụ)\s*(\d+)\s*[:.)\-]?\s*(.*)$", re.I)


@dataclass
class PdfLine:
    page_idx: int
    y0: float
    y1: float
    x0: float
    x1: float
    text: str
    has_math: bool
    is_frag: bool


def strip_page_watermarks(pg: pymupdf.Page) -> list[pymupdf.Rect]:
    """Delete full-page background watermark images in memory and return non-watermark image rects."""
    content_img_rects: list[pymupdf.Rect] = []
    seen_xrefs: set[int] = set()
    for img in pg.get_images(full=True):
        xref = img[0]
        rects = pg.get_image_rects(xref)
        is_watermark = any(r.width > 430 and r.height > 620 for r in rects)
        if is_watermark:
            if xref not in seen_xrefs:
                seen_xrefs.add(xref)
                try:
                    pg.delete_image(xref)
                except Exception:
                    pass
        else:
            for r in rects:
                if r.width >= 16 and r.height >= 12:
                    content_img_rects.append(r)
    return content_img_rects


def extract_pdf_lines(doc: pymupdf.Document) -> tuple[list[PdfLine], dict[int, list[pymupdf.Rect]]]:
    lines: list[PdfLine] = []
    img_rects_by_page: dict[int, list[pymupdf.Rect]] = {}

    for pno, pg in enumerate(doc):
        content_rects = strip_page_watermarks(pg)
        img_rects_by_page[pno] = content_rects
        d = pg.get_text("dict")
        page_h = pg.rect.height

        for b in d.get("blocks", []):
            if b.get("type") != 0:
                continue
            for ln in b.get("lines", []):
                bbox = ln["bbox"]
                y0, y1 = bbox[1], bbox[3]
                x0, x1 = bbox[0], bbox[2]
                # Skip top/bottom margins containing page numbers
                if y0 < 28 or y0 > page_h - 36:
                    txt_chk = "".join(s.get("text", "") for s in ln.get("spans", [])).strip()
                    if re.fullmatch(r"\d{1,3}", txt_chk) or not txt_chk:
                        continue
                spans = ln.get("spans", [])
                txt = "".join(s.get("text", "") for s in spans)
                txt_clean = re.sub(r"\s+", " ", txt).strip()
                if not txt_clean:
                    continue
                if NOISE_LINE_RE.search(txt_clean):
                    continue
                if re.fullmatch(r"\d{1,3}", txt_clean) and (y0 < 40 or y0 > page_h - 50):
                    continue
                # Check if line has math font or PUA characters
                has_math = bool(PUA_RE.search(txt)) or any(
                    re.search(r"symbol|mt[\s\-_]?extra|cambria\s*math|wingdings", s.get("font", ""), re.I)
                    for s in spans
                )
                # Detect isolated vertical-fraction fragments (like bare "1", "2", "12", "ab")
                is_frag = bool(re.fullmatch(r"[0-9a-zA-Z]{1,4}", txt_clean)) and (x1 - x0) < 35
                # Check overlapping non-watermark image
                if not has_math:
                    for ir in content_rects:
                        if ir.y0 < y1 and ir.y1 > y0 and ir.height >= 16:
                            has_math = True
                            break
                lines.append(PdfLine(pno, y0, y1, x0, x1, txt_clean, has_math, is_frag))

    lines.sort(key=lambda l: (l.page_idx, round(l.y0, 1), l.x0))
    # Merge lines that sit on virtually the same baseline (same page, |y0 - prev.y0| < 4pt)
    merged: list[PdfLine] = []
    for ln in lines:
        if (
            merged
            and merged[-1].page_idx == ln.page_idx
            and abs(merged[-1].y0 - ln.y0) < 4.5
            and abs(merged[-1].y1 - ln.y1) < 10.0
            and ln.x0 >= merged[-1].x0 - 2
        ):
            prev = merged[-1]
            prev.text = (prev.text + " " + ln.text).strip()
            prev.y0 = min(prev.y0, ln.y0)
            prev.y1 = max(prev.y1, ln.y1)
            prev.x1 = max(prev.x1, ln.x1)
            prev.has_math = prev.has_math or ln.has_math
            prev.is_frag = False
        else:
            merged.append(ln)
    return merged, img_rects_by_page


def should_crop_lines(
    segment: list[PdfLine], img_rects_by_page: dict[int, list[pymupdf.Rect]]
) -> bool:
    if not segment:
        return False
    if any(l.has_math for l in segment):
        return True
    # If >= 2 consecutive isolated short fraction fragments or lone "=" / "x"
    frag_count = sum(1 for l in segment if l.is_frag)
    if frag_count >= 2:
        return True
    # Check if any non-watermark image sits inside the vertical band of a page span in this segment
    by_page: dict[int, tuple[float, float]] = {}
    for l in segment:
        if l.page_idx not in by_page:
            by_page[l.page_idx] = (l.y0, l.y1)
        else:
            lo, hi = by_page[l.page_idx]
            by_page[l.page_idx] = (min(lo, l.y0), max(hi, l.y1))
    for pno, (lo, hi) in by_page.items():
        for ir in img_rects_by_page.get(pno, []):
            if ir.y0 < hi + 12 and ir.y1 > lo - 12:
                return True
    return False


def render_segment_crops(
    doc: pymupdf.Document,
    segment: list[PdfLine],
    img_rects_by_page: dict[int, list[pymupdf.Rect]],
    crops_dir: Path,
    doc_id: str,
    prefix: str,
) -> list[str]:
    by_page: dict[int, tuple[float, float]] = {}
    for l in segment:
        if l.page_idx not in by_page:
            by_page[l.page_idx] = (l.y0, l.y1)
        else:
            lo, hi = by_page[l.page_idx]
            by_page[l.page_idx] = (min(lo, l.y0), max(hi, l.y1))
    # Expand vertical band to include any overlapping diagrams inside or slightly below/above
    tags: list[str] = []
    for pno in sorted(by_page.keys()):
        lo, hi = by_page[pno]
        pg = doc[pno]
        for ir in img_rects_by_page.get(pno, []):
            if ir.y0 < hi + 10 and ir.y1 > lo - 10:
                lo = min(lo, ir.y0)
                hi = max(hi, ir.y1)
        clip = pymupdf.Rect(
            max(16, 22),
            max(28, lo - 4),
            min(pg.rect.width - 16, pg.rect.width - 22),
            min(pg.rect.height - 32, hi + 5),
        )
        if clip.height < 12 or clip.width < 40:
            continue
        pix = pg.get_pixmap(dpi=125, clip=clip, alpha=False)
        im = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
        fname = f"{prefix}-p{pno+1}.webp"
        out_path = crops_dir / fname
        im.save(out_path, format="WEBP", quality=78, method=4)
        tags.append(
            f'<img src="./rendered/{doc_id}/crops/{fname}" alt="" '
            f'class="max-w-full rounded-xl border border-blue-100 bg-white my-1.5" loading="lazy" />'
        )
    return tags


def format_plain_html(segment: list[PdfLine], strip_leading_label: bool = False) -> str:
    rows: list[str] = []
    for idx, ln in enumerate(segment):
        t = ln.text
        if idx == 0 and strip_leading_label:
            t = re.sub(r"^(?:Bài|Câu|Ví\s*dụ)\s*\d+\s*[:.)\-]?\s*", "", t, flags=re.I).strip()
        if t:
            rows.append(htmllib.escape(t))
    return "<br />".join(rows).strip()


def segment_to_plain(segment: list[PdfLine]) -> str:
    cleaned = []
    for ln in segment:
        t = PUA_RE.sub(" ", ln.text)
        t = re.sub(r"\s+", " ", t).strip()
        if t:
            cleaned.append(t)
    return "\n".join(cleaned)


def parse_pdf_problems(lines: list[PdfLine]) -> list[dict[str, Any]]:
    """
    Parse problems (Bài N / Ví dụ N) with either inline 'Giải' or trailing
    'LỜI GIẢI CHI TIẾT' / 'HƯỚNG DẪN GIẢI CHI TIẾT' section matching.
    """
    items: list[dict[str, Any]] = []
    cur: dict[str, Any] | None = None
    in_sol_sec = False
    in_sol_for_cur = False
    section_id = 0

    def flush():
        nonlocal cur
        if cur and (cur["prob"] or cur["sol"]):
            items.append(cur)
        cur = None

    for ln in lines:
        txt = ln.text

        # Detect major solution section header
        if SOL_SECTION_RE.match(txt):
            flush()
            in_sol_sec = True
            in_sol_for_cur = False
            continue

        # Detect new Dạng / Bài tập section header
        if PROB_SECTION_RE.match(txt):
            flush()
            in_sol_sec = False
            in_sol_for_cur = False
            section_id += 1
            continue

        # Detect start of Bài N / Câu N / Ví dụ N
        bm = BAI_RE.match(txt)
        if bm and len(txt) < 320:
            kind_raw = bm.group(1).lower()
            kind = "vd" if "ví" in kind_raw else ("cau" if "câu" in kind_raw else "bai")
            num = int(bm.group(2))
            rest = (bm.group(3) or "").strip()
            # Avoid false matches like "Câu 1 trong bài thi..." (no separator and lowercase continuation)
            has_sep = bool(re.match(r"^(?:Bài|Câu|Ví\s*dụ)\s*\d+\s*[:.)\-]", txt, re.I))
            if not has_sep and not in_sol_sec and rest:
                continue
            if 1 <= num <= 250:
                flush()
                cur = {
                    "sec": section_id,
                    "kind": kind,
                    "num": num,
                    "in_sol_sec": in_sol_sec,
                    "prob": [] if in_sol_sec else [ln],
                    "sol": [ln] if in_sol_sec else [],
                }
                in_sol_for_cur = in_sol_sec
                continue

        if cur is None:
            continue

        # Detect inline start of solution
        if not in_sol_sec and not in_sol_for_cur and SOL_START_RE.match(txt):
            in_sol_for_cur = True
            cur["sol"].append(ln)
            continue

        # Also split if a problem had "Đáp số: ..." right before another unnumbered sentence? Wait: keep simple & clean
        if in_sol_for_cur:
            cur["sol"].append(ln)
        else:
            cur["prob"].append(ln)

    flush()

    # Separate problem entries vs solution-section entries, then pair by (sec, num) or by num
    merged: list[dict[str, Any]] = []
    waiting_by_key: dict[tuple[int, str, int], dict[str, Any]] = {}
    waiting_by_num: dict[tuple[str, int], dict[str, Any]] = {}

    for it in items:
        if it["in_sol_sec"]:
            k_exact = (it["sec"], it["kind"], it["num"])
            k_num = (it["kind"], it["num"])
            target = waiting_by_key.get(k_exact) or waiting_by_num.get(k_num)
            if target is not None:
                target["sol"] = it["sol"]
                waiting_by_key.pop((target["sec"], target["kind"], target["num"]), None)
                waiting_by_num.pop((target["kind"], target["num"]), None)
            continue
        merged.append(it)
        if not it["sol"]:
            waiting_by_key[(it["sec"], it["kind"], it["num"])] = it
            waiting_by_num[(it["kind"], it["num"])] = it

    # Prefer "bai"/"cau" practice problems when >= 12 exist
    practice_count = sum(1 for x in merged if x["kind"] in ("bai", "cau"))
    if practice_count >= 12:
        selected = [x for x in merged if x["kind"] in ("bai", "cau")]
    else:
        selected = merged

    # Filter out tiny empty stubs
    out = []
    for x in selected:
        plain_p = segment_to_plain(x["prob"])
        if len(plain_p) < 10:
            continue
        out.append(x)
    return out


def main() -> None:
    if not LUYEN_TAP_DIR.exists():
        raise SystemExit(f"Folder not found: {LUYEN_TAP_DIR}")

    # Discover all PDFs (strictly ignore .rar or other extensions)
    sha_to_path: dict[str, Path] = {}
    all_pdfs = sorted(LUYEN_TAP_DIR.rglob("*.pdf"))
    for p in all_pdfs:
        h = hashlib.sha256(p.read_bytes()).hexdigest()[:12]
        if h not in sha_to_path:
            sha_to_path[h] = p

    print(f"Scanned {len(all_pdfs)} PDFs in Luyện tập/ -> {len(sha_to_path)} unique PDFs (ignored non-PDF files).")

    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    search_idx = json.loads(SEARCH_PATH.read_text(encoding="utf-8"))
    topics_data = json.loads(TOPICS_PATH.read_text(encoding="utf-8"))

    # Mark all existing non-basic topics as level="advanced"
    for tid, entry in list(topics_data["topics"].items()):
        if tid.startswith("lt-cb-"):
            del topics_data["topics"][tid]
        else:
            entry["level"] = "advanced"

    # Remove old basic items idempotently
    catalog["groups"] = [g for g in catalog["groups"] if g["id"] != GROUP_ID]
    catalog["items"] = [it for it in catalog["items"] if not it["id"].startswith("lt-cb-")]
    search_idx = [s for s in search_idx if not s["id"].startswith("lt-cb-")]

    new_cat_items: list[dict[str, Any]] = []
    new_search_entries: list[dict[str, Any]] = []
    total_crop_bytes = 0
    total_crop_files = 0

    for meta in CANONICAL_TOPICS:
        sha = meta["sha"]
        doc_id = meta["id"]
        pdf_path = sha_to_path.get(sha)
        if pdf_path is None:
            raise SystemExit(f"Missing expected PDF with sha={sha} ({doc_id})")

        rel_posix = pdf_path.relative_to(WORKSPACE_ROOT).as_posix()
        rel_nfc = unicodedata.normalize("NFC", rel_posix)
        file_url = "/files/" + urllib.parse.quote(rel_nfc, safe="/")

        crops_dir = RENDERED_DIR / doc_id / "crops"
        if crops_dir.exists():
            shutil.rmtree(crops_dir)
        crops_dir.mkdir(parents=True, exist_ok=True)

        doc = pymupdf.open(pdf_path)
        page_count = len(doc)
        full_text = "\n".join(pg.get_text("text") for pg in doc)
        excerpt = re.sub(r"\s+", " ", PUA_RE.sub(" ", full_text)).strip()[:240]

        pdf_lines, img_rects_by_page = extract_pdf_lines(doc)
        raw_probs = parse_pdf_problems(pdf_lines)

        clean_probs: list[dict[str, Any]] = []
        for idx, rp in enumerate(raw_probs, start=1):
            p_seg = rp["prob"]
            s_seg = rp["sol"]
            p_plain = segment_to_plain(p_seg)
            s_plain = segment_to_plain(s_seg)

            if should_crop_lines(p_seg, img_rects_by_page):
                crop_tags = render_segment_crops(
                    doc, p_seg, img_rects_by_page, crops_dir, doc_id, f"b{idx}-p"
                )
                problem_html = "\n".join(crop_tags) if crop_tags else format_plain_html(p_seg, strip_leading_label=True)
            else:
                problem_html = format_plain_html(p_seg, strip_leading_label=True)

            solution_html = ""
            if s_seg:
                if should_crop_lines(s_seg, img_rects_by_page):
                    sol_tags = render_segment_crops(
                        doc, s_seg, img_rects_by_page, crops_dir, doc_id, f"b{idx}-s"
                    )
                    solution_html = "\n".join(sol_tags) if sol_tags else format_plain_html(s_seg, strip_leading_label=True)
                else:
                    solution_html = format_plain_html(s_seg, strip_leading_label=True)

            ans_display, expected_nums, ans_parts = extract_checkable_answer(s_plain)
            orig_prefix = "Ví dụ" if rp["kind"] == "vd" else ("Câu" if rp["kind"] == "cau" else "Bài")
            orig_lbl = f"{orig_prefix} {rp['num']}"
            entry_p: dict[str, Any] = {
                "number": idx,
                "originalLabel": orig_lbl,
                "problemHtml": problem_html,
                "solutionHtml": solution_html,
            }
            if ans_display and expected_nums and ans_parts:
                entry_p["answerDisplay"] = ans_display
                entry_p["expectedNumbers"] = expected_nums
                entry_p["answerParts"] = ans_parts
            clean_probs.append(entry_p)

        # Count crops size
        doc_crop_bytes = sum(f.stat().st_size for f in crops_dir.glob("*.webp"))
        doc_crop_cnt = len(list(crops_dir.glob("*.webp")))
        total_crop_bytes += doc_crop_bytes
        total_crop_files += doc_crop_cnt

        with_sol = sum(1 for p in clean_probs if p["solutionHtml"])
        with_auto = sum(1 for p in clean_probs if p.get("answerParts"))

        # Add to catalog
        new_cat_items.append(
            {
                "id": doc_id,
                "title": meta["title"],
                "fileName": pdf_path.name,
                "relativePath": rel_nfc,
                "fileUrl": file_url,
                "format": "pdf",
                "sizeBytes": pdf_path.stat().st_size,
                "sha256": hashlib.sha256(pdf_path.read_bytes()).hexdigest(),
                "groupId": GROUP_ID,
                "groupName": GROUP_NAME,
                "subject": "Toán",
                "schoolYear": None,
                "role": "chuyen_de",
                "renderMode": "pdf_native",
                "renderedHtmlUrl": None,
                "pageImages": [],
                "pageCount": page_count,
                "isScanned": False,
                "hasTextLayer": True,
                "excerpt": excerpt,
                "pairedDocIds": [],
                "duplicateOfId": None,
                "fallbackTargetId": None,
                "warnings": [],
            }
        )

        # Add to search index
        cleaned_full = re.sub(r"\s+", " ", PUA_RE.sub(" ", full_text)).strip()
        new_search_entries.append(
            {
                "id": doc_id,
                "titleFolded": fold_vi(f"{meta['title']} {GROUP_NAME} {pdf_path.parent.name}"),
                "text": cleaned_full[:2500],
                "textFolded": fold_vi(cleaned_full[:2500]),
            }
        )

        # Add to topics_content
        topics_data["topics"][doc_id] = {
            "id": doc_id,
            "order": meta["order"],
            "level": "basic",
            "title": meta["title"],
            "summary": meta["summary"],
            "formulas": meta["formulas"],
            "steps": meta["steps"],
            "tips": meta["tips"],
            "example": meta["example"],
            "problemCount": len(clean_probs),
            "solutionCount": with_sol,
            "autoCheckCount": with_auto,
            "problems": clean_probs,
        }

        print(
            f"CB {meta['order']:2d} | {doc_id:30s} | {len(clean_probs):3d} bài "
            f"({with_sol:3d} giải, {with_auto:3d} chấm tự động) | "
            f"{doc_crop_cnt:3d} crops ({doc_crop_bytes/1024/1024:.2f} MB)"
        )

    catalog["groups"].insert(
        0,
        {
            "id": GROUP_ID,
            "name": GROUP_NAME,
            "description": GROUP_DESC,
            "subject": "Toán",
            "count": len(new_cat_items),
        },
    )
    catalog["items"].extend(new_cat_items)
    search_idx.extend(new_search_entries)

    topics_data["totalTopics"] = len(topics_data["topics"])
    topics_data["totalProblems"] = sum(t["problemCount"] for t in topics_data["topics"].values())

    CATALOG_PATH.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    SEARCH_PATH.write_text(json.dumps(search_idx, ensure_ascii=False, indent=2), encoding="utf-8")
    TOPICS_PATH.write_text(json.dumps(topics_data, ensure_ascii=False, indent=2), encoding="utf-8")

    print(
        f"\nDONE! Added 12 basic topics ({sum(topics_data['topics'][m['id']]['problemCount'] for m in CANONICAL_TOPICS)} problems). "
        f"Total crops: {total_crop_files} files ({total_crop_bytes/1024/1024:.2f} MB)."
    )
    print(f"Totals -> catalog: {len(catalog['items'])} | search: {len(search_idx)} | topics: {topics_data['totalTopics']} ({topics_data['totalProblems']} problems)")


if __name__ == "__main__":
    main()
