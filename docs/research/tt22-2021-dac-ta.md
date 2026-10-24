# ĐẶC TẢ QUY TẮC THÔNG TƯ 22/2021/TT-BGDĐT (đánh giá học sinh THCS, THPT) — phục vụ lập trình "máy tính điểm"

**Trạng thái pháp lý tại 24/10/2026 (đã xác minh):**
- Thông tư 22/2021/TT-BGDĐT ban hành 20/7/2021, hiệu lực 05/9/2021, ký bởi Thứ trưởng Nguyễn Hữu Độ. Toàn văn: https://luatvietnam.vn/giao-duc/thong-tu-22-2021-tt-bgddt-207846-d1.html (đối chiếu với các trích dẫn nguyên văn Điều 9, 12, 14 tại https://giaoduc.net.vn/danh-gia-theo-thong-tu-22-chi-co-2-truong-hop-hoc-sinh-luu-ban-post226790.gd — khớp từng chữ).
- Đã bị sửa đổi bởi **Thông tư 10/2025/TT-BGDĐT** (12/6/2025, hiệu lực 01/7/2025; phân quyền chính quyền 2 cấp: chỉ sửa thẩm quyền Phòng GDĐT → UBND cấp xã và thay cụm từ; KHÔNG đổi quy tắc tính điểm) — nguồn: https://hoatieu.vn/phap-luat/thong-tu-10-2025-tt-bgddt-234584.
- Đã bị sửa đổi bởi **Thông tư 89/2026/TT-BGDĐT** (ban hành 16/10/2026, **hiệu lực 01/12/2026**). Toàn văn: https://luatvietnam.vn/giao-duc/thong-tu-89-2026-tt-bgddt-451705-d1.html; báo chí: https://giaoduc.net.vn/mot-so-diem-moi-ve-danh-gia-hoc-sinh-thcs-thpt-co-hieu-luc-tu-ky-ii-giao-vien-can-biet-post263509.gd, https://xaydungchinhsach.chinhphu.vn/thong-tu-89-2026-tt-bgddt-sua-doi-bo-sung-quy-dinh-ve-danh-gia-hoc-sinh-cac-cap-hoc-119261020155918241.htm. **TT89 KHÔNG sửa Điều 5, 6 (khoản 1–3), 7 (khoản 1–5), 8 (khoản 1–2), 9, 10, 12, 15** — tức toàn bộ công thức tính điểm/xếp mức/lên lớp/khen thưởng giữ nguyên. TT89 bổ sung: kiểm tra trên máy tính, đánh giá lại rèn luyện sau kỷ luật, Điều 11 (khuyết tật) mới, Điều 14 (kiểm tra lại) viết lại, Học bạ số, đề chung Sở cho lớp 9/12.

Bản text đã trích (lưu cục bộ, dùng để đối chiếu): `` (TT22), `` (TT89), `` (CV 3699).

---

## 1. Điều 5 — Hình thức đánh giá (nguyên văn khoản 3)

> a) Đánh giá bằng nhận xét đối với các môn học: **Giáo dục thể chất, Nghệ thuật, Âm nhạc, Mĩ thuật, Nội dung giáo dục của địa phương, Hoạt động trải nghiệm, hướng nghiệp**; kết quả học tập theo môn học được đánh giá bằng nhận xét theo 01 (một) trong 02 (hai) mức: Đạt, Chưa đạt.
>
> b) Đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số đối với các môn học trong Chương trình giáo dục phổ thông, trừ các môn học quy định tại điểm a khoản này; kết quả học tập theo môn học được đánh giá bằng điểm số theo **thang điểm 10**, nếu sử dụng thang điểm khác thì phải quy đổi về thang điểm 10. **Điểm đánh giá là số nguyên hoặc số thập phân được lấy đến chữ số thập phân thứ nhất sau khi làm tròn số.**

Nguồn: luatvietnam (toàn văn), xác nhận lại qua tóm tắt độc lập tại https://luatvietnam.vn/tin-phap-luat/diem-moi-trong-danh-gia-hoc-sinh-thcs-thpt-230-32391-article.html.

**Suy ra cho THCS (CT GDPT 2018):**
- Môn NHẬN XÉT (Đ/CĐ): Giáo dục thể chất; Nghệ thuật (gồm 2 nội dung Âm nhạc, Mĩ thuật); Hoạt động trải nghiệm, hướng nghiệp; Nội dung giáo dục của địa phương. (THPT thêm Giáo dục quốc phòng và an ninh? — KHÔNG: GDQPAN **không** nằm trong danh sách điểm a nên là môn điểm số; chỉ "miễn học phần thực hành" theo Điều 10.)
- Môn ĐIỂM SỐ (nhận xét kết hợp điểm số): Ngữ văn, Toán, Ngoại ngữ 1, Giáo dục công dân, Lịch sử và Địa lí, Khoa học tự nhiên, Công nghệ, Tin học; tự chọn: Tiếng dân tộc thiểu số, Ngoại ngữ 2 (danh sách môn theo mẫu Học bạ THCS kèm TT22).
- **Làm tròn:** mọi điểm đánh giá (ĐĐGtx, ĐĐGgk, ĐĐGck) và kết quả học tập theo môn (ĐTBmhk, ĐTBmcn) đều lấy **1 chữ số thập phân sau khi làm tròn**. Văn bản KHÔNG quy định phương pháp làm tròn (half-up hay banker's) → **CHƯA XÁC MINH**; thực tiễn phổ biến là làm tròn số học (≥ 0,05 → lên). Khuyến nghị engine: `round_half_up(x, 1)`; ĐTBmcn tính từ ĐTBmhkI, ĐTBmhkII **đã làm tròn 1 chữ số** (vì sổ/học bạ ghi ĐTBmhk đã làm tròn — đây là suy luận từ mẫu sổ, không phải quy định nguyên văn; nên để cấu hình).

## 2. Điều 6 — Đánh giá thường xuyên (nguyên văn khoản 2, 3)

> 2. Đối với một môn học, mỗi học sinh được kiểm tra, đánh giá nhiều lần, trong đó chọn một số lần kiểm tra, đánh giá phù hợp với tiến trình dạy học theo kế hoạch giáo dục của tổ chuyên môn, ghi kết quả đánh giá vào sổ theo dõi và đánh giá học sinh (theo lớp học) để sử dụng trong việc đánh giá kết quả học tập môn học theo quy định tại khoản 1 Điều 9 Thông tư này, như sau:
> a) Đối với môn học đánh giá bằng nhận xét (không bao gồm cụm chuyên đề học tập): **mỗi học kì chọn 02 (hai) lần**.
> b) Đối với môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số (không bao gồm cụm chuyên đề học tập), chọn số điểm đánh giá thường xuyên (sau đây viết tắt là ĐĐGtx) trong mỗi học kì như sau:
> - Môn học có **35 tiết/năm học: 02 ĐĐGtx**.
> - Môn học có **trên 35 tiết/năm học đến 70 tiết/năm học: 03 ĐĐGtx**.
> - Môn học có **trên 70 tiết/năm học: 04 ĐĐGtx**.
> 3. Đối với cụm chuyên đề học tập của môn học ở cấp trung học phổ thông, mỗi học sinh được kiểm tra, đánh giá theo từng chuyên đề học tập, trong đó chọn kết quả của 01 (một) lần kiểm tra, đánh giá làm kết quả đánh giá của cụm chuyên đề học tập. Kết quả đánh giá của cụm chuyên đề học tập của môn học được tính là kết quả của 01 (một) lần đánh giá thường xuyên của môn học đó...

