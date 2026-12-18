package com.mekong.workshop.service;

import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.dto.WarrantyClaimResponseDTO;
import com.mekong.workshop.dto.WarrantyPolicyResponseDTO;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.util.WorkshopPersonnelIdentity;
import com.mekong.workshop.dto.OemWarrantyClaimRequest;
import com.mekong.workshop.dto.OemWarrantyClaimResponse;
import com.mekong.workshop.dto.OemWarrantyPayoutResponse;
import com.mekong.workshop.dto.WarrantyClaimOemSubmissionRequest;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.DateTimeException;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;

@Service
public class WarrantyClaimService {

    private final WarrantyClaimRepository warrantyClaimRepository;
    private final CustomerVehicleRepository customerVehicleRepository;
    private final WarrantyPolicySummaryService warrantyPolicySummaryService;
    private RestClient workshopOemRestClient;

    public WarrantyClaimService(WarrantyClaimRepository warrantyClaimRepository,
                                CustomerVehicleRepository customerVehicleRepository,
                                WarrantyPolicySummaryService warrantyPolicySummaryService) {
        this.warrantyClaimRepository = warrantyClaimRepository;
        this.customerVehicleRepository = customerVehicleRepository;
        this.warrantyPolicySummaryService = warrantyPolicySummaryService;
    }

    @Autowired
    public void setWorkshopOemRestClient(@Qualifier("workshopOemRestClient") RestClient workshopOemRestClient) {
        this.workshopOemRestClient = workshopOemRestClient;
    }

    public WarrantyClaim create(WarrantyClaim claim) {
        return create(claim, null);
    }

