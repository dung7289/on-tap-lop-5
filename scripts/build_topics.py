#!/usr/bin/env python3
"""
Build app/public/data/topics_content.json for all 22 Math topics:
- Structured "Công thức cần ghi nhớ" (summary, formulas, steps, tips, example)
- Individual separated problems ("Luyện từng bài 1") with paired solutions when available
"""
from __future__ import annotations

import html as htmllib
import json
import re
from pathlib import Path
from typing import Any

APP_DIR = Path(__file__).resolve().parent.parent
PUBLIC_DIR = APP_DIR / "public"
CATALOG_PATH = PUBLIC_DIR / "data" / "catalog.json"
OUT_PATH = PUBLIC_DIR / "data" / "topics_content.json"

TOPIC_GUIDES: dict[int, dict[str, Any]] = {
    1: {
        "summary": "Cấu tạo số tự nhiên, lập số từ các chữ số cho trước, đếm chữ số và tìm chữ số tận cùng.",
        "formulas": [
            {"title": "Cấu tạo thập phân", "formula": "ab = 10 × a + b\nabc = 100 × a + 10 × b + c", "note": "a khác 0; các chữ số từ 0 đến 9."},
            {"title": "Lập số có k chữ số khác nhau", "formula": "Nhân số cách chọn từng hàng (hàng cao nhất ≠ 0)", "note": "Ví dụ từ {0; 1; 2; 3} lập số 4 chữ số khác nhau: 3 × 3 × 2 × 1 = 18 số."},
            {"title": "Tổng các số lập từ n chữ số khác 0", "formula": "Mỗi chữ số xuất hiện ở mỗi hàng (n − 1)! lần", "note": "Với 3 chữ số a, b, c khác 0: mỗi chữ số xuất hiện 2 lần ở mỗi hàng → Tổng = 2 × (a+b+c) × 111."},
            {"title": "Đếm chữ số đánh số trang", "formula": "1–9: 9 chữ số | 10–99: 180 chữ số | 100–999: 2700 chữ số", "note": "Số trang có 3 chữ số = (tổng chữ số − 189) : 3."},
            {"title": "Chữ số tận cùng của tích giống nhau", "formula": "Lặp lại theo chu kì 4 (với đuôi 2, 3, 7, 8) hoặc chu kì 2 (đuôi 4, 9)", "note": "Đuôi 0, 1, 5, 6 lũy thừa nào cũng giữ nguyên tận cùng."},
        ],
        "steps": [
            "Xác định rõ đề hỏi lập số có 'khác nhau' hay 'được lặp lại', có chứa chữ số 0 không.",
            "Với bài cấu tạo số: tách theo hàng trăm, hàng chục, hàng đơn vị rồi rút gọn.",
            "Với bài chữ số tận cùng: tìm chu kì lặp lại rồi lấy số thừa số chia cho độ dài chu kì.",
        ],
        "tips": "Chữ số đứng đầu của một số có từ 2 chữ số trở lên luôn phải khác 0. Đừng quên trừ trường hợp số 0 đứng đầu!",
        "example": {
            "question": "Từ các chữ số 0; 1; 2; 3 lập được bao nhiêu số có 4 chữ số khác nhau?",
            "solution": "Hàng nghìn có 3 cách chọn (1, 2, 3).\nHàng trăm có 3 cách chọn (các chữ số còn lại gồm cả 0).\nHàng chục có 2 cách chọn; hàng đơn vị có 1 cách chọn.\nSố các số lập được: 3 × 3 × 2 × 1 = 18 (số).",
        },
    },
    2: {
        "summary": "Tìm số trung bình cộng, dạng bài nhiều hơn/ít hơn trung bình cộng và ứng dụng thực tế.",
        "formulas": [
            {"title": "Công thức cơ bản", "formula": "Trung bình cộng (TBC) = Tổng các số hạng : Số các số hạng", "note": ""},
            {"title": "Tìm tổng khi biết TBC", "formula": "Tổng = TBC × Số các số hạng", "note": ""},
            {"title": "Dãy số cách đều", "formula": "TBC = (Số đầu + Số cuối) : 2", "note": "Nếu có lẻ số hạng thì TBC đúng bằng số ở chính giữa."},
            {"title": "Nhiều hơn / ít hơn TBC", "formula": "Vẽ sơ đồ đoạn thẳng để tìm tổng phần của các số đã biết", "note": "Ví dụ: A hơn TBC cả 3 số là k → A = (Tổng 2 số còn lại + k × 3) : 2."},
        ],
        "steps": [
            "Luôn tính Tổng các số trước nếu bài cho biết TBC.",
            "Với bài có điều kiện 'hơn/kém TBC của tất cả các số': chia đoạn thẳng biểu thị phần hơn/kém cho số lượng số còn lại.",
            "Kiểm tra lại bằng cách cộng tất cả rồi chia xem có đúng TBC đề bài cho không.",
        ],
        "tips": "Khi thêm một số mới vào dãy để TBC tăng thêm a đơn vị, số mới đó phải lớn hơn TBC mới đúng bằng (a × số lượng số cũ) + TBC mới (hoặc lấy Tổng mới − Tổng cũ).",
        "example": {
            "question": "TBC của 3 số là 24. Biết TBC của số thứ nhất và số thứ hai là 20. Tìm số thứ ba.",
            "solution": "Tổng 3 số: 24 × 3 = 72.\nTổng 2 số đầu: 20 × 2 = 40.\nSố thứ ba là: 72 − 40 = 32.",
        },
    },
    3: {
        "summary": "So sánh phân số, tính nhanh dãy phân số theo quy luật và giải toán lời văn về phân số.",
        "formulas": [
            {"title": "Tính chất cơ bản", "formula": "a/b = (a × m)/(b × m) = (a : n)/(b : n)", "note": "Nhân hoặc chia cả tử và mẫu với cùng số khác 0."},
            {"title": "Phép tính phân số", "formula": "a/b × c/d = (a×c)/(b×d)  |  a/b : c/d = a/b × d/c", "note": "Cộng, trừ phải quy đồng cùng mẫu số trước."},
            {"title": "Tách hiệu hai phân số (tính nhanh)", "formula": "k / [n × (n + k)] = 1/n − 1/(n + k)", "note": "Ví dụ: 1/(1×2) + 1/(2×3) + ... + 1/(9×10) = 1 − 1/10 = 9/10."},
            {"title": "Phần bù / Phần hơn với 1", "formula": "Nếu 1 − A > 1 − B thì A < B", "note": "Rất hữu ích khi so sánh 2 phân số có hiệu (mẫu − tử) bằng nhau."},
        ],
        "steps": [
            "Rút gọn phân số về dạng tối giản trước khi tính toán.",
            "Với bài lời văn: luôn xác định rõ 'của cái gì' (tổng ban đầu hay số còn lại).",
            "Nếu tìm phân số còn lại sau nhiều lần bán/cho liên tiếp: dùng (1 − phân số lần 1) × (1 − phân số lần 2)...",
        ],
        "tips": "Chú ý phân biệt 'bán 1/2 số thóc còn lại' với 'bán 1/2 số thóc ban đầu' — đây là lỗi hay mất điểm nhất!",
        "example": {
            "question": "Tính nhanh: S = 1/(2×3) + 1/(3×4) + 1/(4×5).",
            "solution": "S = (1/2 − 1/3) + (1/3 − 1/4) + (1/4 − 1/5) = 1/2 − 1/5 = 3/10.",
        },
    },
    4: {
        "summary": "Tìm hai số khi biết hiệu và tỉ số của hai số đó (bao gồm cả dạng ẩn hiệu hoặc ẩn tỉ).",
        "formulas": [
            {"title": "Bước 1: Hiệu số phần bằng nhau", "formula": "Hiệu số phần = Số phần lớn − Số phần bé", "note": "Nếu tỉ số là a/b (a < b) thì hiệu số phần = b − a."},
            {"title": "Bước 2: Giá trị 1 phần", "formula": "Giá trị 1 phần = Hiệu hai số : Hiệu số phần", "note": ""},
            {"title": "Bước 3: Tìm hai số", "formula": "Số bé = Giá trị 1 phần × a\nSố lớn = Số bé + Hiệu (hoặc Giá trị 1 phần × b)", "note": ""},
        ],
        "steps": [
            "Đưa các đại lượng về cùng đơn vị rồi xác định Hiệu và Tỉ số.",
            "Vẽ sơ đồ đoạn thẳng biểu thị số phần bằng nhau của hai đại lượng.",
            "Với bài thêm/bớt cùng một số vào cả hai đại lượng: nhớ Hiệu không đổi!",
        ],
        "tips": "Nếu đề nói 'số lớn gấp 3 lần số bé' thì tỉ số là 3/1 → hiệu số phần = 3 − 1 = 2 (không phải 3).",
        "example": {
            "question": "Hiệu hai số là 24, số bé bằng 2/5 số lớn. Tìm hai số.",
            "solution": "Hiệu số phần: 5 − 2 = 3 (phần).\nSố bé: 24 : 3 × 2 = 16.\nSố lớn: 16 + 24 = 40.",
        },
    },
    5: {
        "summary": "Tìm hai số khi biết tổng và tỉ số của hai số đó (bao gồm cả dạng ẩn tổng hoặc chuyển qua lại giữ nguyên tổng).",
        "formulas": [
            {"title": "Bước 1: Tổng số phần bằng nhau", "formula": "Tổng số phần = a + b", "note": "Khi tỉ số hai số là a/b."},
            {"title": "Bước 2: Giá trị 1 phần", "formula": "Giá trị 1 phần = Tổng hai số : Tổng số phần", "note": ""},
            {"title": "Bước 3: Tìm hai số", "formula": "Số bé = Giá trị 1 phần × a\nSố lớn = Tổng − Số bé", "note": ""},
            {"title": "Dạng cho nhận giữa 2 bạn", "formula": "Tổng số không đổi → quy tỉ số về cùng mẫu tổng", "note": "Số A/Tổng lúc đầu và lúc sau so sánh để tìm 1 phần."},
        ],
        "steps": [
            "Xác định đúng Tổng (nếu đề cho chu vi hình chữ nhật → nhớ tính Nửa chu vi = Chu vi : 2).",
            "Tìm tỉ số của hai số, quy đồng về cùng số phần nguyên.",
            "Vẽ sơ đồ, tìm giá trị 1 phần rồi suy ra từng số.",
        ],
        "tips": "Bài cho chu vi hình chữ nhật và tỉ số dài/rộng: tuyệt đối đừng lấy cả Chu vi chia tổng số phần mà phải lấy Nửa chu vi!",
        "example": {
            "question": "Tổng hai số là 45, tỉ số là 2/3. Tìm hai số.",
            "solution": "Tổng số phần: 2 + 3 = 5 (phần).\nSố bé: 45 : 5 × 2 = 18.\nSố lớn: 45 − 18 = 27.",
        },
    },
    6: {
        "summary": "Tìm hai số khi biết hiệu, các bài toán thêm bớt giữ nguyên hiệu và phương pháp khử.",
        "formulas": [
            {"title": "Khái niệm cơ bản", "formula": "Số lớn − Số bé = Hiệu", "note": "Nếu cùng thêm hoặc cùng bớt cả hai số đi k đơn vị thì hiệu không đổi."},
            {"title": "Thay đổi số bị trừ / số trừ", "formula": "Tăng SBT thêm a → Hiệu tăng a\nTăng ST thêm b → Hiệu giảm b", "note": "Ngược lại: giảm SBT thì hiệu giảm, giảm ST thì hiệu tăng."},
            {"title": "Phương pháp khử (hai vế)", "formula": "Nhân cả 2 phương trình để cùng hệ số một đại lượng rồi trừ vế với vế", "note": "Rất hay dùng trong bài mua 2 loại vở, bút, bóng."},
        ],
        "steps": [
            "Tóm tắt bài toán theo từng dữ kiện rõ ràng.",
            "Xác định xem đại lượng nào không đổi khi thay đổi điều kiện.",
            "Khử bớt đại lượng giống nhau để tìm giá trị 1 đơn vị.",
        ],
        "tips": "Kiểm tra lại đáp số bằng cách thay ngược vào cả hai điều kiện của đề bài.",
        "example": {
            "question": "Mua 2 bóng và 3 bút hết 108 000đ. Mua 3 bóng và 4 bút hết 159 000đ. Tìm giá 1 bóng.",
            "solution": "Nhân điều kiện 1 với 4: 8 bóng + 12 bút = 432 000đ.\nNhân điều kiện 2 với 3: 9 bóng + 12 bút = 477 000đ.\nGiá 1 quả bóng: 477 000 − 432 000 = 45 000đ.",
        },
    },
    7: {
        "summary": "Tìm hai số khi biết tổng và hiệu của hai số đó, cùng các bài toán ẩn tổng hoặc ẩn hiệu.",
        "formulas": [
            {"title": "Tìm số lớn", "formula": "Số lớn = (Tổng + Hiệu) : 2", "note": ""},
            {"title": "Tìm số bé", "formula": "Số bé = (Tổng − Hiệu) : 2", "note": "Hoặc Số bé = Tổng − Số lớn."},
            {"title": "Hiệu của 2 số chẵn/lẻ liên tiếp", "formula": "Hiệu = 2 × (Số khoảng cách)", "note": "Giữa 2 số lẻ liên tiếp có k số chẵn → Hiệu = 2 × k."},
        ],
        "steps": [
            "Đưa về đúng Tổng và Hiệu (nhớ chia đôi nếu đề cho Chu vi).",
            "Áp dụng công thức tìm Số lớn hoặc Số bé trước, rồi suy ra số còn lại.",
            "Thử lại: Số lớn + Số bé = Tổng và Số lớn − Số bé = Hiệu.",
        ],
        "tips": "Khi đề nói 'chuyển a đơn vị từ kho 1 sang kho 2 thì hai kho bằng nhau', tức là lúc đầu kho 1 hơn kho 2 là 2 × a (không phải a!).",
        "example": {
            "question": "Tổng hai số là 86, hiệu hai số là 14. Tìm hai số đó.",
            "solution": "Số lớn: (86 + 14) : 2 = 50.\nSố bé: (86 − 14) : 2 = 36.",
        },
    },
    8: {
        "summary": "Phương pháp tính ngược từ cuối để giải các bài toán có nhiều bước cho, nhận, mua bán liên tiếp.",
        "formulas": [
            {"title": "Quy tắc đảo ngược phép tính", "formula": "Cộng (+) ⇄ Trừ (−)   |   Nhân (×) ⇄ Chia (:)", "note": "Bước nào làm cuối cùng thì đảo ngược đầu tiên."},
            {"title": "Bán phân số a/b phần còn lại", "formula": "Phần còn lại = 1 − a/b\nSố trước đó = Số còn lại : (1 − a/b)", "note": "Nếu còn dư thêm k đơn vị thì cộng k trước rồi mới chia."},
        ],
        "steps": [
            "Ghi lại chuỗi các thao tác từ lúc đầu đến lúc cuối theo chiều xuôi.",
            "Bắt đầu từ kết quả cuối cùng, làm ngược từng bước về ban đầu.",
            "Luôn thử lại theo chiều xuôi từ đáp số vừa tìm được.",
        ],
        "tips": "Rất cẩn thận với cụm từ 'bán 1/2 số cam và 2 quả' → khi tính ngược phải (+ 2 quả) trước rồi mới (× 2)!",
        "example": {
            "question": "An bán 1/3 số cam rồi còn lại 24 quả. Hỏi lúc đầu An có bao nhiêu quả cam?",
            "solution": "24 quả ứng với: 1 − 1/3 = 2/3 (số cam).\nLúc đầu có: 24 : 2/3 = 36 (quả cam).",
        },
    },
    9: {
        "summary": "Giải bài toán tỉ lệ thuận, tỉ lệ nghịch bằng phương pháp rút về đơn vị hoặc tìm tỉ số.",
        "formulas": [
            {"title": "Tỉ lệ thuận", "formula": "Đại lượng A tăng k lần → Đại lượng B tăng k lần", "note": "Ví dụ: số giờ làm tăng → số sản phẩm làm được tăng."},
            {"title": "Tỉ lệ nghịch", "formula": "Đại lượng A tăng k lần → Đại lượng B giảm k lần", "note": "Ví dụ: số người tăng → thời gian hoàn thành giảm (Tổng công = Người × Ngày không đổi)."},
            {"title": "Bài toán tỉ lệ kép (3 đại lượng)", "formula": "Cố định 1 đại lượng, quy đổi từng cặp một (hoặc tính 1 người × 1 giờ)", "note": ""},
        ],
        "steps": [
            "Xác định rõ hai đại lượng đang tỉ lệ thuận hay tỉ lệ nghịch.",
            "Chọn cách dễ nhất: rút về đơn vị (tìm giá trị ứng với 1) hoặc lập tỉ số.",
            "Kiểm tra tính hợp lý thực tế (nhiều người hơn thì số ngày phải ít hơn).",
        ],
        "tips": "Đừng máy móc nhân chéo! Luôn đọc kỹ xem mối quan hệ là cùng tăng hay một tăng – một giảm.",
        "example": {
            "question": "6 người làm xong một đoạn đường mất 4 ngày. Hỏi 8 người làm xong mất mấy ngày?",
            "solution": "Tổng số công: 6 × 4 = 24 (công).\n8 người làm xong trong: 24 : 8 = 3 (ngày).",
        },
    },
    10: {
        "summary": "Vận dụng dấu hiệu chia hết cho 2, 3, 4, 5, 8, 9, 11 và tính chất phép chia có dư.",
        "formulas": [
            {"title": "Chia hết cho 2, 5, 10", "formula": "⋮ 2: tận cùng 0, 2, 4, 6, 8 | ⋮ 5: tận cùng 0, 5 | ⋮ 10: tận cùng 0", "note": ""},
            {"title": "Chia hết cho 3, 9", "formula": "Tổng các chữ số chia hết cho 3 (hoặc 9)", "note": "Số dư khi chia cho 3 hoặc 9 bằng số dư của tổng chữ số."},
            {"title": "Chia hết cho 4, 25", "formula": "Hai chữ số tận cùng tạo thành số chia hết cho 4 (hoặc 25)", "note": ""},
            {"title": "Phép chia có dư", "formula": "a = b × q + r   (0 ≤ r < b)", "note": "Số dư lớn nhất có thể là (b − 1)."},
        ],
        "steps": [
            "Luôn xét dấu hiệu chia hết theo chữ số tận cùng (2, 5, 4) trước để thu hẹp nhanh.",
            "Sau đó mới xét dấu hiệu tổng các chữ số (3, 9).",
            "Với bài chia có dư: tìm số dư tối đa hoặc dùng phương pháp cộng/trừ thêm để chia hết.",
        ],
        "tips": "Số chia hết cho cả 2, 3 và 5 thì tận cùng là 0 và tổng các chữ số chia hết cho 3 (tức chia hết cho 30).",
        "example": {
            "question": "Tìm x, y để 5x2y chia hết cho 2, 5 và 9.",
            "solution": "Chia hết cho 2 và 5 → y = 0.\nChia hết cho 9 → 5 + x + 2 + 0 = 7 + x chia hết cho 9 → x = 2.\nSố cần tìm là 5220.",
        },
    },
    11: {
        "summary": "Ba dạng toán tỉ số phần trăm cơ bản và các bài toán tăng giảm, lãi lỗ, pha trộn dung dịch.",
        "formulas": [
            {"title": "Dạng 1: Tìm tỉ số % của a và b", "formula": "a : b × 100%", "note": "Ví dụ: 15 là bao nhiêu % của 60 → 15 : 60 × 100% = 25%."},
            {"title": "Dạng 2: Tìm x% của số A", "formula": "A × x% = A × x : 100", "note": ""},
            {"title": "Dạng 3: Biết x% của A là B, tìm A", "formula": "A = B : x% = B × 100 : x", "note": ""},
            {"title": "Lãi / lỗ & Giảm giá", "formula": "Giá bán = Giá gốc × (100% + % lãi)\nGiá sau giảm = Giá cũ × (100% − % giảm)", "note": "Luôn xác định % tính trên giá gốc hay giá bán!"},
        ],
        "steps": [
            "Xác định đúng đại lượng làm gốc 100% (thường đứng sau chữ 'so với', 'của').",
            "Áp dụng đúng 1 trong 3 dạng công thức cơ bản.",
            "Với bài hạt tươi – hạt khô hoặc nước biển: tìm lượng 'chất khô / muối' không đổi!",
        ],
        "tips": "Giảm 20% rồi tăng 20% KHÔNG quay về giá cũ: 100% × 0,8 × 1,2 = 96% (giảm 4%).",
        "example": {
            "question": "Một món hàng giá 200 000đ được giảm giá 15%. Hỏi giá bán mới là bao nhiêu?",
            "solution": "Tỉ số % giá mới: 100% − 15% = 85%.\nGiá bán mới: 200 000 × 85% = 170 000 (đồng).",
        },
    },
    12: {
        "summary": "Tính giá trị biểu thức, tính nhanh nhờ tính chất giao hoán, kết hợp, phân phối và đặt nhân tử chung.",
        "formulas": [
            {"title": "Tính chất phân phối", "formula": "a × b + a × c = a × (b + c)\na × b − a × c = a × (b − c)", "note": "Dùng để nhóm số tròn chục, tròn trăm, tròn nghìn."},
            {"title": "Nhân/chia đặc biệt", "formula": "× 0,5 = : 2  |  × 0,25 = : 4  |  × 0,125 = : 8", "note": "2 × 5 = 10; 4 × 25 = 100; 8 × 125 = 1000."},
            {"title": "Biểu thức phân số có tử = 0", "formula": "Nếu tử số chứa thừa số (a − a) = 0 thì cả tích bằng 0", "note": "Luôn liếc nhanh các nhân tử dễ triệt tiêu trước khi nhân!"},
        ],
        "steps": [
            "Thực hiện trong ngoặc trước → nhân chia → cộng trừ.",
            "Tìm các cặp số cộng/nhân ra tròn chục, tròn trăm hoặc các thừa số giống nhau để đặt ra ngoài.",
            "Với biểu thức phân số cồng kềnh, tính riêng Tử số và Mẫu số cho gọn.",
        ],
        "tips": "Khi thấy 2017 × 2018 và 2016 × 2018, đừng nhân ra mà hãy nhóm thành (2017 − 2016) × 2018 = 2018.",
        "example": {
            "question": "Tính nhanh: 12,5 × 4,8 + 12,5 × 3,2.",
            "solution": "= 12,5 × (4,8 + 3,2) = 12,5 × 8 = 100.",
        },
    },
    13: {
        "summary": "Nhận biết quy luật dãy số, tìm số hạng thứ n, đếm số lượng số hạng và tính tổng dãy số cách đều.",
        "formulas": [
            {"title": "Số số hạng (dãy cách đều d)", "formula": "Số số hạng = (Số cuối − Số đầu) : Khoảng cách + 1", "note": ""},
            {"title": "Tổng dãy số cách đều", "formula": "Tổng = (Số đầu + Số cuối) × Số số hạng : 2", "note": ""},
            {"title": "Tìm số hạng thứ n", "formula": "Số thứ n = Số đầu + (n − 1) × Khoảng cách", "note": ""},
            {"title": "Dãy quy luật khác", "formula": "Xét hiệu liên tiếp, tỉ số liên tiếp, hoặc Fibonacci (cộng 2 số trước)", "note": ""},
        ],
        "steps": [
            "Tính hiệu giữa các số hạng liền kề để kiểm tra xem dãy có cách đều không.",
            "Nếu không cách đều: xem xét hiệu của hiệu, tổng 2–3 số trước, hoặc tích n × (n + 1).",
            "Thay thử lại công thức với số thứ 1, thứ 2, thứ 3 trước khi tính số lớn.",
        ],
        "tips": "Dãy số có n số hạng thì chỉ có (n − 1) khoảng cách — rất dễ quên trừ 1 hoặc cộng 1!",
        "example": {
            "question": "Tìm số hạng thứ 18 của dãy số: 3, 10, 17, 24, ...",
            "solution": "Khoảng cách là: 10 − 3 = 7.\nSố hạng thứ 18 là: 3 + (18 − 1) × 7 = 122.",
        },
    },
    14: {
        "summary": "Cấu tạo số thập phân, dịch dấu phẩy khi nhân/chia với 10, 100, 1000 và các phép tính số thập phân.",
        "formulas": [
            {"title": "Hàng của số thập phân", "formula": "..., chục, đơn vị , phần mười (1/10), phần trăm (1/100), phần nghìn (1/1000)", "note": ""},
            {"title": "Dịch dấu phẩy sang phải (tăng 10 lần)", "formula": "B = 10 × A  →  B − A = 9 × A", "note": "Dịch sang phải 2 chữ số: tăng 100 lần (B − A = 99 × A)."},
            {"title": "Dịch dấu phẩy sang trái (giảm 10 lần)", "formula": "A = 10 × B  →  A − B = 9 × B", "note": "Dịch sang trái 2 chữ số: giảm 100 lần."},
            {"title": "Đổi đơn vị đo thông dụng", "formula": "1 tấn = 1000 kg | 1 m² = 100 dm² | 1 m³ = 1000 dm³ (lít)", "note": ""},
        ],
        "steps": [
            "Đọc kỹ đề: dịch dấu phẩy sang PHẢI là tăng gấp 10, 100... lần; sang TRÁI là giảm 10, 100... lần.",
            "Chuyển bài toán về dạng Tổng – Tỉ hoặc Hiệu – Tỉ.",
            "Kiểm tra lại vị trí dấu phẩy khi cộng, trừ, nhân, chia.",
        ],
        "tips": "Khi cộng/trừ số thập phân luôn đặt các dấu phẩy thẳng cột nhau; khi chia thì đếm số chữ số phần thập phân của số chia để dịch dấu phẩy cả 2 bên.",
        "example": {
            "question": "Nếu dịch dấu phẩy của số A sang phải 1 chữ số ta được số B hơn A là 19,8. Tìm A.",
            "solution": "B = 10 × A nên B − A = 9 × A = 19,8.\nSuy ra A = 19,8 : 9 = 2,2.",
        },
    },
    15: {
        "summary": "Toàn bộ công thức chu vi, diện tích hình phẳng và diện tích xung quanh/toàn phần, thể tích hình khối.",
        "formulas": [
            {"title": "Tam giác & Hình thang", "formula": "S(tam giác) = (đáy × cao) : 2\nS(hình thang) = (đáy lớn + đáy bé) × cao : 2", "note": "Hai tam giác chung chiều cao: tỉ số diện tích = tỉ số đáy."},
            {"title": "Hình tròn (π ≈ 3,14)", "formula": "C = d × 3,14 = r × 2 × 3,14\nS = r × r × 3,14", "note": "Bán kính tăng k lần → diện tích tăng k × k lần."},
            {"title": "Hình hộp chữ nhật (a, b, c)", "formula": "S(xq) = (a + b) × 2 × c  |  S(tp) = S(xq) + 2 × a × b\nV = a × b × c", "note": "Nếu chỉ sơn trần và 4 bức tường → cộng 1 mặt đáy!"},
            {"title": "Hình lập phương cạnh a", "formula": "S(xq) = a × a × 4  |  S(tp) = a × a × 6  |  V = a × a × a", "note": "1 dm³ = 1 lít."},
        ],
        "steps": [
            "Luôn đổi tất cả kích thước về cùng một đơn vị đo trước khi tính.",
            "Vẽ hình, ký hiệu các tam giác chung đáy/chung chiều cao để so sánh diện tích.",
            "Với bài diện tích phần tô đậm: lấy diện tích hình lớn trừ diện tích các hình trắng.",
        ],
        "tips": "Nhớ kiểm tra kỹ đề hỏi 'tính cả nắp hay không nắp', đơn vị kết quả là cm² (diện tích) hay cm³ (thể tích)!",
        "example": {
            "question": "Hình vuông cạnh 10 cm chứa 4 góc phần tư hình tròn ở 4 góc. Tính diện tích phần còn lại.",
            "solution": "S(hình vuông) = 10 × 10 = 100 (cm²).\n4 góc ghép thành 1 hình tròn r = 5 cm: S(tròn) = 5 × 5 × 3,14 = 78,5 (cm²).\nPhần còn lại: 100 − 78,5 = 21,5 (cm²).",
        },
    },
    16: {
        "summary": "Công thức chuyển động đều, hai xe gặp nhau, đuổi kịp nhau, ca nô xuôi/ngược dòng và tàu qua cầu.",
        "formulas": [
            {"title": "3 công thức gốc", "formula": "s = v × t   |   v = s : t   |   t = s : v", "note": "Đơn vị phải tương ứng (km, giờ, km/giờ hoặc m, phút, m/phút)."},
            {"title": "Chuyển động ngược chiều (gặp nhau)", "formula": "t(gặp) = s : (v1 + v2)", "note": ""},
            {"title": "Chuyển động cùng chiều (đuổi kịp)", "formula": "t(đuổi kịp) = Khoảng cách : (v1 − v2)", "note": ""},
            {"title": "Ca nô trên dòng nước", "formula": "v(xuôi) = v(thực) + v(nước)  |  v(ngược) = v(thực) − v(nước)\nv(nước) = (v(xuôi) − v(ngược)) : 2", "note": ""},
        ],
        "steps": [
            "Đổi đơn vị thời gian cho khớp vận tốc (15 phút = 0,25 giờ; 30 phút = 0,5 giờ; 1 giờ 30 phút = 1,5 giờ).",
            "Trên cùng quãng đường: vận tốc và thời gian là hai đại lượng tỉ lệ nghịch.",
            "Tàu dài L đi qua cầu dài C: quãng đường tàu đi = L + C.",
        ],
        "tips": "Lỗi phổ biến: đổi '2 giờ 15 phút' thành 2,15 giờ (SAI) → phải là 2 + 15/60 = 2,25 giờ!",
        "example": {
            "question": "Ca nô xuôi dòng với vận tốc 27 km/giờ, ngược dòng 21,6 km/giờ. Tìm vận tốc dòng nước.",
            "solution": "Vận tốc dòng nước: (27 − 21,6) : 2 = 2,7 (km/giờ).",
        },
    },
    17: {
        "summary": "Bài toán trồng cây trên đoạn đường thẳng (cả hai đầu, một đầu, không đầu) và đường khép kín.",
        "formulas": [
            {"title": "Cả 2 đầu đều trồng cây", "formula": "Số cây = Số khoảng cách + 1", "note": "Số khoảng cách = Chiều dài : Khoảng cách giữa 2 cây."},
            {"title": "Chỉ trồng 1 đầu đường", "formula": "Số cây = Số khoảng cách", "note": ""},
            {"title": "Cả 2 đầu không trồng cây", "formula": "Số cây = Số khoảng cách − 1", "note": ""},
            {"title": "Đường khép kín (hình tròn, chữ nhật)", "formula": "Số cây = Chu vi : Khoảng cách", "note": "Số cây đúng bằng số khoảng cách."},
        ],
        "steps": [
            "Đọc kỹ xem trồng 1 bên đường hay cả 2 bên đường.",
            "Xác định dạng: hai đầu có cây / một đầu / không đầu / đường khép kín.",
            "Tìm số khoảng cách trước rồi mới cộng/trừ 1 để ra số cây.",
        ],
        "tips": "Đừng quên nhân 2 nếu đề nói 'trồng cây ở CẢ HAI BÊN đoạn đường'!",
        "example": {
            "question": "Đoạn đường dài 100 m, cứ 5 m trồng 1 cây ở hai bên đường (cả hai đầu đều có cây). Tính số cây.",
            "solution": "Số khoảng cách 1 bên: 100 : 5 = 20.\nSố cây 1 bên: 20 + 1 = 21 (cây).\nSố cây cả 2 bên: 21 × 2 = 42 (cây).",
        },
    },
    18: {
        "summary": "Giải bài toán tính tuổi dựa vào tính chất cốt lõi: hiệu số tuổi giữa hai người không bao giờ thay đổi.",
        "formulas": [
            {"title": "Tính chất vàng", "formula": "Hiệu số tuổi luôn không đổi theo thời gian", "note": "Mỗi năm mỗi người đều tăng thêm đúng 1 tuổi."},
            {"title": "Đưa về Hiệu – Tỉ hoặc Tổng – Tỉ", "formula": "So sánh tổng/tỉ tuổi ở các mốc thời gian khác nhau", "note": "Từ 'trước đây k năm' đến 'hiện nay': tổng tuổi 2 người tăng 2 × k."},
            {"title": "1 năm = 12 tháng", "formula": "Tuổi ông bao nhiêu năm = tuổi cháu bấy nhiêu tháng → Tuổi ông = 12 × tuổi cháu", "note": ""},
        ],
        "steps": [
            "Tìm hiệu số tuổi (nếu biết) hoặc quy về cùng một thời điểm.",
            "Vẽ sơ đồ đoạn thẳng cho từng mốc thời gian.",
            "Thử lại kết quả ở cả hai mốc thời gian của đề bài.",
        ],
        "tips": "Khi hỏi 'cách đây 5 năm tổng tuổi 2 mẹ con là 40', thì tổng tuổi HIỆN NAY là 40 + 5 + 5 = 50 (cộng 10 chứ không phải cộng 5!).",
        "example": {
            "question": "Hiện nay mẹ hơn con 28 tuổi và tuổi mẹ gấp 5 lần tuổi con. Tìm tuổi con hiện nay.",
            "solution": "Hiệu số phần: 5 − 1 = 4 (phần).\nTuổi con hiện nay: 28 : 4 = 7 (tuổi).",
        },
    },
    19: {
        "summary": "Bài toán làm chung công việc và hai vòi nước cùng chảy vào bể bằng cách quy ước công việc là 1 đơn vị.",
        "formulas": [
            {"title": "Năng suất trong 1 giờ (1 ngày)", "formula": "Làm riêng hết a giờ → 1 giờ làm được 1/a công việc", "note": ""},
            {"title": "Làm chung cả 2 (hoặc 3) người", "formula": "1 giờ làm chung = 1/a + 1/b (+ 1/c)\nThời gian hoàn thành = 1 : (1/a + 1/b)", "note": ""},
            {"title": "Vòi chảy vào và vòi tháo ra", "formula": "1 giờ lượng nước tăng = 1/a − 1/b", "note": ""},
        ],
        "steps": [
            "Quy ước cả công việc (hoặc đầy bể) là 1 đơn vị.",
            "Tính phần công việc mỗi người/vòi làm được trong 1 đơn vị thời gian.",
            "Nếu có người làm trước rồi nghỉ: trừ phần đã làm trước rồi mới chia phần còn lại.",
        ],
        "tips": "Cẩn thận: không lấy trung bình cộng thời gian (a + b) : 2! Phải cộng năng suất 1/a + 1/b trước rồi lấy 1 chia lại.",
        "example": {
            "question": "Người 1 làm xong trong 4 giờ, người 2 xong trong 6 giờ, người 3 xong trong 12 giờ. Làm chung bao lâu xong?",
            "solution": "Trong 1 giờ cả 3 người làm được: 1/4 + 1/6 + 1/12 = 6/12 = 1/2 (công việc).\nThời gian làm chung: 1 : 1/2 = 2 (giờ).",
        },
    },
    20: {
        "summary": "Phương pháp giả thiết tạm dùng cho bài toán có hai đối tượng khác nhau (gà – chó, xe 2 bánh – 4 bánh, câu đúng – câu sai).",
        "formulas": [
            {"title": "Bước 1: Giả sử tất cả là loại A", "formula": "Tổng giả thiết = Tổng số con × Số chân loại A", "note": ""},
            {"title": "Bước 2: Tìm độ chênh lệch", "formula": "Tổng chênh lệch = |Tổng thực tế − Tổng giả thiết|\nHiệu 1 đối tượng = |Chân B − Chân A|", "note": ""},
            {"title": "Bước 3: Tìm số lượng loại B", "formula": "Số lượng B = Tổng chênh lệch : Hiệu 1 đối tượng", "note": "Thường chọn giả sử loại dễ tính (hoặc loại đề không hỏi để ra ngay loại cần tìm)."},
        ],
        "steps": [
            "Giả sử toàn bộ số lượng đều là một loại duy nhất.",
            "So sánh tổng thu được với tổng thực tế của đề bài.",
            "Lấy phần chênh lệch chia cho phần chênh của mỗi đối tượng để tìm số đối tượng loại còn lại.",
        ],
        "tips": "Trong bài thi trắc nghiệm 'đúng +2 điểm, sai −1 điểm', độ chênh khi thay 1 câu đúng bằng 1 câu sai là 2 − (−1) = 3 điểm (không phải 1 điểm!).",
        "example": {
            "question": "Vừa gà vừa chó có 36 con, 100 chân. Hỏi có bao nhiêu con chó?",
            "solution": "Giả sử cả 36 con đều là gà → 36 × 2 = 72 (chân).\nThiếu: 100 − 72 = 28 (chân).\nMỗi con chó hơn gà: 4 − 2 = 2 (chân).\nSố chó: 28 : 2 = 14 (con).",
        },
    },
    21: {
        "summary": "Suy luận logic, lập bảng loại trừ, nguyên lý Dirichlet (chắc chắn lấy được) và bài toán cân/chia đồ vật.",
        "formulas": [
            {"title": "Nguyên lý Dirichlet (lấy ít nhất để chắc chắn)", "formula": "Xét trường hợp XẤU NHẤT trước, rồi cộng thêm 1", "note": "Ví dụ: 3 màu tất muốn chắc chắn 2 chiếc cùng màu → lấy 3 + 1 = 4 chiếc."},
            {"title": "Bảng loại trừ", "formula": "Lập bảng hàng – cột, đánh dấu ✓ (đúng) và ✗ (sai) theo từng dữ kiện", "note": "Mỗi hàng và mỗi cột chỉ có duy nhất 1 dấu ✓."},
            {"title": "Thử phản chứng", "formula": "Giả sử 1 câu nói là đúng/sai, xem có mâu thuẫn dữ kiện không", "note": ""},
        ],
        "steps": [
            "Tóm tắt các dữ kiện chắc chắn nhất trước (ví dụ: 'A không mặc áo đỏ').",
            "Lập bảng hoặc xét trường hợp xấu nhất khi gặp chữ 'chắc chắn nhất', 'ít nhất'.",
            "Đọc lại toàn bộ đề để kiểm tra phương án tìm được không vi phạm dữ kiện nào.",
        ],
        "tips": "Với bài 'lấy ít nhất bao nhiêu viên bi để chắc chắn có 1 viên màu đỏ', phải lấy hết TẤT CẢ các bi màu khác rồi + 1.",
        "example": {
            "question": "Trong hộp có 5 bi đỏ, 4 bi xanh, 3 bi vàng. Phải lấy ít nhất mấy viên để chắc chắn có 2 viên cùng màu?",
            "solution": "Trường hợp xấu nhất lấy 3 viên khác màu nhau (1 đỏ, 1 xanh, 1 vàng).\nLấy thêm 1 viên nữa chắc chắn trùng 1 trong 3 màu → cần ít nhất 3 + 1 = 4 (viên).",
        },
    },
    22: {
        "summary": "Hệ thống chuyên sâu 36+ bài tập chọn lọc về Tỉ số phần trăm từ cơ bản đến nâng cao thi vào lớp 6 CLC.",
        "formulas": [
            {"title": "Tìm tỉ số phần trăm của a và b", "formula": "a : b × 100%", "note": ""},
            {"title": "Tìm x% của A", "formula": "A × x% = A × x : 100", "note": ""},
            {"title": "Tìm số A khi biết x% của A là B", "formula": "A = B : x% = B × 100 : x", "note": ""},
            {"title": "Giả thiết tạm phần trăm (2 tổ / 2 trường)", "formula": "Giả sử cả hai cùng đạt một tỉ lệ % để tìm chênh lệch", "note": ""},
        ],
        "steps": [
            "Xác định rõ đại lượng 100% (kế hoạch, giá vốn, diện tích ban đầu).",
            "Bài về giá bán & lượng mua: Doanh thu = Giá bán × Số lượng (coi giá và lượng cũ đều là 100%).",
            "Bài hai tổ/hai trường tăng giảm % khác nhau: dùng phương pháp giả thiết tạm.",
        ],
        "tips": "Ví dụ hạ giá 20% → giá mới là 80% giá cũ; với cùng số tiền sẽ mua được 100% : 80% = 125% lượng cũ (tức mua thêm 25%).",
        "example": {
            "question": "Cửa hàng hạ giá vở 20%. Với cùng số tiền cũ, mua thêm được bao nhiêu % số vở?",
            "solution": "Giá mới bằng: 100% − 20% = 80% giá cũ.\nSố vở mua được: 100% : 80% = 125%.\nMua thêm được: 125% − 100% = 25%.",
        },
    },
}