- Hình thức ĐGtx (khoản 1): hỏi - đáp, viết, thuyết trình, thực hành, thí nghiệm, sản phẩm học tập.
- Khoản 4 (TT89 Điều 14 bổ sung, hiệu lực 01/12/2026): môn chuyên trong trường THPT chuyên đánh giá theo kế hoạch tổ chuyên môn, "bảo đảm không làm tăng số lần đánh giá định kỳ so với quy định chung". Không ảnh hưởng THCS.
- Lưu ý: văn bản viết "có 35 tiết" (không viết "≤ 35"); trong CT THCS không có môn < 35 tiết nên engine dùng `≤35 → 2`.

**Số tiết/năm cấp THCS (TT 32/2018/TT-BGDĐT, bảng kế hoạch giáo dục; nguồn thứ cấp: https://hoatieu.vn/bieu-mau/tong-so-tiet-hoc-cua-tung-cap-hoc-trong-chuong-trinh-giao-duc-pho-thong-moi-126036):**

| Môn | L6 | L7 | L8 | L9 | Hình thức | Số ĐĐGtx/HK |
|---|---|---|---|---|---|---|
| Ngữ văn | 140 | 140 | 140 | 140 | điểm | 4 |
| Toán | 140 | 140 | 140 | 140 | điểm | 4 |
| Ngoại ngữ 1 | 105 | 105 | 105 | 105 | điểm | 4 |
| Giáo dục công dân | 35 | 35 | 35 | 35 | điểm | 2 |
| Lịch sử và Địa lí | 105 | 105 | 105 | 105 | điểm | 4 (CV 3699: mỗi phân môn 2) |
| Khoa học tự nhiên | 140 | 140 | 140 | 140 | điểm | 4 |
| Công nghệ | 35 | 35 | **52** | **52** | điểm | 2 (L6,7) / **3** (L8,9) |
| Tin học | 35 | 35 | 35 | 35 | điểm | 2 |
| Giáo dục thể chất | 70 | 70 | 70 | 70 | nhận xét | 2 lần |
| Nghệ thuật (Âm nhạc, Mĩ thuật) | 70 | 70 | 70 | 70 | nhận xét | 2 lần (1 Âm nhạc + 1 Mĩ thuật) |
| HĐ trải nghiệm, hướng nghiệp | 105 | 105 | 105 | 105 | nhận xét | 2 lần |
| Nội dung GD địa phương | 35 | 35 | 35 | 35 | nhận xét | 2 lần |
| Tiếng DTTS (tự chọn) | 105 | 105 | 105 | 105 | điểm | 4 |
| Ngoại ngữ 2 (tự chọn) | 105 | 105 | 105 | 105 | điểm | 4 |

TT 17/2025/TT-BGDĐT (12/9/2025) sửa CT GDPT 2018 về nội dung Lịch sử-Địa lí, GDCD theo địa giới hành chính mới; **không tìm thấy thay đổi số tiết — CHƯA XÁC MINH** (https://luatvietnam.vn/giao-duc/thong-tu-17-2025-tt-bgddt-411392-d1.html). Engine nên cho phép cấu hình số tiết/môn/khối.

## 3. Điều 7 — Đánh giá định kì (nguyên văn khoản 1–5)

> 1. Đánh giá định kì (không thực hiện đối với cụm chuyên đề học tập), gồm đánh giá giữa kì và đánh giá cuối kì, được thực hiện thông qua: bài kiểm tra (trên giấy hoặc trên máy tính), bài thực hành, dự án học tập.
> - Thời gian làm bài kiểm tra (trên giấy hoặc trên máy tính) đối với môn học (không bao gồm cụm chuyên đề học tập) có **từ 70 tiết/năm học trở xuống là 45 phút**, đối với môn học (không bao gồm cụm chuyên đề học tập) có **trên 70 tiết/năm học từ 60 phút đến 90 phút**; đối với môn chuyên tối đa 120 phút.
> - Đối với bài kiểm tra ... đánh giá bằng điểm số, đề kiểm tra được xây dựng dựa trên ma trận, đặc tả của đề kiểm tra...
> - Đối với bài kiểm tra ... đánh giá bằng nhận xét, bài thực hành, dự án học tập, phải có hướng dẫn và tiêu chí đánh giá ... trước khi thực hiện.
> 2. Trong mỗi học kì, mỗi môn học đánh giá bằng nhận xét có **01 (một) lần đánh giá giữa kì và 01 (một) lần đánh giá cuối kì**.
> 3. Trong mỗi học kì, mỗi môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số có **01 (một) điểm đánh giá giữa kì (ĐĐGgk) và 01 (một) điểm đánh giá cuối kì (ĐĐGck)**.
> 4. Những học sinh không tham gia kiểm tra, đánh giá đủ số lần theo quy định tại khoản 2, khoản 3 Điều này **nếu có lí do bất khả kháng thì được kiểm tra, đánh giá bù** với yêu cầu cần đạt tương đương với lần kiểm tra, đánh giá còn thiếu. Việc kiểm tra, đánh giá bù được thực hiện **theo từng học kì**.
> 5. Trường hợp học sinh không tham gia kiểm tra, đánh giá bù theo quy định tại khoản 4 Điều này thì được **đánh giá mức Chưa đạt hoặc nhận 0 (không) điểm** đối với lần kiểm tra, đánh giá còn thiếu.

- Khoản 6 (TT89 Điều 15 bổ sung, từ 01/12/2026): kiểm tra định kì trên máy tính — điều kiện CSVC; bài làm điện tử "có giá trị pháp lý tương đương bài làm trên giấy"; sự cố kỹ thuật → kiểm tra lại hoặc chuyển sang giấy "trong thời hạn không quá 07 (bảy) ngày làm việc kể từ ngày xảy ra sự cố"; HS khuyết tật được điều chỉnh hợp lý.
- TT89 Điều 21 (bổ sung khoản 7 Điều 18) + Điều 20 (khoản 5 Điều 16): từ 01/12/2026, **lớp 9 và lớp 12** kiểm tra cuối HK I, cuối HK II theo **đề chung do Sở GDĐT cung cấp** đối với một số môn điểm số do Sở chọn; các môn/khối còn lại trường tự ra đề.
- **Quy tắc engine:** mỗi HK, mỗi môn điểm số cần đủ N ĐĐGtx + 1 ĐĐGgk + 1 ĐĐGck; thiếu bài không bù → ghi 0 (điểm số) hoặc CĐ (nhận xét); không có khái niệm "miễn" trừ Điều 10/11.

## 4. Điều 9 — Kết quả học tập (nguyên văn toàn bộ)

### 4.1 Khoản 1 — Theo môn học
> a) Đối với môn học đánh giá bằng nhận xét
> - Trong một học kì ... đánh giá theo 01 (một) trong 02 (hai) mức: Đạt, Chưa đạt.
> + Mức Đạt: **Có đủ số lần kiểm tra, đánh giá theo quy định tại Thông tư này và tất cả các lần được đánh giá mức Đạt.**
> + Mức Chưa đạt: Các trường hợp còn lại.
> - Cả năm học ...:
> + Mức Đạt: **Kết quả học tập học kì II được đánh giá mức Đạt.**
> + Mức Chưa đạt: Kết quả học tập học kì II được đánh giá mức Chưa đạt.
>
> b) Đối với môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số
> - Điểm trung bình môn học kì (ĐTBmhk) đối với mỗi môn học được tính như sau:
>
> **ĐTBmhk = (TĐĐGtx + 2 × ĐĐGgk + 3 × ĐĐGck) / (Số ĐĐGtx + 5)**
>
> TĐĐGtx: Tổng điểm đánh giá thường xuyên.
> - Điểm trung bình môn cả năm (ĐTBmcn) được tính như sau:
>
> **ĐTBmcn = (ĐTBmhkI + 2 × ĐTBmhkII) / 3**

