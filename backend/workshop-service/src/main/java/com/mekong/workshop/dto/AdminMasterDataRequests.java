package com.mekong.workshop.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class AdminMasterDataRequests {
    private AdminMasterDataRequests() {
    }

    public record ActiveRequest(boolean active) {
    }

    public record ServiceBayRequest(
            @NotBlank @Size(max = 16) String bayNumber,
            @Size(max = 20) String bayType,
            Boolean active) {
        public ServiceBayRequest(String bayNumber, Boolean active) {
            this(bayNumber, null, active);
        }
    }

    public record TechnicianRequest(
            @NotBlank @Size(max = 100) String fullName,
            @NotBlank @Size(max = 32) String roleCode,
            @Size(max = 32) String phone,
            @Size(max = 64) String loginUsername,
            List<@NotBlank @Size(max = 64) String> skillTags,
            Boolean active) {
    }

    public record ServiceOperationRequest(
            @NotBlank @Size(max = 64) String operationCode,
            @NotBlank @Size(max = 128) String name,
            @NotBlank @Size(max = 64) String category,
            @NotNull @DecimalMin("0.00") BigDecimal standardLaborHours,
            @NotNull @DecimalMin("0.00") BigDecimal defaultHourlyRate,
            @Size(max = 64) String model,
            Boolean active) {
    }

    public record MaintenancePackageRequest(
            @NotBlank @Size(max = 64) String code,
            @NotBlank @Size(max = 128) String name,
            @NotNull @Min(1) Integer mileageMilestone,
            String description,
            @NotNull @DecimalMin("0.00") BigDecimal estimatedCost,
            List<String> recommendedItems,
            Boolean active,
            List<UUID> operationIds) {
    }

    public record MaintenanceModelPriceRequest(
            @NotBlank @Size(max = 64) String modelCode,
            @NotNull @DecimalMin("0.00") BigDecimal laborCost,
            @NotNull @DecimalMin("0.00") BigDecimal partsCost) {
    }

    public record InspectionPackageRequest(
            @NotBlank @Size(max = 32) String code,
            @NotBlank @Size(max = 128) String name,
            @NotBlank @Size(max = 1000) String summary,
            @NotBlank String selectionMode,
            @NotNull @Min(1) Integer minSystems,
            @NotNull @Min(0) Integer includedSystems,
            @NotNull @DecimalMin("0.00") BigDecimal basePrice,
            @NotNull @DecimalMin("0.00") BigDecimal extraSystemPrice,
            @NotNull @DecimalMin("0.00") BigDecimal repairDiscountPercent,
            @NotNull @Min(1) Integer durationMinutes,
            List<@NotBlank @Size(max = 32) String> includedSystemCodes,
            Boolean active,
            LocalDate activeFrom,
            LocalDate activeTo) {
    }

    public record InspectionGroupRequest(
            @NotBlank @Size(max = 32) String code,
            @NotBlank @Size(max = 128) String name,
            @NotBlank @Size(max = 500) String summary,
            List<String> items,
            @NotNull Integer sortOrder,
            Boolean active) {
    }

    public record InspectionDiscountRequest(
            @NotNull @DecimalMin("0.00") BigDecimal repairDiscountPercent) {
    }

    public record WarrantyPolicyRequest(
            @NotBlank @Size(max = 64) String policyCode,
            @NotBlank @Size(max = 64) String modelCode,
            @NotNull @Min(1) Integer warrantyMonths,
            @Min(1) Integer warrantyKmLimit,
            Boolean active) {
    }

    public record RecallCampaignRequest(
            @NotBlank @Size(max = 64) String campaignCode,
            @NotBlank @Size(max = 255) String title,
            String description,
            @NotBlank @Size(max = 255) String defaultTaskName,
            @NotBlank String status,
            @Size(max = 32) String remedyType,
            @Size(max = 64) String requiredPartCode,
            @DecimalMin("0.00") BigDecimal laborHours,
            OffsetDateTime issuedAt) {
    }

    public record RecallVinRequest(@NotBlank String vin) {
    }

    public record RecallVinUpdateRequest(
            @NotBlank String vin,
            Boolean invited,
            Boolean resolved,
            @Size(max = 32) String completionStatus) {
    }
}
