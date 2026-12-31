package com.mekong.parts.service;

import com.mekong.parts.dto.JobCardOutboundPreviewDTO;
import com.mekong.parts.dto.JobCardPartResponseDTO;
import com.mekong.parts.dto.ReservationPartResponse;

import java.util.List;
import java.util.UUID;

/**
 * Service nghiệp vụ quản lý xuất kho phụ tùng theo Lệnh sửa chữa (Workshop Stock Outbound).
 */
public interface JobCardOutboundService {

    /**
     * Tra cứu danh sách các dòng phụ tùng thuộc một Lệnh sửa chữa (Job Card).
     *
     * @param jobCardId Định danh UUID của Lệnh sửa chữa
     * @return Danh sách các dòng phụ tùng chi tiết (kèm thông tin SKU, tên, số lượng, trạng thái)
     */
    List<JobCardPartResponseDTO> getJobCardParts(UUID jobCardId);

    List<ReservationPartResponse> getReservationParts(UUID jobCardId, UUID quotationId, int version);

    /**
     * Xem trước (Preview) khả năng cấp phát phụ tùng cho Lệnh sửa chữa dựa trên tồn kho thực tế.
     * Phương thức chỉ đọc (Read-only), tuyệt đối không thay đổi tồn kho hay dữ liệu database.
     *
     * @param jobCardId Định danh UUID của Lệnh sửa chữa
     * @return Kết quả xem trước phân tích từng dòng phụ tùng (đủ hàng, thiếu hàng, đã cấp phát đủ, chưa duyệt)
     */
    JobCardOutboundPreviewDTO previewOutbound(UUID jobCardId);

    /**
     * Đặt giữ chỗ phụ tùng cho Lệnh sửa chữa theo quy tắc All-or-Nothing khi khách hàng duyệt báo giá.
     * Sử dụng khóa bi quan (PESSIMISTIC_WRITE) theo thứ tự định danh nhất quán để chống race condition và deadlock.
     * Idempotent: Nếu cùng một quotationId và quotationVersion đã được giữ chỗ ACTIVE thành công thì trả về kết quả hiện tại.
     *
     * @param jobCardId Định danh UUID của Lệnh sửa chữa
     * @param request Dữ liệu yêu cầu giữ chỗ (quotationId, quotationVersion, danh sách {partNumber, quantity})
     * @return Kết quả phiếu giữ chỗ thành công
     */
    com.mekong.parts.dto.PartReservationResponseDTO reserveJobCardParts(
            UUID jobCardId,
            com.mekong.parts.dto.PartReservationRequestDTO request);

    /**
     * Giải phóng (Release) giữ chỗ phụ tùng cho Lệnh sửa chữa khi hủy báo giá hoặc sửa báo giá.
     * Trừ quantity_reserved đúng bằng lượng hàng còn giữ thực tế (quantity_reserved - quantity_issued),
     * không làm thay đổi quantity_on_hand, không ghi transaction xuất/nhập kho.
     * Idempotent: Giải phóng lặp lại không trừ tồn kho giữ chỗ lần thứ hai.
     * Chống Deadlock: Khóa các PartInventory theo thứ tự partId tăng dần.
     *
     * @param jobCardId Định danh UUID của Lệnh sửa chữa
     * @param request Dữ liệu yêu cầu giải phóng (quotationId, quotationVersion tùy chọn, lý do)
     * @return Kết quả giải phóng giữ chỗ chi tiết
     */
    com.mekong.parts.dto.PartReservationReleaseResponseDTO releaseJobCardParts(
            UUID jobCardId,
            com.mekong.parts.dto.PartReservationReleaseRequestDTO request);

    /**
     * Xuất phụ tùng thực tế từ kho cho thợ sửa chữa theo Lệnh sửa chữa (Physical Stock Outbound Issue).
     * Trừ quantity_on_hand và quantity_reserved theo lượng thực xuất, tăng quantity_issued trên từng dòng giữ chỗ.
     * Ghi nhận lịch sử giao dịch OUTBOUND_WORKSHOP vào bảng part_stock_transactions.
     * Khi đã xuất đủ toàn bộ số lượng giữ chỗ, tự động chuyển trạng thái phiếu giữ chỗ sang FULFILLED.
     * Idempotent bền vững theo requestId: Retry cùng requestId và cùng payload sẽ trả lại kết quả cũ, không xuất lần hai.
     *
     * @param jobCardId Định danh UUID của Lệnh sửa chữa
     * @param request Dữ liệu yêu cầu xuất kho (quotationId, quotationVersion, requestId, danh sách {partNumber, quantity})
     * @return Kết quả phiếu xuất kho chi tiết kèm biến động tồn kho
     */
    com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO issueJobCardParts(
            UUID jobCardId,
            com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO request);

    /**
     * Giải phóng một phần hoặc toàn bộ số lượng giữ hàng Backorder Hold của một Lệnh sửa chữa.
     * Sử dụng khi:
     * 1. Khách hàng hủy Job Card trước khi duyệt báo giá.
     * 2. Kỹ thuật viên/Khách hàng giảm số lượng phụ tùng cần sửa.
     * 3. Workshop yêu cầu giải phóng hàng bù về kho khả dụng chung cho xe khác.
     *
     * @param jobCardId Định danh UUID của Lệnh sửa chữa
     * @param request Dữ liệu yêu cầu giải phóng (requestId, holdId/partId tùy chọn, quantity, reason)
     * @return Kết quả giải phóng chi tiết
     */
    com.mekong.parts.dto.PartBackorderHoldReleaseResponseDTO releaseBackorderHold(
            UUID jobCardId,
            com.mekong.parts.dto.PartBackorderHoldReleaseRequestDTO request);
}
