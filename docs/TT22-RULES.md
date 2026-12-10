# Quy tắc TT22/2021/TT-BGDĐT áp dụng trong ứng dụng (bản tra nhanh)

Nguồn: toàn văn Thông tư 22/2021/TT-BGDĐT (hiệu lực 05/9/2021; áp dụng toàn bộ THCS từ năm học 2024-2025), đã đối chiếu các sửa đổi:
Thông tư 10/2025/TT-BGDĐT (01/7/2025 – chỉ đổi thẩm quyền, cụm từ) và Thông tư 89/2026/TT-BGDĐT (16/10/2026, **hiệu lực 01/12/2026** – không đổi công thức
tính điểm/xếp mức; bổ sung kiểm tra trên máy tính, đánh giá lại rèn luyện sau kỷ luật, Học bạ số, đề chung Sở cho lớp 9). Công văn 3699/BGDĐT-GDTrH (27/8/2021)
hướng dẫn môn Nghệ thuật, Lịch sử và Địa lí, HĐTN-HN, GD địa phương. Chi tiết, trích dẫn và nguồn: `docs/research/tt22-2021-dac-ta.md`.

## 1. Hình thức đánh giá (Điều 5)
| Nhóm | Môn (THCS, CT GDPT 2018) | Kết quả |
|---|---|---|
| Nhận xét | Giáo dục thể chất; Nghệ thuật (Âm nhạc, Mĩ thuật); Hoạt động trải nghiệm, hướng nghiệp; Nội dung giáo dục của địa phương | Đạt (Đ) / Chưa đạt (CĐ) |
| Nhận xét kết hợp điểm số | Ngữ văn, Toán, Ngoại ngữ 1, GDCD, Lịch sử và Địa lí, KHTN, Công nghệ, Tin học (+ tự chọn: Tiếng DTTS, Ngoại ngữ 2) | thang 10, **1 chữ số thập phân sau khi làm tròn** |

Ứng dụng làm tròn **nửa lên** (half-up) bằng số học nguyên; Thông tư không quy định phương pháp làm tròn. ĐTBmcn tính từ ĐTBmhk đã làm tròn (giống sổ điểm).

## 2. Số lần đánh giá mỗi học kì (Điều 6, 7)
| Môn | ĐĐGtx | Giữa kì | Cuối kì |
|---|---|---|---|
| Nhận xét (mọi môn) | 2 lần (Nghệ thuật: 1 Âm nhạc + 1 Mĩ thuật) | 1 | 1 |
| Điểm số, 35 tiết/năm | 2 | 1 | 1 |
| Điểm số, trên 35 đến 70 tiết/năm | 3 | 1 | 1 |
| Điểm số, trên 70 tiết/năm | 4 | 1 | 1 |

Số tiết/năm THCS (TT32/2018): Ngữ văn 140, Toán 140, Ngoại ngữ 1 105, GDCD 35, LS&ĐL 105, KHTN 140, Công nghệ 35 (lớp 6–7) / **52 (lớp 8–9)**, Tin học 35,
GDTC 70, Nghệ thuật 70, HĐTN-HN 105, GDĐP 35. Số ĐĐGtx được suy ra tự động nhưng GVCN có thể sửa trong Cài đặt → Môn học.
Học sinh thiếu bài kiểm tra mà không kiểm tra bù (Điều 7.5) nhận **0 điểm / CĐ** – ứng dụng chỉ báo "thiếu", giáo viên tự nhập 0.

## 3. Công thức (Điều 9 khoản 1)
- `ĐTBmhk = (Tổng ĐĐGtx + 2 × ĐĐGgk + 3 × ĐĐGck) / (Số ĐĐGtx + 5)`
- `ĐTBmcn = (ĐTBmhkI + 2 × ĐTBmhkII) / 3`
- Môn nhận xét – học kì: **Đ** khi có đủ số lần đánh giá và tất cả đều Đ; còn lại CĐ. **Cả năm = kết quả học kì II.**
- Nghệ thuật: mỗi lần giữa kì/cuối kì là Đ khi cả hai nội dung Âm nhạc, Mĩ thuật đều Đ (CV 3699).

## 4. Mức kết quả học tập (Điều 9 khoản 2, 3)
| Mức | Môn nhận xét | Môn điểm số |
|---|---|---|
| **Tốt** | tất cả Đ | tất cả ≥ 6,5 **và** ít nhất 6 môn ≥ 8,0 |
| **Khá** | tất cả Đ | tất cả ≥ 5,0 **và** ít nhất 6 môn ≥ 6,5 |
| **Đạt** | nhiều nhất 1 môn CĐ | ít nhất 6 môn ≥ 5,0 **và** không môn nào < 3,5 |
| **Chưa đạt** | các trường hợp còn lại | |