def sanitize_block_html(frag: str, doc_id: str) -> str:
    if not frag:
        return ""
    frag = re.sub(
        r'src=(["\'])\.?/media/([^"\']+)\1',
        rf'src="./rendered/{doc_id}/media/\2"',
        frag,
        flags=re.I,
    )
    frag = re.sub(r"</?(?:span|font)[^>]*>", "", frag, flags=re.I)

    def handle_img(m: re.Match[str]) -> str:
        raw = m.group(0)
        src_m = re.search(r'src="([^"]+)"', raw)
        style_m = re.search(r'style="([^"]+)"', raw)
        if not src_m:
            return ""
        src = src_m.group(1)
        style = style_m.group(1) if style_m else ""
        w_m = re.search(r"width:\s*([\d.]+)pt", style)
        h_m = re.search(r"height:\s*([\d.]+)pt", style)
        is_fig = bool(w_m and float(w_m.group(1)) >= 95) or "block-fig" in raw
        if is_fig:
            return f'<img src="{src}" alt="" class="quiz-diagram" />'
        sz = ""
        if w_m and h_m:
            sz = f' style="width:{float(w_m.group(1))*1.1:.1f}pt;height:{float(h_m.group(1))*1.1:.1f}pt;"'
        return f'<img src="{src}" alt="" class="quiz-inline-eq"{sz} />'

    frag = re.sub(r"<img[^>]*>", handle_img, frag, flags=re.I)
    return frag.strip()