Đối chiếu khớp nguyên văn với giaoduc.net.vn (bài 02/6/2022).

Lưu ý engine: môn nhận xét cả năm **chỉ phụ thuộc HK II** (HK I CĐ, HK II Đ → cả năm Đ). Môn điểm số: ĐGtx HK gồm 2/3/4 ĐĐGtx tuỳ số tiết; ĐĐGck hệ số 3, ĐĐGgk hệ số 2, mỗi ĐĐGtx hệ số 1.

### 4.2 Khoản 2 — Xếp mức học kì / cả năm
> Đối với môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số, ĐTBmhk được sử dụng để đánh giá kết quả học tập của học sinh trong từng học kì, ĐTBmcn được sử dụng để đánh giá kết quả học tập của học sinh trong cả năm học. Kết quả học tập ... được đánh giá theo 01 (một) trong 04 (bốn) mức: Tốt, Khá, Đạt, Chưa đạt.
> a) Mức Tốt:
> - Tất cả các môn học đánh giá bằng nhận xét được đánh giá mức Đạt.
> - Tất cả các môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số có ĐTBmhk, ĐTBmcn **từ 6,5 điểm trở lên**, trong đó có **ít nhất 06 môn học** có ĐTBmhk, ĐTBmcn đạt **từ 8,0 điểm trở lên**.
> b) Mức Khá:
> - Tất cả các môn học đánh giá bằng nhận xét được đánh giá mức Đạt.
> - Tất cả các môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số có ĐTBmhk, ĐTBmcn **từ 5,0 điểm trở lên**, trong đó có **ít nhất 06 môn học** có ĐTBmhk, ĐTBmcn đạt **từ 6,5 điểm trở lên**.
> c) Mức Đạt:
> - Có **nhiều nhất 01 (một) môn học đánh giá bằng nhận xét được đánh giá mức Chưa đạt**.
> - Có **ít nhất 06 (sáu) môn học** đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số có ĐTBmhk, ĐTBmcn **từ 5,0 điểm trở lên**; **không có môn học nào** có ĐTBmhk, ĐTBmcn **dưới 3,5 điểm**.
> d) Mức Chưa đạt: Các trường hợp còn lại.

### 4.3 Khoản 3 — Điều chỉnh mức (nguyên văn)
> Nếu mức đánh giá kết quả học tập của học kì, cả năm học **bị thấp xuống từ 02 (hai) mức trở lên** so với mức đánh giá quy định tại điểm a, điểm b khoản 2 Điều này **chỉ do kết quả đánh giá của duy nhất 01 (một) môn học** thì mức đánh giá kết quả học tập của học kì đó, cả năm học đó **được điều chỉnh lên mức liền kề**.

**Diễn giải để lập trình (suy luận từ nguyên văn, cần kiểm thử):**
1. Tính mức thực tế `L` theo khoản 2.
2. Với từng môn `s`, tính `L_s` = mức đạt được nếu bỏ qua môn `s` (coi môn đó thoả mọi điều kiện). Chỉ xét `L_s ∈ {Tốt, Khá}` (vì văn bản chỉ dẫn chiếu điểm a, điểm b).
3. Nếu tồn tại đúng **một** môn `s` sao cho `rank(L_s) − rank(L) ≥ 2` (Tốt=3, Khá=2, Đạt=1, CĐ=0) và không môn nào khác làm giảm mức → `L := L + 1` (lên 1 bậc liền kề, không lên thẳng `L_s`).
   - Ví dụ: 7 môn ≥ 8,0, mọi môn nhận xét Đ, nhưng 1 môn 3,4 → thực tế CĐ (vì < 3,5), lẽ ra Tốt → chênh 3 mức, do 1 môn → điều chỉnh lên **Đạt**. Nếu môn đó 4,9 → thực tế Đạt (≥6 môn ≥5, không môn <3,5), lẽ ra Tốt → chênh 2 → **Khá**.
   - Cách xác định "chỉ do duy nhất 01 môn" là diễn giải; văn bản không nêu thuật toán → **CHƯA XÁC MINH** về chi tiết cách xét; nên để test case đối chứng với phần mềm Sở (vnEdu/SMAS).

### 4.4 Môn Nghệ thuật (Âm nhạc, Mĩ thuật) — Công văn 3699/BGDĐT-GDTrH ngày 27/8/2021, mục B.I.4.b (nguyên văn)
> - Môn Nghệ thuật bao gồm 02 nội dung Âm nhạc và Mĩ thuật, **mỗi nội dung chọn 01 kết quả kiểm tra, đánh giá thường xuyên trong từng học kì**; khuyến khích thực hiện kiểm tra, đánh giá định kì thông qua bài thực hành, dự án học tập. Bài kiểm tra, đánh giá định kì bao gồm 2 nội dung Âm nhạc, Mĩ thuật được thực hiện riêng theo từng nội dung tương tự như môn học đánh giá bằng nhận xét; **kết quả bài kiểm tra, đánh giá định kì được đánh giá mức Đạt khi cả 2 nội dung Âm nhạc, Mĩ thuật được đánh giá mức Đạt.**
> - Môn Lịch sử và Địa lí bao gồm 02 phân môn Lịch sử và Địa lí, **mỗi phân môn chọn 02 điểm kiểm tra, đánh giá thường xuyên trong một học kì**; bài kiểm tra, đánh giá định kì gồm nội dung của 02 phân môn theo tỷ lệ tương đương về nội dung dạy học của 02 phân môn tính đến thời điểm kiểm tra, đánh giá.
> - Đối với Hoạt động trải nghiệm, hướng nghiệp; Nội dung giáo dục của địa phương: giáo viên được phân công dạy học nội dung nào thực hiện kiểm tra, đánh giá thường xuyên đối với nội dung đó; ... Hiệu trưởng giao cho một giáo viên ... chủ trì ... quyết định việc chọn 02 kết quả kiểm tra, đánh giá thường xuyên trong mỗi học kì và tổ chức thực hiện việc kiểm tra, đánh giá định kì theo quy định.

