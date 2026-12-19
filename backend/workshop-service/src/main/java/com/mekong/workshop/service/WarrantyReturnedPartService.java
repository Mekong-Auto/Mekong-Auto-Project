package com.mekong.workshop.service;

import com.mekong.workshop.dto.WarrantyReturnedPartCreateRequest;
import com.mekong.workshop.dto.WarrantyReturnedPartResponse;
import com.mekong.workshop.dto.WarrantyReturnedPartStatusUpdateRequest;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WarrantyReturnedPart;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyReturnedPartRepository;
import com.mekong.workshop.util.WorkshopPersonnelIdentity;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class WarrantyReturnedPartService {

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<String> VALID_STATUSES = Set.of(
            "PENDING_RETURN", "RECEIVED_AT_WAREHOUSE", "SHIPPED_TO_OEM", "SCRAPPED");

    private final WarrantyReturnedPartRepository returnedPartRepository;
    private final WarrantyClaimRepository warrantyClaimRepository;
    private final JobCardRepository jobCardRepository;

    public WarrantyReturnedPartService(
            WarrantyReturnedPartRepository returnedPartRepository,
            WarrantyClaimRepository warrantyClaimRepository,
            JobCardRepository jobCardRepository) {
        this.returnedPartRepository = returnedPartRepository;
        this.warrantyClaimRepository = warrantyClaimRepository;
        this.jobCardRepository = jobCardRepository;
    }

    @Transactional
    public WarrantyReturnedPartResponse create(
            Long pathClaimId,
            WarrantyReturnedPartCreateRequest request,
            Authentication authentication) {
        if (request == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_REQUEST_REQUIRED",
                    "Thông tin phụ tùng thu hồi là bắt buộc.");
        }
        Long claimId = pathClaimId != null ? pathClaimId : request.warrantyClaimId();
        if (pathClaimId != null && request.warrantyClaimId() != null
                && !pathClaimId.equals(request.warrantyClaimId())) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_CLAIM_MISMATCH",
                    "Mã hồ sơ bảo hành trong đường dẫn và nội dung không khớp.");
        }
        UUID jobCardId = request.jobCardId();
        if (claimId == null && jobCardId == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_REFERENCE_REQUIRED",
                    "Cần liên kết phụ tùng thu hồi với hồ sơ bảo hành hoặc phiếu sửa chữa.");
        }
        if (claimId != null) {
            WarrantyClaim claim = warrantyClaimRepository.findById(claimId)
                    .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "WARRANTY_CLAIM_NOT_FOUND",
                            "Không tìm thấy hồ sơ bảo hành."));
            if (jobCardId == null) {
                jobCardId = claim.getJobCardId();
            }
        }
        if (jobCardId != null && !jobCardRepository.existsById(jobCardId)) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                    "Không tìm thấy phiếu sửa chữa.");
        }

        String partNumber = trimToNull(request.partNumber());
        String partName = trimToNull(request.partName());
        if (partNumber == null || partNumber.length() > 64) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_NUMBER_INVALID",
                    "Mã phụ tùng thu hồi không hợp lệ (1–64 ký tự).");
        }
        if (partName == null || partName.length() > 255) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_NAME_INVALID",
                    "Tên phụ tùng thu hồi không hợp lệ (1–255 ký tự).");
        }
        if (request.quantity() == null || request.quantity() <= 0) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_QUANTITY_INVALID",
                    "Số lượng phụ tùng thu hồi phải lớn hơn 0.");
        }

        String trackingNumber = trimToNull(request.trackingNumber());
        if (trackingNumber != null && trackingNumber.length() > 120) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_TRACKING_INVALID",
                    "Mã vận đơn không được vượt quá 120 ký tự.");
        }
        String note = trimToNull(request.note());
        if (note != null && note.length() > 1000) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_NOTE_INVALID",
                    "Ghi chú không được vượt quá 1000 ký tự.");
        }

        OffsetDateTime now = OffsetDateTime.now(VIETNAM_ZONE);
        WarrantyReturnedPart entity = new WarrantyReturnedPart();
        entity.setWarrantyClaimId(claimId);
        entity.setJobCardId(jobCardId);
        entity.setPartNumber(partNumber);
        entity.setPartName(partName);
        entity.setQuantity(request.quantity());
        entity.setReturnStatus("PENDING_RETURN");
        entity.setTrackingNumber(trackingNumber);
        entity.setNote(note);
        entity.setHandledBy(WorkshopPersonnelIdentity.loginIdentity(authentication));
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);
        return WarrantyReturnedPartResponse.from(returnedPartRepository.save(entity));
    }

    @Transactional(readOnly = true)
    public List<WarrantyReturnedPartResponse> list(Long warrantyClaimId, UUID jobCardId) {
        List<WarrantyReturnedPart> rows;
        if (warrantyClaimId != null) {
            rows = returnedPartRepository.findByWarrantyClaimIdOrderByCreatedAtDesc(warrantyClaimId);
            if (jobCardId != null) {
                rows = rows.stream()
                        .filter(row -> jobCardId.equals(row.getJobCardId()))
                        .toList();
            }
        } else if (jobCardId != null) {
            rows = returnedPartRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        } else {
            rows = returnedPartRepository.findAllByOrderByCreatedAtDesc();
        }
        return rows.stream().map(WarrantyReturnedPartResponse::from).toList();
    }

    @Transactional
    public WarrantyReturnedPartResponse updateStatus(
            UUID id,
            WarrantyReturnedPartStatusUpdateRequest request,
            Authentication authentication) {
        if (request == null || request.returnStatus() == null || request.returnStatus().isBlank()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_STATUS_INVALID",
                    "Trạng thái thu hồi phụ tùng là bắt buộc.");
        }
        String nextStatus = request.returnStatus().trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(nextStatus)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_STATUS_INVALID",
                    "Trạng thái thu hồi phụ tùng không hợp lệ.");
        }
        WarrantyReturnedPart entity = returnedPartRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "RETURNED_PART_NOT_FOUND",
                        "Không tìm thấy bản ghi phụ tùng thu hồi."));
        String currentStatus = entity.getReturnStatus() == null
                ? "PENDING_RETURN" : entity.getReturnStatus().trim().toUpperCase(Locale.ROOT);
        if (!isValidTransition(currentStatus, nextStatus)) {
            throw new BusinessException(HttpStatus.CONFLICT, "RETURNED_PART_INVALID_TRANSITION",
                    "Không thể chuyển phụ tùng thu hồi từ " + currentStatus + " sang " + nextStatus + ".");
        }

        String trackingNumber = trimToNull(request.trackingNumber());
        if (trackingNumber != null) {
            if (trackingNumber.length() > 120) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_TRACKING_INVALID",
                        "Mã vận đơn không được vượt quá 120 ký tự.");
            }
            entity.setTrackingNumber(trackingNumber);
        }
        String note = trimToNull(request.note());
        if (note != null) {
            if (note.length() > 1000) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, "RETURNED_PART_NOTE_INVALID",
                        "Ghi chú không được vượt quá 1000 ký tự.");
            }
            entity.setNote(note);
        }

        entity.setReturnStatus(nextStatus);
        entity.setHandledBy(WorkshopPersonnelIdentity.loginIdentity(authentication));
        entity.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
        return WarrantyReturnedPartResponse.from(returnedPartRepository.save(entity));
    }

    private boolean isValidTransition(String current, String next) {
        return switch (current) {
            case "PENDING_RETURN" -> Set.of("RECEIVED_AT_WAREHOUSE", "SHIPPED_TO_OEM", "SCRAPPED").contains(next);
            case "RECEIVED_AT_WAREHOUSE" -> Set.of("SHIPPED_TO_OEM", "SCRAPPED").contains(next);
            default -> false;
        };
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