def to_plain(frag: str) -> str:
    t = re.sub(r"<img[^>]*>", " ", frag, flags=re.I)
    t = re.sub(r"<br\s*/?>", "\n", t, flags=re.I)
    t = re.sub(r"<[^>]+>", "", t)
    t = htmllib.unescape(t)
    return re.sub(r"[\u00a0\u2003\u2002\t ]+", " ", t).strip()


def extract_logical_lines(doc_id: str) -> list[str]:
    p = PUBLIC_DIR / "rendered" / doc_id / "index.html"
    raw = p.read_text(encoding="utf-8", errors="ignore")
    m = re.search(r'<main class="doc-content">(.*)</main>', raw, flags=re.S | re.I)
    body = m.group(1) if m else raw
    # Collect paragraphs and table contents cleanly
    raw_paras = re.findall(r"<p[^>]*>(.*?)</p>", body, flags=re.S | re.I)
    lines: list[str] = []
    for rp in raw_paras:
        # Split on <br> and also inline "Bài N:" / "Câu N:" / "Bài tập N."
        sub = re.split(r"<br\s*/?>", rp, flags=re.I)
        for s in sub:
            s = s.strip()
            if not s:
                continue
            # Split inline "... Trả lời: ... Bài 2:" into separate lines
            parts = re.split(
                r'(?=(?:<strong>\s*)?(?:Bài(?:\s+tập)?|Câu)\s*\d+\s*[:.)\-])',
                s,
                flags=re.I,
            )
            for part in parts:
                cleaned = part.strip()
                if cleaned and (to_plain(cleaned) or "<img" in cleaned.lower()):
                    lines.append(sanitize_block_html(cleaned, doc_id))
    return lines