Nguồn: https://luatvietnam.vn/giao-duc/cong-van-3699-bgddt-gdtrh-208404-d6.html. **Engine:** Nghệ thuật = 1 môn nhận xét; mỗi HK có 2 ĐGtx (1 ÂN + 1 MT), 1 GK, 1 CK; mỗi lần GK/CK là Đ chỉ khi cả ÂN và MT đều Đ; HK Đ khi đủ 4 lần và tất cả Đ. Trong Học bạ chỉ ghi 1 dòng "Nghệ thuật". (CV 3699 là hướng dẫn năm học 2021-2022 cho lớp 6; các năm sau Bộ vẫn áp dụng cùng cách — **CHƯA XÁC MINH** văn bản nhắc lại từng năm.)

## 5. Điều 8 — Kết quả rèn luyện (nguyên văn khoản 2)

> Kết quả rèn luyện của học sinh trong từng học kì và cả năm học được đánh giá theo 01 (một) trong 04 (bốn) mức: Tốt, Khá, Đạt, Chưa đạt.
> a) Kết quả rèn luyện của học sinh trong từng học kì
> - Mức Tốt: Đáp ứng tốt yêu cầu cần đạt về phẩm chất được quy định trong Chương trình giáo dục phổ thông và có nhiều biểu hiện nổi bật.
> - Mức Khá: Đáp ứng yêu cầu cần đạt về phẩm chất ... và có biểu hiện nổi bật nhưng chưa đạt được mức Tốt.
> - Mức Đạt: Đáp ứng yêu cầu cần đạt về phẩm chất được quy định trong Chương trình giáo dục phổ thông.
> - Mức Chưa đạt: Chưa đáp ứng được yêu cầu cần đạt về phẩm chất ...
> b) Kết quả rèn luyện của học sinh cả năm học
> - Mức Tốt: học kì II được đánh giá mức Tốt, học kì I được đánh giá từ mức Khá trở lên.
> - Mức Khá: học kì II được đánh giá mức Khá, học kì I được đánh giá từ mức Đạt trở lên; học kì II được đánh giá mức Đạt, học kì I được đánh giá mức Tốt; học kì II được đánh giá mức Tốt, học kì I được đánh giá mức Đạt hoặc Chưa đạt.
> - Mức Đạt: học kì II được đánh giá mức Đạt, học kì I được đánh giá mức Khá, Đạt hoặc Chưa đạt; học kì II được đánh giá mức Khá, học kì I được đánh giá mức Chưa đạt.
> - Mức Chưa đạt: Các trường hợp còn lại.

Đối chiếu khớp với trích dẫn tại https://hoatieu.vn/phap-luat/quy-dinh-moi-ve-danh-gia-xep-loai-hoc-sinh-thcs-thpt-203455.

**Bảng đầy đủ 16 tổ hợp (HK I × HK II → cả năm):**

| HK I \ HK II | Tốt | Khá | Đạt | Chưa đạt |
|---|---|---|---|---|
| **Tốt** | Tốt | Khá | Khá | Chưa đạt |
| **Khá** | Tốt | Khá | Đạt | Chưa đạt |
| **Đạt** | Khá | Khá | Đạt | Chưa đạt |
| **Chưa đạt** | Khá | Đạt | Đạt | Chưa đạt |

Khoản 1 (căn cứ, tổ chức): GV môn học nhận xét; **GVCN** theo dõi, "tham khảo nhận xét, đánh giá của giáo viên môn học, thông tin phản hồi của cha mẹ học sinh...; hướng dẫn học sinh tự nhận xét; trên cơ sở đó nhận xét, đánh giá kết quả rèn luyện của học sinh theo các mức quy định tại khoản 2". Không có tiêu chí định lượng (số vi phạm) → engine chỉ gợi ý, GVCN quyết định mức.

Khoản 3 (TT89 Điều 16 bổ sung, từ 01/12/2026, nguyên văn): "Đối với học sinh trong thời hạn chấp hành kỷ luật: Giáo viên chủ nhiệm phối hợp với gia đình động viên, giúp đỡ học sinh rèn luyện. Sau khi hoàn thành việc chấp hành quyết định kỷ luật và được nhà trường công nhận hoàn thành, giáo viên chủ nhiệm có trách nhiệm đánh giá lại kết quả rèn luyện của học sinh trên cơ sở mức độ đáp ứng yêu cầu cần đạt về phẩm chất và sự tiến bộ của học sinh theo quy định tại Điều này, làm căn cứ xếp loại kết quả rèn luyện học kỳ hoặc cả năm học, ghi nhận sự cố gắng, tiến bộ của học sinh trong học kỳ hoặc năm học." (Quy định kỷ luật học sinh hiện hành — Thông tư 19/2025/TT-BGDĐT — nằm ngoài phạm vi tra cứu này: **CHƯA XÁC MINH**.)

## 6. Điều 12, 13, 14 — Lên lớp, rèn luyện hè, kiểm tra lại (nguyên văn)

**Điều 12:**
> 1. Học sinh có đủ các điều kiện dưới đây thì được lên lớp hoặc được công nhận hoàn thành chương trình trung học cơ sở, chương trình trung học phổ thông:
> a) Kết quả rèn luyện cả năm học (bao gồm kết quả đánh giá lại sau khi rèn luyện trong kì nghỉ hè theo quy định tại Điều 13 Thông tư này) được đánh giá mức Đạt trở lên.
> b) Kết quả học tập cả năm học (bao gồm kết quả đánh giá lại các môn học theo quy định tại Điều 14 Thông tư này) được đánh giá mức Đạt trở lên.
> c) **Nghỉ học không quá 45 buổi trong một năm học (tính theo kế hoạch giáo dục 01 buổi/ngày được quy định trong Chương trình giáo dục phổ thông, bao gồm nghỉ học có phép và không phép, nghỉ học liên tục hoặc không liên tục).**
> 2. Trường hợp học sinh phải rèn luyện trong kì nghỉ hè thực hiện theo quy định tại Điều 13 Thông tư này; học sinh phải kiểm tra, đánh giá lại môn học trong kì nghỉ hè thực hiện theo quy định tại Điều 14 Thông tư này.
> 3. Học sinh không đáp ứng yêu cầu quy định tại khoản 1 Điều này thì không được lên lớp hoặc không được công nhận hoàn thành chương trình...
> 4. Đối với học sinh khuyết tật: Hiệu trưởng căn cứ kết quả đánh giá học sinh khuyết tật theo quy định tại Điều 11 Thông tư này để xét lên lớp...

