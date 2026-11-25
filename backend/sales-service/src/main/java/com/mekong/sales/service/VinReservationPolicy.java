package com.mekong.sales.service;

import com.mekong.sales.client.VehicleInfo;
import com.mekong.sales.config.VinReservationProperties;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.VinReservationException;
import java.time.OffsetDateTime;
import java.util.Map;
import org.springframework.security.access.AccessDeniedException;

public final class VinReservationPolicy {
    private VinReservationPolicy() { }

    public static void requireVehicle(VehicleInfo vehicle, int variantId, VinHoldType holdType) {
        if (vehicle.variantId() != variantId) throw new VinReservationException(422, "VIN_VARIANT_MISMATCH");
        boolean available = switch (holdType) {
            case STOCK_HOLD -> "IN_WAREHOUSE".equals(vehicle.status()) || "DISPLAY".equals(vehicle.status());
            case PRE_ORDER_INCOMING -> "INCOMING".equals(vehicle.status());
        };
        if (!available) {
            throw new VinReservationException(422, "VEHICLE_NOT_AVAILABLE_FOR_RESERVATION", Map.of("status", vehicle.status()));
        }
    }

    public static OffsetDateTime extension(VinReservation reservation, int minutes, OffsetDateTime now,
            VinReservationProperties properties) {
        requireActive(reservation.getStatus(), reservation.getStatus());
        if (!reservation.getExpiresAt().isAfter(now)) throw new VinReservationException(422, "RESERVATION_EXPIRED");
        if (minutes > properties.maxExtensionMinutes()) throw extensionLimit();
        OffsetDateTime expiry = reservation.getExpiresAt().plusMinutes(minutes);
        if (expiry.isAfter(reservation.getCreatedAt().plusDays(properties.maxTotalHoldDays()))) throw extensionLimit();
        return expiry;
    }

    public static void requireCancellable(VinReservationStatus status, boolean manager) {
        requireActive(status, VinReservationStatus.CANCELLED);
        if (status == VinReservationStatus.LOCKED && !manager) throw new AccessDeniedException("Only a manager may cancel a locked reservation");
    }

    private static void requireActive(VinReservationStatus from, VinReservationStatus to) {
        if (!from.isActive()) {
            throw new VinReservationException(422, "RESERVATION_STATUS_TRANSITION_INVALID",
                    Map.of("from", from.name(), "to", to.name()));
        }
    }

    private static VinReservationException extensionLimit() {
        return new VinReservationException(422, "RESERVATION_EXTENSION_LIMIT_EXCEEDED");
    }
}