SOL_START_RE = re.compile(r"^(?:Bài\s*giải|Lời\s*giải|Giải|Hướng\s*dẫn(?:\s*giải)?|Đáp\s*án)\s*[:.\-]?\s*", re.I)
BAI_RE = re.compile(r"^(?:Bài(?:\s+tập)?|Câu)\s*(\d+)\s*[:.)\-]?\s*(.*)$", re.I)
SOL_SECTION_HEADER_RE = re.compile(r"^(?:HƯỚNG\s*DẪN\s*GIẢI|LỜI\s*GIẢI|BÀI\s*GIẢI|ĐÁP\s*ÁN(?:\s*CHUNG)?|GIẢI\s*BÀI\s*TẬP)$", re.I)
SKIP_HEADER_RE = re.compile(r"^(?:CHUYÊN\s*ĐỀ|CHỦ\s*ĐỀ|DẠNG\s*TOÁN|DÃY\s*SỐ\s*THEO|PHẦN\s*[IVX]|A\.\s*LÝ\s*THUYẾT|I\.\s*KIẾN\s*THỨC)", re.I)


def parse_numbered_problems(lines: list[str]) -> list[dict[str, Any]]:
    """
    Parse numbered problems (Bài 1, Bài 2, ...) and merge solution section if present.
    Also splits inline 'Hướng dẫn:' inside the same line when present.
    """
    # Track occurrences per problem number; merge by occurrence order / section
    in_sol_section = False
    section_idx = 0
    # Store tuples: (section_idx, key, prob_lines, sol_lines)
    items: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    in_sol_for_cur = False
    seen_in_section: set[int] = set()

    def flush():
        nonlocal current
        if current:
            p_html = "<br />".join(current["prob"]).strip()
            s_html = "<br />".join(current["sol"]).strip()
            if to_plain(p_html) or "<img" in p_html.lower():
                current["problemHtml"] = p_html
                current["solutionHtml"] = s_html
                items.append(current)
            current = None

    for l in lines:
        plain = to_plain(l)
        if not plain and "<img" not in l.lower():
            continue

        # Detect major "HƯỚNG DẪN GIẢI" header (starts a solution section)
        if SOL_SECTION_HEADER_RE.match(plain):
            flush()
            in_sol_section = True
            section_idx += 1
            seen_in_section.clear()
            continue

        # Detect "DẠNG 2: ..." new sub-section
        if re.match(r"^DẠNG\s*\d+\s*[:.]", plain, re.I):
            flush()
            in_sol_section = False
            section_idx += 1
            seen_in_section.clear()
            continue

        # Detect "Bài N:" start
        bm = BAI_RE.match(plain)
        if bm and len(plain) < 600:
            qnum = int(bm.group(1))
            if 1 <= qnum <= 250:
                flush()
                seen_in_section.add(qnum)
                # Strip leading "Bài N:" (including wrapped <u>/<strong>/<em> tags and stray leading colons)
                clean_first = re.sub(
                    r"^(?:<(?:u|strong|b|em|i)>\s*)*(?:Bài(?:\s+tập)?|Câu)\s*\d+\s*(?:</(?:u|strong|b|em|i)>\s*)*[:.)\-]?\s*(?:</(?:u|strong|b|em|i)>\s*)*",
                    "",
                    l,
                    flags=re.I,
                ).strip()
                clean_first = re.sub(r"^(?:</(?:u|strong|b|em|i)>\s*|[:.)\-]\s*)+", "", clean_first, flags=re.I).strip()
                # Check if line also contains inline "Hướng dẫn:"
                sm_inline = re.search(r"(?:<strong>\s*)?(?:Hướng\s*dẫn(?:\s*giải)?|Bài\s*giải|Lời\s*giải|Giải)\s*[:.]", clean_first, re.I)
                if sm_inline and sm_inline.start() > 10:
                    p_part = clean_first[: sm_inline.start()].strip()
                    s_part = clean_first[sm_inline.start() :].strip()
                    current = {
                        "num": qnum,
                        "in_sol_sec": in_sol_section,
                        "prob": [p_part] if p_part else [],
                        "sol": [s_part] if s_part else [],
                    }
                    in_sol_for_cur = True
                else:
                    current = {
                        "num": qnum,
                        "in_sol_sec": in_sol_section,
                        "prob": [clean_first] if clean_first else ([l] if not clean_first else []),
                        "sol": [],
                    }
                    in_sol_for_cur = False
                continue

        if current is None:
            continue

        # Skip pure Trả lời: .... blank lines
        if re.match(r"^Trả\s*lời\s*:\s*.*[.…_]{2,}", plain, re.I):
            continue

        # Detect start of solution inside a problem
        if SOL_START_RE.match(plain):
            in_sol_for_cur = True
            current["sol"].append(l)
            continue

        if in_sol_for_cur:
            current["sol"].append(l)
        else:
            current["prob"].append(l)

    flush()

    # Merge problems with same num when one is from problem list (no sol) and next is from sol section (has sol)
    merged: list[dict[str, Any]] = []
    by_num_without_sol: dict[int, dict[str, Any]] = {}
    for it in items:
        num = it["num"]
        if it["in_sol_sec"] and it["sol"] and num in by_num_without_sol:
            target = by_num_without_sol[num]
            if not target["solutionHtml"]:
                target["solutionHtml"] = it["solutionHtml"]
                if len(it["problemHtml"]) > len(target["problemHtml"]) + 30:
                    target["problemHtml"] = it["problemHtml"]
                del by_num_without_sol[num]
                continue
        entry = {
            "number": len(merged) + 1,
            "originalLabel": f"Bài {num}",
            "problemHtml": it["problemHtml"],
            "solutionHtml": it["solutionHtml"],
        }
        merged.append(entry)
        if not it["solutionHtml"] and not it["in_sol_sec"]:
            by_num_without_sol[num] = entry

    return merged