(Lưu ý: trang tóm tắt của luatvietnam ghi nhầm "02 buổi/ngày"; nguyên văn Điều 12 là **01 buổi/ngày**, khớp cả 2 nguồn.)

**Điều 13 — Rèn luyện trong kì nghỉ hè:**
> 1. Học sinh có kết quả rèn luyện cả năm học được đánh giá mức Chưa đạt thì phải rèn luyện trong kì nghỉ hè.
> 2. Hình thức rèn luyện trong kì nghỉ hè do Hiệu trưởng quy định.
> 3. ... giáo viên chủ nhiệm giao nhiệm vụ rèn luyện trong kì nghỉ hè cho học sinh và thông báo đến cha mẹ học sinh. Cuối kì nghỉ hè, nếu nhiệm vụ rèn luyện được giáo viên chủ nhiệm đánh giá đã hoàn thành (có báo cáo về quá trình và kết quả thực hiện nhiệm vụ rèn luyện có chữ kí xác nhận của cha mẹ học sinh) thì giáo viên chủ nhiệm đề nghị Hiệu trưởng cho đánh giá lại kết quả rèn luyện cả năm học của học sinh. Kết quả đánh giá lại được sử dụng thay thế cho kết quả rèn luyện cả năm học để xét lên lớp...

Khoản 4 (TT89 Điều 18 bổ sung): lớp 9, lớp 12 kiểm tra/đánh giá lại trong hè "được bố trí linh hoạt về thời gian... không ảnh hưởng đến tiến độ tuyển sinh", Sở hướng dẫn hạn hoàn thành trước thời điểm xác nhận hoàn thành chương trình THCS.

**Điều 14 — Kiểm tra, đánh giá lại các môn học trong kì nghỉ hè (bản gốc TT22):**
> Đối với những học sinh chưa đủ điều kiện được lên lớp nhưng có kết quả rèn luyện cả năm học được đánh giá từ mức Đạt trở lên, kết quả học tập cả năm học được đánh giá mức Chưa đạt thì được đánh giá lại kết quả học tập các môn học được đánh giá mức Chưa đạt (đối với môn học đánh giá bằng nhận xét) và các môn học có **ĐTBmcn dưới 5,0 điểm** (đối với môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số). Kết quả đánh giá lại của môn học nào được sử dụng thay thế cho kết quả học tập cả năm học của môn học đó để xét lên lớp...

**Điều 14 bản mới (TT89 Điều 19, từ 01/12/2026)** — giữ nguyên nội dung trên ở khoản 1 (thêm "(bao gồm cả kết quả rèn luyện trong kỳ nghỉ hè)"); khoản 2 làm rõ: HS rèn luyện cả năm CĐ nhưng sau rèn luyện hè đạt từ Đạt trở lên "thì được ghi nhận có kết quả rèn luyện cả năm học từ mức Đạt trở lên và thuộc đối tượng được đánh giá lại kết quả học tập"; HS cả học tập và rèn luyện đều CĐ "mà chưa hoàn thành việc rèn luyện trong kỳ nghỉ hè hoặc có kết quả rèn luyện trong kỳ nghỉ hè chưa được đánh giá từ mức Đạt trở lên thì không thuộc đối tượng được đánh giá lại"; khoản 3: kết quả đánh giá lại từng môn thay thế kết quả cả năm môn đó để xét lên lớp.

**Suy ra cho engine:**
- Ở lại lớp thẳng (không được kiểm tra lại): nghỉ > 45 buổi; hoặc rèn luyện CĐ sau hè vẫn CĐ; hoặc (trước 01/12/2026) rèn luyện cả năm CĐ **và** học tập CĐ — theo TT89 chỉ còn khi rèn luyện hè không đạt.
- Diện kiểm tra lại: KQHT cả năm = CĐ (sau khi đã điều chỉnh mức Điều 9.3) **và** rèn luyện ≥ Đạt (kể cả sau hè). Môn phải kiểm tra lại = mọi môn nhận xét CĐ cả năm + mọi môn điểm số ĐTBmcn < 5,0. Sau kiểm tra lại, tính lại mức KQHT cả năm với điểm mới; ≥ Đạt → lên lớp.
- HS có 1 môn < 5,0 (nhưng ≥ 3,5) và vẫn đạt mức Đạt thì **lên lớp, không phải kiểm tra lại**.
- Cảnh báo "điểm dưới 5" của app: ngưỡng pháp lý liên quan là **ĐTBmcn < 5,0** (kiểm tra lại), **ĐTBmhk/ĐTBmcn < 3,5** (chặn mức Đạt), và **< 6,5 / < 8,0** (chặn Khá/Tốt).

## 7. Điều 15 — Khen thưởng (nguyên văn)

> 1. Hiệu trưởng tặng giấy khen cho học sinh
> a) Khen thưởng cuối năm học
> - Khen thưởng danh hiệu **"Học sinh Xuất sắc"** đối với những học sinh có kết quả rèn luyện cả năm học được đánh giá mức Tốt, kết quả học tập cả năm học được đánh giá mức Tốt và có **ít nhất 06 (sáu) môn học được đánh giá bằng nhận xét kết hợp với đánh giá bằng điểm số có ĐTBmcn đạt từ 9,0 điểm trở lên**.
> - Khen thưởng danh hiệu **"Học sinh Giỏi"** đối với những học sinh có kết quả rèn luyện cả năm học được đánh giá mức Tốt và kết quả học tập cả năm học được đánh giá mức Tốt.
> b) Khen thưởng học sinh có thành tích đột xuất trong rèn luyện và học tập trong năm học.
> 2. Học sinh có thành tích đặc biệt được nhà trường xem xét, đề nghị cấp trên khen thưởng.

Xác nhận độc lập: https://luatvietnam.vn/tin-phap-luat/cach-xet-diem-hoc-sinh-gioi-cach-xet-diem-hoc-sinh-xuat-sac-230-32474-article.html. Không có danh hiệu "Học sinh Tiên tiến"; không khen theo học kì (chỉ cuối năm); "Xuất sắc" là tập con của "Giỏi" (HS Xuất sắc không đồng thời nhận HS Giỏi — thực hành thông thường, văn bản không nói rõ: **CHƯA XÁC MINH**).

## 8. Trách nhiệm GVCN, GV môn học, Hiệu trưởng (Điều 18–20, nguyên văn Điều 20)

