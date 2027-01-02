package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.JobCardOutboundPreviewDTO;
import com.mekong.parts.dto.JobCardPartResponseDTO;
import com.mekong.parts.dto.ReservationPartResponse;
import com.mekong.parts.dto.PartReservationReleaseRequestDTO;
import com.mekong.parts.dto.PartReservationReleaseResponseDTO;
import com.mekong.parts.dto.PartReservationRequestDTO;
import com.mekong.parts.dto.PartReservationResponseDTO;
import com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO;
import com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO;
import com.mekong.parts.service.JobCardOutboundService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.util.MultiValueMap;

import java.util.List;
import java.util.UUID;

/**
 * REST Controller cho phân hệ Xuất kho & Giữ chỗ phụ tùng theo Lệnh sửa chữa (Workshop Stock Outbound & Reservation).
 */
@RestController
@RequestMapping("/api/v1/parts/job-cards")
public class JobCardOutboundController {

    private final JobCardOutboundService jobCardOutboundService;

    public JobCardOutboundController(JobCardOutboundService jobCardOutboundService) {
        this.jobCardOutboundService = jobCardOutboundService;
    }

    /**
     * GET /api/v1/parts/job-cards/{jobCardId}
     * Tra cứu danh sách các dòng phụ tùng thuộc một Lệnh sửa chữa (Job Card).
     */
    @GetMapping(value = "/{jobCardId}", params = {"!quotationId", "!quotationVersion"})
    public ResponseEntity<ApiResponse<List<JobCardPartResponseDTO>>> getJobCardParts(
            @PathVariable("jobCardId") UUID jobCardId) {
        List<JobCardPartResponseDTO> items = jobCardOutboundService.getJobCardParts(jobCardId);
        String message = items.isEmpty()
                ? "Lệnh sửa chữa này hiện chưa có phụ tùng/vật tư nào được đăng ký"
                : "Tra cứu danh sách phụ tùng của Lệnh sửa chữa thành công";
        return ResponseEntity.ok(ApiResponse.ok(message, items));
    }

    @GetMapping("/{jobCardId}")
    public ResponseEntity<ApiResponse<List<ReservationPartResponse>>> getReservationParts(
            @PathVariable("jobCardId") UUID jobCardId,
            @RequestParam MultiValueMap<String, String> params) {
        String id = singleValue(params, "quotationId");
        String version = singleValue(params, "quotationVersion");
        UUID quotationId;
        int quotationVersion;
        try {
            quotationId = UUID.fromString(id);
            quotationVersion = Integer.parseInt(version);
            if (!quotationId.toString().equalsIgnoreCase(id) || quotationVersion < 1) {
                throw new IllegalArgumentException();
            }
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("quotationId phải là UUID và quotationVersion phải là số nguyên dương");
        }
        var items = jobCardOutboundService.getReservationParts(jobCardId, quotationId, quotationVersion);
        return ResponseEntity.ok(ApiResponse.ok("Tra cứu phụ tùng theo phiếu giữ chỗ thành công", items));
    }

    private static String singleValue(MultiValueMap<String, String> params, String key) {
        List<String> values = params.get(key);
        if (values == null || values.size() != 1 || values.get(0) == null || values.get(0).isBlank()) {
            throw new IllegalArgumentException("Cần đúng một giá trị cho " + key);
        }
        return values.get(0);
    }

    /**
     * GET /api/v1/parts/job-cards/{jobCardId}/preview
     * Xem trước (Preview) khả năng cấp phát phụ tùng cho Lệnh sửa chữa theo tồn kho thực tế.
     * Hoàn toàn không cập nhật tồn kho hay trạng thái database.
     */
    @GetMapping("/{jobCardId}/preview")
    public ResponseEntity<ApiResponse<JobCardOutboundPreviewDTO>> previewOutbound(
            @PathVariable("jobCardId") UUID jobCardId) {
        JobCardOutboundPreviewDTO preview = jobCardOutboundService.previewOutbound(jobCardId);
        return ResponseEntity.ok(ApiResponse.ok("Xem trước khả năng cấp phát phụ tùng thành công", preview));
    }

    /**
     * POST /api/v1/parts/job-cards/{jobCardId}/preview
     * Hỗ trợ gọi preview qua POST theo quy ước API dự án.
     */
    @PostMapping("/{jobCardId}/preview")
    public ResponseEntity<ApiResponse<JobCardOutboundPreviewDTO>> previewOutboundPost(
            @PathVariable("jobCardId") UUID jobCardId) {
        JobCardOutboundPreviewDTO preview = jobCardOutboundService.previewOutbound(jobCardId);
        return ResponseEntity.ok(ApiResponse.ok("Xem trước khả năng cấp phát phụ tùng thành công", preview));
    }

