# Phụ kiện trước bàn giao · chờ Workshop

Ngày 25/12/2026. Phạm vi bàn giao là màn chi tiết hợp đồng Sales và các API Sales phục vụ màn này.

## Bản đã push

- Nhánh `feature/fe-sales-contracts-payments-reports`, commit `fce55fb6f3a73395f2b58eb655f424dca5ea9bd8`, tác giả `thanhvannpg@gmail.com`.
- Đã đối chiếu SHA trên origin. Kiểm tra mô phỏng bằng `git merge-tree` với `origin/develop` tại `c50b39a9e3f1258cb4cbcb4c5c4b9c5336122f19` trả exit 0. Kết quả áp dụng cho đúng hai commit này.

## Phần Sales đã bàn giao

Trên chi tiết hợp đồng, nhân viên phụ trách hoặc quản lý có thể tạo và sửa nháp, gửi yêu cầu sang Workshop và đồng bộ trạng thái. Khi sửa, FE gửi revision lúc mở nháp. Khi thử gửi lại sau lỗi, FE dùng lại khóa của lần gửi trước. Khi Workshop xác nhận tiếp nhận, Sales hiển thị đã gửi. Điều kiện bàn giao lấy từ `handoverGateSatisfied` của BE.

| Kiểm tra | Kết quả và phạm vi |
|---|---|
| Vitest tập trung, Node 22 | 8/8 PASS trong lượt đóng gói. Gồm 4 ca màn phụ kiện, 3 ca client hợp đồng và 1 ca danh sách hợp đồng. Test danh sách đã dùng nhãn “Chưa ghi nhận thanh toán (theo Sales)”. |
| TypeScript | PASS cho packages/sales, Staff Portal và Admin Portal. |
| BE Sales | Theo log kiểm thử trước đó, 60/60 PASS ở các lớp controller, quyền, service phụ kiện và bàn giao. Commit này chỉ thay đổi FE và test FE. |
| Trình duyệt Sales cô lập | Tạo nháp trả 201. Theo báo cáo lượt chạy, sửa trả 200 và revision lên 1. Runner dừng khi tìm ghi chú trên thẻ tóm tắt sau khi đóng form. Các bước gửi gặp 503, thử lại và kiểm tra chặn bàn giao 422 chưa được nghiệm thu trong lượt trình duyệt này. |

Bằng chứng local của lượt trước nằm tại `%TEMP%\mekong-sales-acc-focus-20261225\` (log Maven và trình duyệt). Log Vitest cũ trong thư mục này có trước lần sửa nhãn.

## Chờ BE Workshop xác nhận

Trên fixture liên module `HDMB-2026-0208`, yêu cầu `cc31ed76-7e51-4fa9-8809-114c2b00a08e` đã gửi thành công. Sales chặn bàn giao với `422 HANDOVER_ACCESSORIES_NOT_READY`. Workshop đánh giá giá thành công, nhưng `POST /api/v1/services/job-cards` trả `404 VEHICLE_NOT_FOUND` cho VIN `MR2KUAAG2N0057258`.

**Câu hỏi cho BE Workshop:** Với xe chưa bàn giao, bên nào tạo hồ sơ xe trong xưởng, ở bước nào và qua API nào? Có dùng `POST /api/v1/services/customer-vehicles` cho VIN và khách hàng của hợp đồng này hay có quy trình riêng?

## Điểm tiếp tục nghiệm thu

1. Với fixture Sales-only, kiểm tra ghi chú đã lưu bằng cách mở lại form sửa hoặc đọc GET của yêu cầu. Tiếp tục từ bản nháp còn lưu để kiểm tra 503, khóa gửi lại và 422.
2. Khi Workshop xác nhận quy trình, kiểm tra fixture liên module còn tồn tại rồi tiếp tục ở bước tạo Job Card. Theo dõi thiếu hàng, dời lịch, xử lý Parts và QC. Sau mỗi thay đổi, đối chiếu snapshot Workshop với Sales sau đồng bộ. Kiểm tra quyền từng vai trò và chỉ hoàn tất bàn giao khi BE xác nhận đủ điều kiện.
3. Mỗi lượt E2E tối đa 20 phút gồm cả chuẩn bị, preflight tối đa 5 phút, HTTP tối đa 10 giây, từng bước UI tối đa 15 giây. Chỉ thử lại một lần trong lượt sau khi xác định nguyên nhân. Lưu bước cuối đã qua, lỗi đầu tiên, ID và log khi dừng.