**Điều 20. Trách nhiệm của giáo viên chủ nhiệm**
> 1. Giúp Hiệu trưởng quản lí việc đánh giá học sinh của lớp học theo quy định của Thông tư này.
> 2. Xác nhận việc sửa chữa điểm, sửa chữa mức đánh giá của giáo viên môn học; tổng hợp kết quả rèn luyện và học tập của học sinh từng học kì, cả năm học trong Sổ theo dõi và đánh giá học sinh (theo lớp học), Học bạ học sinh.
> 3. Đánh giá kết quả rèn luyện từng học kì và cả năm học của học sinh; lập danh sách học sinh được lên lớp, đánh giá lại các môn học, rèn luyện trong kì nghỉ hè, không được lên lớp, được khen thưởng.
> 4. Ghi hoặc nhập kết quả đánh giá của mỗi học sinh vào sổ theo dõi và đánh giá học sinh (theo lớp học), Học bạ học sinh:
> a) Nội dung nhận xét về kết quả rèn luyện và học tập của học sinh; mức đánh giá kết quả rèn luyện và học tập của học sinh.
> b) Kết quả được lên lớp hoặc không được lên lớp; được công nhận hoàn thành chương trình ... hoặc không ...; khen thưởng.
> 5. Hướng dẫn học sinh tự nhận xét trong quá trình rèn luyện và học tập. Phối hợp với giáo viên môn học, Đội Thiếu niên Tiền phong Hồ Chí Minh, Đoàn Thanh niên Cộng sản Hồ Chí Minh, Ban Đại diện cha mẹ học sinh lớp và các cơ quan, tổ chức, cá nhân có liên quan để giáo dục học sinh và tiếp nhận thông tin phản hồi về quá trình rèn luyện và học tập của học sinh.
> 6. **Thông báo riêng cho cha mẹ học sinh về quá trình, kết quả rèn luyện và học tập của học sinh.** (→ căn cứ pháp lý cho tính năng gửi Zalo riêng từng phụ huynh; "riêng" = không công khai điểm HS trước lớp/nhóm chung.)

TT89 Điều 23: từ 01/12/2026 thay cụm "Học bạ học sinh" bằng "Học bạ số theo quy định" tại khoản 3, 5 Điều 18, khoản 2 Điều 19, khoản 2 và 4 Điều 20.

**Điều 19 (GV môn học):** thực hiện ĐGtx, tham gia ĐGđk; "trực tiếp ghi hoặc nhập điểm, mức đánh giá vào Sổ theo dõi..."; "Tính điểm trung bình môn học (đối với các môn học kết hợp đánh giá bằng nhận xét và đánh giá bằng điểm số); tổng hợp mức đánh giá (đối với các môn học đánh giá bằng nhận xét) theo học kì, cả năm học"; "Cung cấp thông tin nhận xét về kết quả rèn luyện của học sinh ... cho giáo viên chủ nhiệm."
**Điều 18 (Hiệu trưởng):** "hàng tháng ghi nhận xét và ký xác nhận vào sổ theo dõi và đánh giá học sinh (theo lớp học)"; "phê duyệt việc sửa chữa điểm, sửa chữa mức đánh giá của giáo viên môn học khi đã có xác nhận của giáo viên chủ nhiệm"; tổ chức kiểm tra lại; xét duyệt danh sách lên lớp/khen thưởng; từ 01/12/2026 thêm khoản 7 (đề chung lớp 9, 12).
→ **Phân quyền app:** GV bộ môn nhập điểm & ĐTBm; GVCN xác nhận sửa điểm, nhập mức rèn luyện, tổng hợp, lập danh sách; Hiệu trưởng phê duyệt. Mọi sửa điểm cần log (ai sửa, GVCN xác nhận, HT phê duyệt).

## 9. Miễn học phần thực hành / miễn môn (Điều 10, 11)

**Điều 10 (nguyên văn, có sửa cụm từ bởi TT10/2025):**
> 1. Học sinh gặp khó khăn trong học tập do mắc bệnh mãn tính, bị khuyết tật, bị tai nạn hoặc bị bệnh phải điều trị được miễn học phần thực hành môn Giáo dục thể chất, Giáo dục quốc phòng và an ninh.
> 2. Hồ sơ xin miễn ... gồm có: Đơn xin miễn học của học sinh và bệnh án hoặc giấy chứng nhận thương tật do bệnh viện từ cấp huyện trở lên cấp. [TT10/2025 khoản 5 Điều 8: thay "bệnh viện từ cấp huyện trở lên" bằng **"cơ sở y tế có thẩm quyền"**]
> 3. ... do bị ốm đau hoặc tai nạn chỉ áp dụng trong năm học; ... bệnh mãn tính, khuyết tật hoặc thương tật lâu dài được áp dụng cho cả năm học hoặc cả cấp học. Hiệu trưởng nhà trường cho phép ... theo từng học kì hoặc từng năm học.
> 4. Đối với học sinh được miễn học phần thực hành ... **được kiểm tra, đánh giá thay thế bằng nội dung lý thuyết để có đủ số lần kiểm tra, đánh giá theo quy định.**

→ Không có "miễn đánh giá" GDTC: HS vẫn có đủ Đ/CĐ các lần, kết quả xét bình thường. Không có cơ chế miễn cho các môn khác ngoài Điều 11.

**Điều 11 (gốc):** HS khuyết tật hòa nhập: môn có khả năng đáp ứng → đánh giá như HS bình thường "nhưng có giảm nhẹ yêu cầu"; môn không đáp ứng → đánh giá theo Kế hoạch giáo dục cá nhân, "không kiểm tra, đánh giá những nội dung môn học hoặc môn học được miễn". Hiệu trưởng xét lên lớp riêng (Điều 12.4).
**Điều 11 mới (TT89 Điều 17, từ 01/12/2026):** dẫn chiếu khoản 1–3 Điều 8 TT27/2020 (sửa bởi TT89 Điều 2): môn được miễn trong KHGD cá nhân → "được miễn việc kiểm tra, đánh giá, ghi **'Miễn'** trong Học bạ số"; GV được điều chỉnh số câu hỏi, thời gian; đánh giá "dựa trên sự tiến bộ của chính bản thân học sinh khuyết tật; không so sánh".
→ **Engine:** cần trạng thái môn `MIEN` (loại khỏi mọi phép đếm môn ở Điều 9.2) chỉ áp dụng cho HS khuyết tật có KHGD cá nhân; cờ HS khuyết tật → không tự động xét lên lớp (HT quyết định).

## 10. Lộ trình áp dụng (Điều 21, nguyên văn)

> 1. Thông tư này có hiệu lực thi hành kể từ ngày 05 tháng 9 năm 2021 và thực hiện theo lộ trình sau:
> - Từ năm học 2021-2022 đối với lớp 6.
> - Từ năm học 2022-2023 đối với lớp 7 và lớp 10.
> - Từ năm học 2023-2024 đối với lớp 8 và lớp 11.
> - Từ năm học 2024-2025 đối với lớp 9 và lớp 12.
> 2. Thông tư này thay thế Thông tư số 58/2011/TT-BGDĐT ... và Thông tư số 26/2020/TT-BGDĐT ..., theo lộ trình quy định tại khoản 1 Điều này.

→ Từ năm học 2024-2025 toàn bộ lớp 6–12 áp dụng TT22. **Năm học 2026-2027: toàn bộ THCS áp dụng TT22** (đã sửa bởi TT10/2025; từ 01/12/2026 thêm TT89/2026 — tức giữa HK I). App không cần hỗ trợ TT58.

