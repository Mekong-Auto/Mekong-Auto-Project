package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.JobCardOutboundPreviewDTO;
import com.mekong.parts.dto.JobCardPartResponseDTO;
import com.mekong.parts.dto.PartReservationReleaseRequestDTO;
import com.mekong.parts.dto.PartReservationReleaseResponseDTO;
import com.mekong.parts.dto.PartReservationRequestDTO;
import com.mekong.parts.dto.PartReservationResponseDTO;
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
    @GetMapping("/{jobCardId}")
    public ResponseEntity<ApiResponse<List<JobCardPartResponseDTO>>> getJobCardParts(
            @PathVariable("jobCardId") UUID jobCardId) {
        List<JobCardPartResponseDTO> items = jobCardOutboundService.getJobCardParts(jobCardId);
        String message = items.isEmpty()
                ? "Lệnh sửa chữa này hiện chưa có phụ tùng/vật tư nào được đăng ký"
                : "Tra cứu danh sách phụ tùng của Lệnh sửa chữa thành công";
        return ResponseEntity.ok(ApiResponse.ok(message, items));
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
}