    /**
     * POST /api/v1/parts/job-cards/{jobCardId}/reserve
     * Thực hiện giữ chỗ phụ tùng cho Lệnh sửa chữa theo nguyên tắc All-or-Nothing khi khách hàng duyệt báo giá.
     * Tăng quantity_reserved trong kho, không thay đổi quantity_on_hand.
     * Trả về HTTP 201 Created khi thành công; HTTP 409 Conflict khi thiếu hàng hoặc xung đột phiên bản.
     */
    @PostMapping("/{jobCardId}/reserve")
    public ResponseEntity<ApiResponse<PartReservationResponseDTO>> reserveParts(
            @PathVariable("jobCardId") UUID jobCardId,
            @Valid @RequestBody PartReservationRequestDTO request) {
        PartReservationResponseDTO reservation = jobCardOutboundService.reserveJobCardParts(jobCardId, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Giữ chỗ phụ tùng cho Lệnh sửa chữa thành công", reservation));
    }

    /**
     * POST /api/v1/parts/job-cards/{jobCardId}/release
     * Thực hiện giải phóng (Release) giữ chỗ phụ tùng khi khách hàng từ chối, hủy báo giá hoặc hủy Job Card.
     * Giảm quantity_reserved đúng lượng hàng còn giữ thực tế, không thay đổi quantity_on_hand.
     * Idempotent: Giải phóng lặp lại không trừ kho lần hai.
     */
    @PostMapping("/{jobCardId}/release")
    public ResponseEntity<ApiResponse<PartReservationReleaseResponseDTO>> releaseParts(
            @PathVariable("jobCardId") UUID jobCardId,
            @Valid @RequestBody PartReservationReleaseRequestDTO request) {
        PartReservationReleaseResponseDTO releaseResult = jobCardOutboundService.releaseJobCardParts(jobCardId, request);
        return ResponseEntity.ok(ApiResponse.ok("Giải phóng giữ chỗ phụ tùng thành công", releaseResult));
    }

    /**
     * POST /api/v1/parts/job-cards/{jobCardId}/issue
     * Thực hiện xuất phụ tùng vật lý từ kho cho thợ sửa chữa theo Job Card (Physical Stock Outbound Issue).
     * - Trừ tồn thực tế (quantity_on_hand) và tồn giữ chỗ (quantity_reserved).
     * - Tăng quantity_issued trong phiếu giữ chỗ (PartReservationItem).
     * - Ghi nhận lịch sử giao dịch vào bảng part_stock_transactions (Audit Trail).
     * - Chuyển trạng thái reservation sang FULFILLED nếu đã xuất đủ toàn bộ, giữ ACTIVE nếu xuất một phần.
     * - Idempotency bền vững theo requestId chống xuất kho trùng lặp.
     */
    @PostMapping("/{jobCardId}/issue")
    public ResponseEntity<ApiResponse<PartOutboundIssueResponseDTO>> issueParts(
            @PathVariable("jobCardId") UUID jobCardId,
            @Valid @RequestBody PartOutboundIssueRequestDTO request) {
        PartOutboundIssueResponseDTO issueResult = jobCardOutboundService.issueJobCardParts(jobCardId, request);
        return ResponseEntity.ok(ApiResponse.ok("Xuất kho phụ tùng cho Lệnh sửa chữa thành công", issueResult));
    }

    /**
     * POST /api/v1/parts/job-cards/{jobCardId}/backorder-holds/release
     * Giải phóng một phần hoặc toàn bộ số lượng giữ hàng Backorder Hold của một Lệnh sửa chữa.
     * Áp dụng khi Lệnh sửa chữa bị hủy sớm, giảm nhu cầu phụ tùng hoặc Workshop yêu cầu trả hàng bù về kho khả dụng.
     */
    @PostMapping("/{jobCardId}/backorder-holds/release")
    public ResponseEntity<ApiResponse<com.mekong.parts.dto.PartBackorderHoldReleaseResponseDTO>> releaseBackorderHold(
            @PathVariable("jobCardId") UUID jobCardId,
            @Valid @RequestBody com.mekong.parts.dto.PartBackorderHoldReleaseRequestDTO request) {
        com.mekong.parts.dto.PartBackorderHoldReleaseResponseDTO result = jobCardOutboundService.releaseBackorderHold(jobCardId, request);
        return ResponseEntity.ok(ApiResponse.ok("Giải phóng giữ hàng Backorder thành công", result));
    }
}