## 11. Hồ sơ đánh giá (Phụ lục TT22; Điều 16–20)

Ba loại hồ sơ theo mẫu Phụ lục: **(1) Sổ theo dõi và đánh giá học sinh (theo lớp học)**, **(2) Sổ theo dõi và đánh giá học sinh (của giáo viên)**, **(3) Học bạ học sinh** (THCS và THPT riêng). Hồ sơ điện tử do Sở hướng dẫn "theo lộ trình phù hợp... bảo đảm tính hợp pháp" (Điều 16.2). Từ 01/12/2026: **Học bạ số** thay Học bạ giấy theo lộ trình của Bộ (TT89 Điều 22, 25); hướng dẫn ghi bút/mực đỏ/ký đóng dấu chỉ còn cho Học bạ giấy chuyển tiếp.

**Cấu trúc sổ của giáo viên (mẫu THCS):**
- Môn nhận xét: cột `Thường xuyên | Giữa kì | Cuối kì | Học kì | Cả năm` (Đ/CĐ), `Mức đánh giá lại (Học kì/Cả năm)`, `Nhận xét sự tiến bộ, ưu điểm nổi bật, hạn chế chủ yếu`; dòng "Tổng hợp: Đạt: ... Chưa đạt: ...".
- Môn điểm số HK I: `ĐĐGtx | ĐĐGgk | ĐĐGck | ĐTBmhkI | Nhận xét`; HK II: `ĐĐGtx | ĐĐGgk | ĐĐGck | ĐTBmhkII | ĐTBmcn | Đánh giá lại | Nhận xét`.
- Hướng dẫn: "Không ghi bằng mực đỏ (trừ trường hợp sửa chữa)... Khi sửa chữa dùng bút đỏ gạch ngang nội dung cũ, ghi nội dung mới vào phía trên bên phải..., ký xác nhận".

**Học bạ THCS — GVCN ghi (nguyên văn mục 3 "Hướng dẫn sử dụng Học bạ"):**
> - Tiếp nhận và bàn giao lại Học bạ học sinh với văn phòng nhà trường.
> - Đôn đốc việc ghi vào Học bạ điểm trung bình môn học hoặc mức đánh giá kết quả học tập của học sinh của giáo viên môn học.
> - Ghi đầy đủ các nội dung trên trang 1, nội dung ở phần đầu các trang tiếp theo, nhận xét kết quả rèn luyện và học tập của học sinh theo từng năm học.
> - Ghi kết quả tổng hợp đánh giá; mức đánh giá lại môn học hoặc rèn luyện thêm trong kì nghỉ hè (nếu có); đánh giá mức độ hoàn thành nhiệm vụ đối với học sinh phải rèn luyện thêm trong kì nghỉ hè (nếu có).
> - Ghi rõ được lên lớp hoặc không được lên lớp; hoàn thành hoặc chưa hoàn thành chương trình trung học cơ sở; chứng chỉ (nếu có), kết quả tham gia các cuộc thi (nếu có), khen thưởng (nếu có).
> - Ghi nhận xét sự tiến bộ, ưu điểm nổi bật, hạn chế chủ yếu và những biểu hiện nổi bật của học sinh trong quá trình rèn luyện và học tập; những vấn đề cần quan tâm giúp đỡ thêm trong quá trình rèn luyện và học tập.

Trang kết quả năm học trong Học bạ gồm bảng: `Học kì | Mức đánh giá (Kết quả rèn luyện, Kết quả học tập) | Tổng số buổi nghỉ học cả năm học | Mức đánh giá sau đánh giá lại/rèn luyện hè | Được lên lớp / Không được lên lớp`; mục "Nếu là lớp cuối cấp thì ghi Hoàn thành hay không hoàn thành chương trình THCS"; "KẾT QUẢ RÈN LUYỆN TRONG KÌ NGHỈ HÈ (Nếu có)"; "NHẬN XÉT CỦA GIÁO VIÊN CHỦ NHIỆM". Trang 1: họ tên, giới tính, ngày sinh, nơi sinh, dân tộc, đối tượng, chỗ ở, cha/mẹ/người giám hộ + nghề nghiệp, số sổ đăng bộ PCGD; dòng địa danh "Huyện/Quận/Thị xã/Thành phố" → thay bằng **"Xã/phường/đặc khu"** (TT10/2025 khoản 5 Điều 8).

Thứ tự môn trong Học bạ THCS: Ngữ văn; Toán; Ngoại ngữ 1; Giáo dục công dân; Lịch sử và Địa lí; Khoa học tự nhiên; Công nghệ; Tin học; Giáo dục thể chất; Nghệ thuật; Hoạt động trải nghiệm, hướng nghiệp; Nội dung giáo dục của địa phương; Tiếng dân tộc thiểu số; Ngoại ngữ 2.

---

## BẢNG TRA NHANH — mọi ngưỡng số