def parse_unnumbered_problems(lines: list[str]) -> list[dict[str, Any]]:
    """
    Fallback splitter for files without 'Bài N:' labels (e.g., cd-03, cd-06).
    Splits at each [Problem block(s)] -> [Hướng dẫn / Giải / Đáp số] pair.
    """
    results: list[dict[str, Any]] = []
    cur_prob: list[str] = []
    cur_sol: list[str] = []
    in_sol = False

    def flush():
        nonlocal cur_prob, cur_sol, in_sol
        p_html = "<br />".join(cur_prob).strip()
        s_html = "<br />".join(cur_sol).strip()
        if len(to_plain(p_html)) >= 12 or "<img" in p_html.lower():
            results.append(
                {
                    "number": len(results) + 1,
                    "originalLabel": f"Bài {len(results) + 1}",
                    "problemHtml": p_html,
                    "solutionHtml": s_html,
                }
            )
        cur_prob = []
        cur_sol = []
        in_sol = False

    for l in lines:
        plain = to_plain(l)
        if not plain and "<img" not in l.lower():
            continue
        if SKIP_HEADER_RE.match(plain) and not cur_prob and not cur_sol:
            continue
        if SOL_SECTION_HEADER_RE.match(plain):
            continue

        if SOL_START_RE.match(plain):
            in_sol = True
            cur_sol.append(l)
            continue

        if in_sol:
            # Heuristic: a new problem starts after "Đáp số:" or when a long sentence appears without math "=" / leading "-"
            prev_plain = to_plain(cur_sol[-1]) if cur_sol else ""
            ends_with_dap_so = bool(re.search(r"Đáp\s*số", prev_plain, re.I))
            looks_like_new_q = (
                len(plain) >= 35
                and not re.match(r"^(?:[-+•*]|Ta\s+có|Vậy|Suy\s+ra|Nên|Do\s+đó|Giải|Bước|Số\s+phần|Từ\s+đó|Đáp\s*số|=)", plain, re.I)
                and (plain.endswith("?") or plain.endswith(":") or "Hỏi " in plain or "Tính " in plain or "Tìm " in plain)
            )
            if ends_with_dap_so or (len(cur_sol) >= 2 and looks_like_new_q):
                flush()
                cur_prob.append(l)
            else:
                cur_sol.append(l)
        else:
            # If we already have a complete question ending with ? or Hỏi... and next line starts fresh problem
            if cur_prob and len(to_plain(cur_prob[-1])) >= 40 and len(plain) >= 40 and ("Hỏi" in to_plain(cur_prob[-1]) or to_plain(cur_prob[-1]).endswith("?")):
                flush()
            cur_prob.append(l)

    flush()
    return results