    public WarrantyClaim create(WarrantyClaim claim, UUID customerId) {
        claim.setId(null);
        claim.setJobCardId(null);
        claim.setStatusUpdatedBy(null);
        claim.setStatusUpdatedAt(null);
        claim.setStatusReason(null);
        claim.setOemRef(null);
        claim.setApprovedAmount(null);
        claim.setPaidAt(null);
        claim.setOemSubmittedAt(null);
        if (claim.getVin() == null
                || !claim.getVin().trim().toUpperCase(java.util.Locale.ROOT).matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_VIN_FORMAT",
                    "VIN phải gồm đúng 17 ký tự hợp lệ.");
        }
        claim.setVin(claim.getVin().trim().toUpperCase(java.util.Locale.ROOT));
        CustomerVehicle vehicle = customerVehicleRepository.findById(claim.getVin())
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe trong dữ liệu xưởng."));
        if (customerId != null && !customerId.equals(vehicle.getCustomerId())) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                    "Không tìm thấy xe này trong tài khoản của bạn.");
        }
        validateWarranty(vehicle, claim);
        claim.setStatus("SUBMITTED");
        if (customerId != null) {
            claim.setClaimDate(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        }
        if (claim.getClaimDate() == null) {
            claim.setClaimDate(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        }
        return warrantyClaimRepository.save(claim);
    }

    private void validateWarranty(CustomerVehicle vehicle, WarrantyClaim claim) {
        WarrantyPolicyResponseDTO evaluation = warrantyPolicySummaryService.forVehicle(vehicle);
        if (evaluation == null || !evaluation.eligible()) {
            String reason = evaluation == null ? "WARRANTY_NOT_CONFIGURED" : evaluation.reason();
            switch (reason) {
                case "CURRENT_MILEAGE_UNAVAILABLE" -> throw new BusinessException(
                        HttpStatus.UNPROCESSABLE_ENTITY, "CURRENT_MILEAGE_REQUIRED",
                        "Cần có số km hiện tại để xác nhận điều kiện bảo hành.");
                case "WARRANTY_KM_EXCEEDED" -> throw new BusinessException(
                        HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_KM_EXCEEDED",
                        "Số km hiện tại đã vượt quá giới hạn bảo hành.");
                default -> throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_EXPIRED",
                        "Thời hạn bảo hành của xe đã hết.");
            }
        }
        if (claim.getEvidenceImages() == null || claim.getEvidenceImages().isBlank()) {
            claim.setEvidenceImages("[]");
        }
    }

    public List<WarrantyClaim> getAll() {
        return warrantyClaimRepository.findAll();
    }

    public List<WarrantyClaim> getByVin(String vin) {
        return warrantyClaimRepository.findByVin(vin);
    }

    public List<WarrantyClaim> getVisibleClaims(String vin, UUID customerId) {
        if (customerId == null) {
            return vin == null || vin.isBlank()
                    ? warrantyClaimRepository.findAll()
                    : warrantyClaimRepository.findByVin(vin.trim().toUpperCase(java.util.Locale.ROOT));
        }
        if (vin != null && !vin.isBlank()) {
            String normalizedVin = vin.trim().toUpperCase(java.util.Locale.ROOT);
            CustomerVehicle vehicle = customerVehicleRepository.findById(normalizedVin)
                    .filter(candidate -> customerId.equals(candidate.getCustomerId()))
                    .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                            "Không tìm thấy xe này trong tài khoản của bạn."));
            return warrantyClaimRepository.findByVin(vehicle.getVin());
        }
        List<String> ownedVins = customerVehicleRepository.findByCustomerId(customerId).stream()
                .map(CustomerVehicle::getVin)
                .toList();
        return ownedVins.isEmpty() ? List.of() : warrantyClaimRepository.findByVinIn(ownedVins);
    }

    public List<WarrantyClaimResponseDTO> getVisibleClaimResponses(String vin, UUID customerId) {
        List<WarrantyClaim> claims = getVisibleClaims(vin, customerId);
        if (claims.isEmpty()) {
            return List.of();
        }
        Map<String, CustomerVehicle> vehiclesByVin = customerVehicleRepository.findByVinIn(
                        claims.stream().map(WarrantyClaim::getVin).distinct().toList())
                .stream().collect(java.util.stream.Collectors.toMap(CustomerVehicle::getVin, vehicle -> vehicle));
        return claims.stream().map(claim -> {
            CustomerVehicle vehicle = vehiclesByVin.get(claim.getVin());
            String vehicleModel = vehicle == null ? null : vehicle.getBrand() + " " + vehicle.getModel();
            return new WarrantyClaimResponseDTO(
                    claim.getId(),
                    claim.getVin(),
                    claim.getCustomerName() != null ? claim.getCustomerName()
                            : vehicle == null ? null : vehicle.getCustomerName(),
                    claim.getIssueDescription(),
                    claim.getStatus(),
                    claim.getClaimDate(),
                    claim.getEvidenceImages(),
                    claim.getOemRef(),
                    claim.getApprovedAmount(),
                    claim.getPaidAt(),
                    claim.getJobCardId(),
                    vehicle == null ? null : vehicle.getCustomerPhone(),
                    vehicle == null ? null : vehicle.getLicensePlate(),
                    vehicleModel,
                    vehicle == null ? null : vehicle.getDeliveredAt(),
                    claim.getStatusUpdatedBy(), claim.getStatusUpdatedAt(), claim.getStatusReason());
        }).toList();
    }

    @Transactional
    public WarrantyClaim updateStatus(Long id, String requestedStatus, String reason,
                                      Authentication authentication) {
        String next = normalizeStatus(requestedStatus);
        if (!hasAnyRole(authentication, Set.of(
                "SERVICE_ADVISOR", "WARRANTY_SPECIALIST", "SERVICE_MANAGER", "ADMIN",
                "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM"))) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "WARRANTY_CLAIM_STATUS_FORBIDDEN",
                    "Không có quyền cập nhật trạng thái hồ sơ bảo hành.");
        }
        if (Set.of("APPROVED", "REJECTED").contains(next)
                && !hasAnyRole(authentication, Set.of(
                        "WARRANTY_SPECIALIST", "SERVICE_MANAGER", "ADMIN",
                        "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM"))) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "WARRANTY_CLAIM_DECISION_FORBIDDEN",
                    "Chỉ chuyên viên bảo hành hoặc quản lý được duyệt/từ chối hồ sơ.");
        }
        String normalizedReason = reason == null || reason.isBlank() ? null : reason.trim();
        if ("REJECTED".equals(next) && normalizedReason == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "WARRANTY_CLAIM_REJECTION_REASON_REQUIRED",
                    "Cần ghi lý do từ chối hồ sơ bảo hành.");
        }
        WarrantyClaim claim = warrantyClaimRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "WARRANTY_CLAIM_NOT_FOUND",
                        "Không tìm thấy hồ sơ bảo hành."));
        String current = normalizeStatus(claim.getStatus());
        if (!validTransition(current, next)) {
            throw new BusinessException(HttpStatus.CONFLICT, "WARRANTY_CLAIM_INVALID_TRANSITION",
                    "Không thể chuyển hồ sơ bảo hành từ " + current + " sang " + next + ".");
        }
        if (("PAID".equals(next) || ("PAID".equals(current) && "CLOSED".equals(next)))
                && !hasAnyRole(authentication, Set.of(
                        "WARRANTY_SPECIALIST", "SERVICE_MANAGER", "ADMIN",
                        "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM"))) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "WARRANTY_CLAIM_DECISION_FORBIDDEN",
                    "Chỉ chuyên viên bảo hành hoặc quản lý được cập nhật quyết toán hồ sơ.");
        }
        claim.setStatus(next);
        claim.setStatusUpdatedBy(WorkshopPersonnelIdentity.loginIdentity(authentication));
        claim.setStatusUpdatedAt(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        claim.setStatusReason(normalizedReason);
        if ("PAID".equals(next) && claim.getPaidAt() == null) {
            claim.setPaidAt(OffsetDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        }
        return warrantyClaimRepository.save(claim);
    }

    @Transactional
    public WarrantyClaim submitToOem(
            Long id, WarrantyClaimOemSubmissionRequest request, Authentication authentication) {
        WarrantyClaim claim = lockClaim(id);
        if (claim.getOemRef() != null) {
            throw conflict("WARRANTY_CLAIM_ALREADY_SUBMITTED_TO_OEM",
                    "Hồ sơ bảo hành đã được gửi hãng.");
        }
        if (!Set.of("SUBMITTED", "OPEN", "PENDING_APPROVAL").contains(normalizeStatus(claim.getStatus()))) {
            throw conflict("WARRANTY_CLAIM_INVALID_TRANSITION",
                    "Hồ sơ bảo hành chưa ở trạng thái có thể gửi hãng.");
        }
        if (workshopOemRestClient == null) {
            throw oemUnavailable("OEM warranty client is not configured", null);
        }
        OemWarrantyClaimRequest oemRequest = new OemWarrantyClaimRequest(
                claim.getVin(), claim.getIssueDescription(),
                request == null ? null : request.claimedAmount(),
                request == null ? null : request.notes());
        OemWarrantyClaimResponse response;
        try {
            response = workshopOemRestClient.post()
                    .uri("/api/v1/oem/warranty-claims")
                    .body(oemRequest)
                    .retrieve()
                    .body(OemWarrantyClaimResponse.class);
        } catch (RestClientException exception) {
            throw oemUnavailable("OEM warranty submission failed", exception);
        }
        if (response == null || response.claimId() == null || response.claimId().isBlank()
                || response.claimId().trim().length() > 120
                || response.status() == null
                || !Set.of("APPROVED", "REJECTED", "PENDING_APPROVAL")
                        .contains(response.status().trim().toUpperCase(java.util.Locale.ROOT))
                || (response.approvedAmount() != null && response.approvedAmount().signum() < 0)) {
            throw oemUnavailable("OEM returned an invalid warranty claim response", null);
        }
        claim.setOemRef(response.claimId().trim());
        claim.setApprovedAmount(response.approvedAmount());
        claim.setOemSubmittedAt(OffsetDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        claim.setStatus(response.status().trim().toUpperCase(java.util.Locale.ROOT));
        claim.setStatusUpdatedBy(WorkshopPersonnelIdentity.loginIdentity(authentication));
        claim.setStatusUpdatedAt(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        claim.setStatusReason(response.message() == null ? null : truncate(response.message(), 1000));
        return warrantyClaimRepository.save(claim);
    }

    @Transactional
    public WarrantyClaim payoutFromOem(Long id, Authentication authentication) {
        WarrantyClaim claim = lockClaim(id);
        if (!"APPROVED".equals(normalizeStatus(claim.getStatus()))) {
            throw conflict("WARRANTY_CLAIM_INVALID_TRANSITION",
                    "Chỉ hồ sơ đã được hãng phê duyệt mới được yêu cầu chi trả.");
        }
        if (claim.getOemRef() == null || claim.getOemRef().isBlank()) {
            throw conflict("WARRANTY_CLAIM_NOT_SUBMITTED_TO_OEM",
                    "Hồ sơ chưa có mã tham chiếu từ hãng.");
        }
        if (workshopOemRestClient == null) {
            throw oemUnavailable("OEM warranty client is not configured", null);
        }
        OemWarrantyPayoutResponse response;
        try {
            response = workshopOemRestClient.post()
                    .uri("/api/v1/oem/warranty-claims/{claimId}/payout", claim.getOemRef())
                    .retrieve()
                    .body(OemWarrantyPayoutResponse.class);
        } catch (RestClientException exception) {
            throw oemUnavailable("OEM warranty payout failed", exception);
        }
        if (response == null || !"PAID".equals(response.status())
                || !claim.getOemRef().equals(response.claimId())
                || response.payoutRef() == null || response.payoutRef().isBlank()
                || response.paidAt() == null) {
            throw oemUnavailable("OEM returned an invalid warranty payout response", null);
        }
        OffsetDateTime paidAt;
        try {
            paidAt = OffsetDateTime.parse(response.paidAt());
        } catch (DateTimeException exception) {
            throw oemUnavailable("OEM returned an invalid payout timestamp", exception);
        }
        claim.setStatus("PAID");
        claim.setPaidAt(paidAt);
        claim.setStatusUpdatedBy(WorkshopPersonnelIdentity.loginIdentity(authentication));
        claim.setStatusUpdatedAt(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        claim.setStatusReason(truncate(
                "Payout " + response.payoutRef().trim()
                        + (response.message() == null || response.message().isBlank()
                                ? "" : ": " + response.message().trim()),
                1000));
        return warrantyClaimRepository.save(claim);
    }

    private WarrantyClaim lockClaim(Long id) {
        return warrantyClaimRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "WARRANTY_CLAIM_NOT_FOUND",
                        "Không tìm thấy hồ sơ bảo hành."));
    }

    private BusinessException conflict(String code, String message) {
        return new BusinessException(HttpStatus.CONFLICT, code, message);
    }

    private BusinessException oemUnavailable(String message, Throwable cause) {
        return new BusinessException(HttpStatus.BAD_GATEWAY, "OEM_WARRANTY_UNAVAILABLE", message, cause);
    }

    private String truncate(String value, int maxLength) {
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }

    private String normalizeStatus(String status) {
        String normalized = status == null ? "" : status.trim().toUpperCase(java.util.Locale.ROOT);
        if (!Set.of("SUBMITTED", "OPEN", "PENDING_APPROVAL", "APPROVED", "PAID",
                "REJECTED", "COMPLETED", "CLOSED", "CANCELLED").contains(normalized)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "WARRANTY_CLAIM_STATUS_INVALID",
                    "Trạng thái hồ sơ bảo hành không hợp lệ.");
        }
        return normalized;
    }

    private boolean validTransition(String current, String next) {
        return switch (current) {
            case "SUBMITTED" -> Set.of("OPEN", "PENDING_APPROVAL", "APPROVED", "REJECTED").contains(next);
            case "OPEN" -> Set.of("PENDING_APPROVAL", "APPROVED", "REJECTED").contains(next);
            case "PENDING_APPROVAL" -> Set.of("APPROVED", "REJECTED").contains(next);
            case "APPROVED" -> "PAID".equals(next);
            case "PAID" -> "CLOSED".equals(next);
            default -> false;
        };
    }

    private boolean hasAnyRole(Authentication authentication, Set<String> allowedRoles) {
        if (authentication == null) {
            return false;
        }
        return authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .map(value -> value.startsWith("ROLE_") ? value.substring(5) : value)
                .anyMatch(allowedRoles::contains);
    }
}