| Hạng mục | Giá trị | Điều khoản |
|---|---|---|
| Thang điểm | 10; quy đổi về 10 nếu dùng thang khác | Đ5.3b |
| Làm tròn | 1 chữ số thập phân (ĐĐG và ĐTBm); phương pháp làm tròn không quy định | Đ5.3b |
| Môn nhận xét | GDTC, Nghệ thuật (ÂN, MT), NDGDĐP, HĐTN-HN → Đ/CĐ | Đ5.3a |
| ĐGtx môn nhận xét | 2 lần/HK (Nghệ thuật: 1 ÂN + 1 MT) | Đ6.2a; CV3699 |
| ĐĐGtx môn điểm số | 35 tiết/năm → 2; >35–70 → 3; >70 → 4 | Đ6.2b |
| ĐGđk mỗi HK | 1 giữa kì + 1 cuối kì (mọi môn) | Đ7.2, 7.3 |
| Thời gian bài KT | ≤70 tiết/năm: 45'; >70 tiết: 60–90'; môn chuyên ≤120' | Đ7.1 |
| Thiếu bài không bù | 0 điểm / CĐ | Đ7.5 |
| Sự cố KT trên máy | xử lý ≤ 07 ngày làm việc (từ 01/12/2026) | Đ7.6 (TT89) |
| ĐTBmhk | (ΣĐĐGtx + 2·GK + 3·CK) / (số ĐĐGtx + 5) | Đ9.1b |
| ĐTBmcn | (ĐTBmhkI + 2·ĐTBmhkII) / 3 | Đ9.1b |
| Môn nhận xét HK Đ | đủ số lần (2 tx + GK + CK) và tất cả Đ | Đ9.1a |
| Môn nhận xét cả năm | = kết quả HK II | Đ9.1a |
| Nghệ thuật Đ (1 lần KT) | cả ÂN và MT đều Đ | CV3699 |
| Học tập **Tốt** | mọi môn NX Đ; mọi môn điểm ≥ 6,5; ≥ 6 môn ≥ 8,0 | Đ9.2a |
| Học tập **Khá** | mọi môn NX Đ; mọi môn điểm ≥ 5,0; ≥ 6 môn ≥ 6,5 | Đ9.2b |
| Học tập **Đạt** | ≤ 1 môn NX CĐ; ≥ 6 môn điểm ≥ 5,0; không môn nào < 3,5 | Đ9.2c |
| Học tập **Chưa đạt** | còn lại | Đ9.2d |
| Điều chỉnh mức | tụt ≥ 2 mức so với Tốt/Khá chỉ do 1 môn → lên 1 mức liền kề | Đ9.3 |
| Rèn luyện HK | Tốt / Khá / Đạt / Chưa đạt (định tính, GVCN quyết) | Đ8.2a |
| Rèn luyện cả năm | theo bảng 16 tổ hợp (mục 5) | Đ8.2b |
| Lên lớp | RL cả năm ≥ Đạt; HT cả năm ≥ Đạt; nghỉ ≤ 45 buổi/năm (01 buổi/ngày, có phép + không phép, liên tục hoặc không) | Đ12.1 |
| Ở lại thẳng | nghỉ > 45 buổi; hoặc RL CĐ không đạt sau rèn luyện hè | Đ12, 13, 14 |
| Rèn luyện hè | RL cả năm CĐ → rèn luyện hè; GVCN giao nhiệm vụ, báo cha mẹ; đánh giá lại thay kết quả cả năm | Đ13 |
| Kiểm tra lại | HT cả năm CĐ và RL ≥ Đạt (kể cả sau hè) → KT lại môn NX CĐ và môn ĐTBmcn < 5,0; kết quả thay cho cả năm môn đó | Đ14 (TT89 Đ19) |
| HS Giỏi | RL cả năm Tốt + HT cả năm Tốt | Đ15.1a |
| HS Xuất sắc | HS Giỏi + ≥ 6 môn điểm số ĐTBmcn ≥ 9,0 | Đ15.1a |
| Khen đột xuất | thành tích đột xuất trong năm học (HT); đặc biệt → đề nghị cấp trên | Đ15.1b, 15.2 |
| Miễn thực hành GDTC/GDQPAN | bệnh mãn tính, khuyết tật, tai nạn, bệnh điều trị; KT thay bằng lý thuyết đủ số lần | Đ10 |
| HS khuyết tật | đánh giá theo KHGD cá nhân; môn miễn ghi "Miễn" (Học bạ số, từ 01/12/2026); HT xét lên lớp | Đ11, Đ12.4 |
| Lộ trình | 2021-22: L6; 2022-23: L7, L10; 2023-24: L8, L11; 2024-25: L9, L12 → 2026-27 toàn bộ THCS | Đ21 |
| Hiệu lực | TT22: 05/9/2021; TT10/2025: 01/7/2025; TT89/2026: 01/12/2026 | — |
| Đề chung Sở | lớp 9, 12: cuối HK I, cuối HK II, một số môn điểm số Sở chọn (từ 01/12/2026) | Đ16.5, Đ18.7 (TT89) |
| GVCN ↔ phụ huynh | "Thông báo riêng cho cha mẹ học sinh về quá trình, kết quả rèn luyện và học tập" | Đ20.6 |

## Các điểm CHƯA XÁC MINH / cần quyết định thiết kế
1. Phương pháp làm tròn (half-up vs half-even) và việc ĐTBmcn tính từ ĐTBmhk đã làm tròn hay chưa — văn bản không quy định.
2. Thuật toán chính xác xác định "chỉ do duy nhất 01 môn" ở Điều 9.3 — văn bản chỉ nêu nguyên tắc.
3. Số tiết/môn sau TT 17/2025/TT-BGDĐT — không tìm thấy thay đổi, nhưng chưa đọc được toàn văn phụ lục.
4. HS Xuất sắc có đồng thời được ghi HS Giỏi hay không — văn bản không nói.
5. Thông tư 19/2025/TT-BGDĐT (khen thưởng, kỷ luật học sinh) liên quan Điều 8 khoản 3 mới — ngoài phạm vi tra cứu này.
6. Toàn văn TT 10/2025 chỉ xem được qua tóm tắt hoatieu.vn (vbpl.moj.gov.vn bị chặn); nội dung thay cụm từ và chuyển thẩm quyền Phòng GDĐT → UBND cấp xã khớp với chú thích trên trang luatvietnam của TT22.

## Nguồn
- Toàn văn TT22/2021: https://luatvietnam.vn/giao-duc/thong-tu-22-2021-tt-bgddt-207846-d1.html
- Đối chiếu Điều 9, 12, 14 nguyên văn: https://giaoduc.net.vn/danh-gia-theo-thong-tu-22-chi-co-2-truong-hop-hoc-sinh-luu-ban-post226790.gd
- Đối chiếu Điều 8: https://hoatieu.vn/phap-luat/quy-dinh-moi-ve-danh-gia-xep-loai-hoc-sinh-thcs-thpt-203455; Điều 9.2, 12: https://luatvietnam.vn/tin-phap-luat/diem-moi-trong-danh-gia-hoc-sinh-thcs-thpt-230-32391-article.html; Điều 15: https://luatvietnam.vn/tin-phap-luat/cach-xet-diem-hoc-sinh-gioi-cach-xet-diem-hoc-sinh-xuat-sac-230-32474-article.html
- Toàn văn TT89/2026: https://luatvietnam.vn/giao-duc/thong-tu-89-2026-tt-bgddt-451705-d1.html; báo chí: https://giaoduc.net.vn/mot-so-diem-moi-ve-danh-gia-hoc-sinh-thcs-thpt-co-hieu-luc-tu-ky-ii-giao-vien-can-biet-post263509.gd, https://giaoduc.net.vn/nhieu-diem-moi-trong-quy-dinh-danh-gia-hoc-sinh-tieu-hoc-thcs-va-thpt-post263503.gd, https://baolamdong.vn/thong-tu-89-2026-tt-bgddt-sua-doi-bo-sung-quy-dinh-ve-danh-gia-hoc-sinh-cac-cap-hoc-470298.html, https://xaydungchinhsach.chinhphu.vn/thong-tu-89-2026-tt-bgddt-sua-doi-bo-sung-quy-dinh-ve-danh-gia-hoc-sinh-cac-cap-hoc-119261020155918241.htm
- TT10/2025: https://hoatieu.vn/phap-luat/thong-tu-10-2025-tt-bgddt-234584
- Công văn 3699/BGDĐT-GDTrH (Nghệ thuật, LS&ĐL, HĐTN-HN, NDGDĐP): https://luatvietnam.vn/giao-duc/cong-van-3699-bgddt-gdtrh-208404-d6.html
- Số tiết CT GDPT 2018 (TT32/2018): https://hoatieu.vn/bieu-mau/tong-so-tiet-hoc-cua-tung-cap-hoc-trong-chuong-trinh-giao-duc-pho-thong-moi-126036
- TT17/2025: https://luatvietnam.vn/giao-duc/thong-tu-17-2025-tt-bgddt-411392-d1.html