def clean_leading_problem_html(html_str: str) -> str:
    s = html_str.strip()
    prev = None
    while s != prev:
        prev = s
        s = re.sub(r"^(?:\s|&nbsp;|<br\s*/?>|</(?:u|strong|b|em|i)>|[:.)\-])+", "", s, flags=re.I)
        s = re.sub(
            r"^<(?:u|strong|b|em|i)>\s*(?:&nbsp;|\s|[:.)\-])*</(?:u|strong|b|em|i)>",
            "",
            s,
            flags=re.I,
        )
        s = re.sub(
            r"^(<(?:u|strong|b|em|i)>)(?:\s|&nbsp;|[:.)\-])+",
            r"\1",
            s,
            flags=re.I,
        )
    return s.strip()


def _normalize_numeric_token(tok: str) -> str | None:
    """Convert Vietnamese numeric/fraction string into canonical decimal/fraction string."""
    s = tok.strip().replace("\u00a0", "").replace(" ", "")
    if not s:
        return None
    # Fraction a/b
    mf = re.fullmatch(r"(\d+)\s*/\s*(\d+)", s)
    if mf and int(mf.group(2)) != 0:
        return f"{int(mf.group(1))}/{int(mf.group(2))}"
    # Thousands separator like 12.000 or 12.400.000
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+", s):
        return s.replace(".", "")
    # Decimal with comma or dot
    if re.fullmatch(r"\d+(?:[.,]\d+)?", s):
        val = s.replace(",", ".")
        if "." in val:
            val = val.rstrip("0").rstrip(".")
        return val or "0"
    return None


