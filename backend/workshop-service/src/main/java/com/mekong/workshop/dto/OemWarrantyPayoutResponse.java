package com.mekong.workshop.dto;

public record OemWarrantyPayoutResponse(
        String claimId,
        String status,
        String payoutRef,
        String paidAt,
        String message) {
}
