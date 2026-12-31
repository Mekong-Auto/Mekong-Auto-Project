package com.mekong.workshop.util;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class VehicleModelCodesTest {
    @Test
    void supportsAllCanonicalVehicleModelsAndNormalizesLegacySeparators() {
        assertEquals(8, VehicleModelCodes.SUPPORTED.size());
        assertTrue(VehicleModelCodes.SUPPORTED.containsAll(List.of(
                "COROLLA-CROSS", "COROLLA-ALTIS", "HILUX", "CAMRY",
                "VIOS", "FORTUNER", "INNOVA-CROSS", "VELOZ-CROSS")));
        assertEquals("COROLLA-CROSS", VehicleModelCodes.normalize(" corolla_cross "));
        assertEquals("COROLLA-CROSS", VehicleModelCodes.normalize("Corolla Cross"));
        assertEquals("INNOVA-CROSS", VehicleModelCodes.normalize("  Innova   Cross  "));
        assertEquals("HILUX", VehicleModelCodes.normalize("hilux-revo"));
        assertEquals("HILUX", VehicleModelCodes.normalize("HILUX REVO"));
        assertEquals("HILUX", VehicleModelCodes.normalize("HILUX_REVO"));
        assertNull(VehicleModelCodes.normalize(""));
        assertNull(VehicleModelCodes.normalize("   "));
    }
}