def _strip_unit_exponents(text: str) -> str:
    # Remove area/volume exponents attached to metric units (e.g. 336m2, 42 cm2, 5 dm3, 12m², 8cm³)
    t = re.sub(r"(?:km|hm|dam|dm|cm|mm|m)\s*\^?\s*[23²³](?!\d)", " ", text, flags=re.I)
    # Remove stray superscript ²/³ after units or parentheses
    t = re.sub(r"[²³]", "", t)
    return t


def _extract_tokens_from_clause(clause: str) -> list[str]:
    # Ignore leading "a)", "b)", "c)" markers
    cleaned = re.sub(r"(?:^|[\s,;])\(?[a-dA-D]\)\s*", " ", clause)
    # Strip unit exponents like m2, cm2, dm3, m², cm³
    cleaned = _strip_unit_exponents(cleaned)
    # Avoid capturing target digit in "301 chữ số 8" as a second number
    cleaned = re.sub(r"(?<=\d)\s+chữ\s+số\s+\d\b", " chữ số ", cleaned, flags=re.I)
    # Remove trailing units/punctuation
    cleaned = re.sub(r"[.!?\u2026]+$", "", cleaned).strip()
    # Grab fractions, thousands-grouped ints, or decimals
    raw_tokens = re.findall(
        r"\d+\s*/\s*\d+|\d{1,3}(?:\.\d{3})+(?![.,]\d)|\d{1,3}(?:\s\d{3})+(?![.,]\d)|\d+(?:[.,]\d+)?",
        cleaned,
    )
    out: list[str] = []
    for rt in raw_tokens:
        norm = _normalize_numeric_token(rt)
        if norm is not None:
            out.append(norm)
    return out


_LABEL_NUM_PREFIX_RE = re.compile(
    r"^(Kho|Tổ|Đội|Xe|Vòi|Lần|Ngày|Người|Hình|Bạn|Loại|Phần|Gói|Can|Bao|Thùng|Hộp|Bể|Lớp|Số(?:\s+thứ)?|Phân\s+xưởng|Vườn|Cánh\s+đồng)\s+(\d{1,2})\s+(.+)$",
    re.I,
)


def _parse_labeled_piece(piece: str, idx: int) -> tuple[str, str, list[str]] | None:
    p = piece.strip(" ,;.")
    if not p:
        return None
    if "=" in p:
        rhs = p.split("=")[-1].strip()
        lhs = p.split("=", 1)[0].strip()
        toks = _extract_tokens_from_clause(rhs)
        if len(toks) == 1:
            lbl = lhs if lhs and len(lhs) <= 24 and not re.search(r"[+\-×*/:]", lhs) else f"Kết quả {idx + 1}"
            return lbl, rhs, toks
        return None
    if ":" in p:
        lbl, val = p.split(":", 1)
        lbl = lbl.strip(" -•")
        val = val.strip()
        toks = _extract_tokens_from_clause(val)
        if len(toks) == 1 and lbl and len(lbl) <= 32:
            return lbl, val, toks
        return None
    ml = _LABEL_NUM_PREFIX_RE.match(p)
    if ml:
        lbl = f"{ml.group(1).strip()} {ml.group(2)}"
        val = ml.group(3).strip()
        toks = _extract_tokens_from_clause(val)
        if len(toks) == 1:
            return lbl, val, toks
    ml2 = re.match(r"^([^\d:=]+?)\s+(\d.*)$", p)
    if ml2:
        lbl = ml2.group(1).strip(" -•")
        val = ml2.group(2).strip()
        toks = _extract_tokens_from_clause(val)
        if len(toks) == 1 and 1 <= len(lbl) <= 28:
            return lbl, val, toks
    toks = _extract_tokens_from_clause(p)
    if len(toks) == 1:
        return f"Kết quả {idx + 1}", p, toks
    return None