**Điều chỉnh (khoản 3)**: nếu mức bị thấp xuống **từ 2 mức trở lên** so với mức Tốt/Khá lẽ ra đạt **chỉ do duy nhất 1 môn** → điều chỉnh **lên mức liền kề**.
Thuật toán của ứng dụng: tính mức thô L; với từng môn s tính mức L_s khi bỏ môn s; nếu tồn tại s có rank(L_s) − rank(L) ≥ 2 thì mức = L + 1, ghi rõ môn gây điều chỉnh.
Ví dụ: 7 môn ≥ 8,0, 1 môn 3,4 → thô Chưa đạt → điều chỉnh **Đạt**; 1 môn 4,9 → thô Đạt → điều chỉnh **Khá**; 1 môn nhận xét CĐ còn lại đều ≥ 8,0 → thô Đạt → **Khá**.

## 5. Kết quả rèn luyện (Điều 8)
GVCN xếp mức từng học kì (Tốt/Khá/Đạt/Chưa đạt) theo yêu cầu cần đạt về phẩm chất, tham khảo GV bộ môn, phụ huynh, tự nhận xét của học sinh.
**Không có ngưỡng số lần vi phạm** – gợi ý của ứng dụng chỉ để tham khảo. Cả năm:

| HK I \ HK II | Tốt | Khá | Đạt | Chưa đạt |
|---|---|---|---|---|
| **Tốt** | Tốt | Khá | Khá | Chưa đạt |
| **Khá** | Tốt | Khá | Đạt | Chưa đạt |
| **Đạt** | Khá | Khá | Đạt | Chưa đạt |
| **Chưa đạt** | Khá | Đạt | Đạt | Chưa đạt |

Từ 01/12/2026 (TT89): học sinh hoàn thành chấp hành kỷ luật được GVCN **đánh giá lại kết quả rèn luyện** ghi nhận sự tiến bộ.

## 6. Khen thưởng (Điều 15) – chỉ cuối năm
- **Học sinh Xuất sắc**: rèn luyện cả năm Tốt, học tập cả năm Tốt, **≥ 6 môn điểm số có ĐTBmcn ≥ 9,0**.
- **Học sinh Giỏi**: rèn luyện cả năm Tốt, học tập cả năm Tốt.
- Khen thưởng thành tích đột xuất (ghi nhận thủ công). Các hình thức tuyên dương theo TT19/2025: trước lớp, trước toàn trường, giấy khen hiệu trưởng, thư khen, khác.

## 7. Lên lớp – rèn luyện hè – kiểm tra lại (Điều 12, 13, 14)
- **Lên lớp**: rèn luyện cả năm ≥ Đạt (kể cả sau rèn luyện hè), học tập cả năm ≥ Đạt (kể cả sau kiểm tra lại), **nghỉ ≤ 45 buổi/năm** (1 buổi/ngày, có phép + không phép, liên tục hoặc không).
- **Nghỉ > 45 buổi** → không được lên lớp (không có cơ chế đánh giá lại).
- **Rèn luyện cả năm Chưa đạt** → rèn luyện trong hè; GVCN giao nhiệm vụ, thông báo cha mẹ; kết quả đánh giá lại thay cho cả năm.
- **Học tập cả năm Chưa đạt** (và rèn luyện ≥ Đạt, kể cả sau hè) → kiểm tra lại các môn nhận xét CĐ và các môn điểm số có **ĐTBmcn < 5,0**; kết quả thay cho cả năm của môn đó rồi xét lại mức.
- Học sinh có 1 môn < 5,0 nhưng vẫn ở mức Đạt → lên lớp, không phải kiểm tra lại.

## 8. Cảnh báo "điểm dưới 5" của ứng dụng
Ngưỡng mặc định 5,0 (sửa được). Các ngưỡng pháp lý liên quan: ĐTBmcn < 5,0 (kiểm tra lại), ĐTBm < 3,5 (chặn mức Đạt), < 6,5 (chặn Khá), < 8,0 (chặn Tốt).

## 9. Trách nhiệm GVCN (Điều 20) – cơ sở của các tính năng
Tổng hợp kết quả rèn luyện/học tập từng kì, cả năm; đánh giá rèn luyện; lập danh sách lên lớp/kiểm tra lại/rèn luyện hè/không lên lớp/khen thưởng;
**thông báo riêng cho cha mẹ học sinh** về quá trình, kết quả rèn luyện và học tập (→ gửi tin cá nhân từng phụ huynh, không công khai trong nhóm lớp).