def _build_answer_parts(display: str) -> list[dict[str, Any]]:
    # Pattern A: "a) ... b) ... [c) ... d) ...]"
    markers = list(re.finditer(r"(?:^|[\s,;])([a-dA-D])\s*[.)]\s*", display))
    if len(markers) >= 2:
        letters = [m.group(1).lower() for m in markers]
        expected_seq = [chr(ord("a") + i) for i in range(len(letters))]
        if letters == expected_seq:
            parts: list[dict[str, Any]] = []
            ok = True
            for i, m in enumerate(markers):
                start = m.end()
                end = markers[i + 1].start() if i + 1 < len(markers) else len(display)
                seg = display[start:end].strip(" ,;.")
                grade_seg = seg.split("=")[-1].strip() if "=" in seg else seg
                toks = _extract_tokens_from_clause(grade_seg)
                if not (1 <= len(toks) <= 2):
                    ok = False
                    break
                parts.append(
                    {
                        "label": f"Câu {letters[i]})",
                        "answerDisplay": seg,
                        "expectedNumbers": toks,
                    }
                )
            if ok and parts:
                return parts

    # Pattern B: Semicolon-separated parts (2..4 parts)
    if ";" in display:
        pieces = [x.strip() for x in display.split(";") if x.strip()]
        if 2 <= len(pieces) <= 4:
            parsed: list[dict[str, Any]] = []
            ok = True
            for i, pc in enumerate(pieces):
                res = _parse_labeled_piece(pc, i)
                if not res:
                    ok = False
                    break
                lbl, val, toks = res
                parsed.append(
                    {
                        "label": lbl,
                        "answerDisplay": val,
                        "expectedNumbers": toks,
                    }
                )
            if ok and parsed:
                return parsed

    # Pattern C: Comma-separated labeled parts with ":" (e.g. "Minh: 22 quyển vở, Mai : 33 quyển vở")
    if "," in display and ":" in display:
        pieces = [x.strip() for x in re.split(r"\s*,\s*(?=[^,]+?:)", display) if x.strip()]
        if 2 <= len(pieces) <= 4:
            parsed = []
            ok = True
            for i, pc in enumerate(pieces):
                res = _parse_labeled_piece(pc, i)
                if not res:
                    ok = False
                    break
                lbl, val, toks = res
                parsed.append(
                    {
                        "label": lbl,
                        "answerDisplay": val,
                        "expectedNumbers": toks,
                    }
                )
            if ok and parsed:
                return parsed

    # Pattern D: "X và Y" (e.g. "4560 và 456", "30 hs nam và 20 hs nữ")
    if re.search(r"\s+và\s+", display, re.I):
        pieces = [x.strip(" ,;.") for x in re.split(r"\s+và\s+", display, flags=re.I) if x.strip()]
        if 2 <= len(pieces) <= 3:
            parsed = []
            ok = True
            for i, pc in enumerate(pieces):
                grade_pc = pc.split("=")[-1].strip() if "=" in pc else pc
                toks = _extract_tokens_from_clause(grade_pc)
                if len(toks) != 1:
                    ok = False
                    break
                res = _parse_labeled_piece(pc, i)
                if res:
                    lbl, val, _ = res
                    # If no label was found (pure number), label as Số 1 / Số 2
                    if lbl.startswith("Kết quả "):
                        lbl = f"Số {i + 1}"
                    parsed.append(
                        {
                            "label": lbl,
                            "answerDisplay": val,
                            "expectedNumbers": toks,
                        }
                    )
                else:
                    parsed.append(
                        {
                            "label": f"Số {i + 1}",
                            "answerDisplay": pc,
                            "expectedNumbers": toks,
                        }
                    )
            if ok and parsed:
                return parsed

    # Pattern E: Single part fallback
    grade_part = display.split("=")[-1].strip() if "=" in display else display
    tokens = _extract_tokens_from_clause(grade_part)
    if 1 <= len(tokens) <= 2:
        return [
            {
                "label": "Kết quả",
                "answerDisplay": display,
                "expectedNumbers": tokens,
            }
        ]
    return []


def extract_checkable_answer(solution_html: str) -> tuple[str | None, list[str], list[dict[str, Any]]]:
    if not solution_html:
        return None, [], []
    plain = to_plain(solution_html)
    if not plain:
        return None, [], []
    # Skip proof / open-ended problems
    if re.search(r"\bđpcm\b|chứng\s*minh|tự\s*kiểm\s*tra|tùy\s*ý", plain, re.I):
        return None, [], []

    lines = [l.strip() for l in plain.splitlines() if l.strip()]
    if not lines:
        return None, [], []

    candidate: str | None = None

    # 1. Explicit Đáp số / Trả lời / Kết quả / ĐS
    for l in reversed(lines):
        m = re.search(r"(?:Đáp\s*số|Trả\s*lời|Kết\s*quả|ĐS)\s*[:.]\s*(.+)", l, re.I)
        if m:
            candidate = m.group(1).strip()
            if candidate:
                break

    # 2. "Điền 18"
    if not candidate:
        for l in reversed(lines):
            m = re.match(r"^Điền\s+(.+)$", l, re.I)
            if m:
                candidate = m.group(1).strip()
                break

    # 3. "Vậy ... là: <val>" / "Số cần tìm là: <val>"
    if not candidate:
        for l in reversed(lines):
            m = re.search(
                r"(?:Vậy[^.]{0,60}?|Số\s+cần\s+tìm|Số\s+thứ\s+\w+|Giá\s+trị[^:]{0,20}|Kết\s+quả|Ta\s+được\s+số[^:]{0,20})(?:là|:)\s*[:=]?\s*(.+)",
                l,
                re.I,
            )
            if m:
                c = m.group(1).strip()
                if re.search(r"\d", c) and "hoặc" not in c.lower() and len(c) <= 80:
                    candidate = c
                    break

    # 4. Last line "= <num>"
    if not candidate:
        last = lines[-1]
        if "=" in last and len(last) <= 100:
            rhs = last.split("=")[-1].strip()
            if re.search(r"\d", rhs) and "(đúng)" not in rhs.lower():
                candidate = rhs

    if not candidate:
        return None, [], []

    # Trim trailing periods / explanatory clauses in parentheses like "(đúng)" or footnote "(2)"
    display = re.sub(r"\s+", " ", candidate).strip(" .;")
    display = re.sub(r"\s*\((?:đúng|sai|thỏa mãn|loại|nhận|\d+)\)\s*$", "", display, flags=re.I).strip()
    if not display or len(display) > 120 or display.endswith(":"):
        return None, [], []
    if re.search(r"\bhoặc\b|\bnhiều\b|\bkhông\s+có\b|\bvô\s+số\b|\bchữ\s+[a-zA-Z]\s+của\b", display, re.I):
        return None, [], []

    parts = _build_answer_parts(display)
    if not parts:
        return None, [], []
    flat_tokens: list[str] = []
    for pt in parts:
        flat_tokens.extend(pt["expectedNumbers"])
    if 1 <= len(flat_tokens) <= 6:
        return display, flat_tokens, parts
    return None, [], []


def main() -> None:
    cat = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    topics = [it for it in cat["items"] if it["groupId"] in ("chuyen_de_toan", "ti_so_phan_tram")]

    def order_key(it: dict[str, Any]) -> int:
        m = re.search(r"chuyên\s*đề\s*(\d+)", it["title"], re.I)
        return int(m.group(1)) if m else 22

    topics.sort(key=order_key)

    entries: dict[str, dict[str, Any]] = {}
    for t in topics:
        order = order_key(t)
        doc_id = t["id"]
        lines = extract_logical_lines(doc_id)
        problems = parse_numbered_problems(lines)
        if len(problems) < 5:
            alt = parse_unnumbered_problems(lines)
            if len(alt) > len(problems):
                problems = alt

        # Renumber sequentially and drop tiny empty artifacts
        clean_probs: list[dict[str, Any]] = []
        for p in problems:
            if len(to_plain(p["problemHtml"])) < 8 and "<img" not in p["problemHtml"].lower():
                continue
            p_html = clean_leading_problem_html(p["problemHtml"])
            ans_display, expected_nums, ans_parts = extract_checkable_answer(p["solutionHtml"])
            entry_p: dict[str, Any] = {
                "number": len(clean_probs) + 1,
                "originalLabel": p["originalLabel"],
                "problemHtml": p_html,
                "solutionHtml": p["solutionHtml"],
            }
            if ans_display and expected_nums and ans_parts:
                entry_p["answerDisplay"] = ans_display
                entry_p["expectedNumbers"] = expected_nums
                entry_p["answerParts"] = ans_parts
            clean_probs.append(entry_p)

        with_sol = sum(1 for p in clean_probs if p["solutionHtml"])
        with_auto = sum(1 for p in clean_probs if p.get("expectedNumbers"))
        guide = TOPIC_GUIDES[order]
        entries[doc_id] = {
            "id": doc_id,
            "order": order,
            "title": t["title"],
            "summary": guide["summary"],
            "formulas": guide["formulas"],
            "steps": guide["steps"],
            "tips": guide["tips"],
            "example": guide["example"],
            "problemCount": len(clean_probs),
            "solutionCount": with_sol,
            "autoCheckCount": with_auto,
            "problems": clean_probs,
        }
        print(f"CD {order:2d} | {doc_id[:32]:32s} | {len(clean_probs):3d} bài ({with_sol:3d} giải, {with_auto:3d} chấm tự động)")

    payload = {
        "totalTopics": len(entries),
        "totalProblems": sum(e["problemCount"] for e in entries.values()),
        "topics": entries,
    }
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_PATH} -> {payload['totalTopics']} topics, {payload['totalProblems']} problems")


if __name__ == "__main__":
    main()
