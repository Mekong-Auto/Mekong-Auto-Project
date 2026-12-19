package com.mekong.workshop.util;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class WorkshopServiceTypesTest {

    @Test
    void normalizesAllFiveServiceTypesAndAliasesForAppointments() {
        assertEquals("PERIODIC_MAINTENANCE", WorkshopServiceTypes.normalizeAppointmentType("PERIODIC_MAINTENANCE"));
        assertEquals("PERIODIC_MAINTENANCE", WorkshopServiceTypes.normalizeAppointmentType("maintenance"));
        assertEquals("GENERAL_REPAIR", WorkshopServiceTypes.normalizeAppointmentType("GENERAL_REPAIR"));
        assertEquals("GENERAL_REPAIR", WorkshopServiceTypes.normalizeAppointmentType("repair"));
        assertEquals("INSPECTION_PACKAGE", WorkshopServiceTypes.normalizeAppointmentType("INSPECTION_PACKAGE"));
        assertEquals("INSPECTION_PACKAGE", WorkshopServiceTypes.normalizeAppointmentType("PACKAGE_INSPECTION"));
        assertEquals("INSPECTION_PACKAGE", WorkshopServiceTypes.normalizeAppointmentType("inspection"));
        assertEquals("WARRANTY_CLAIM", WorkshopServiceTypes.normalizeAppointmentType("WARRANTY_CLAIM"));
        assertEquals("WARRANTY_CLAIM", WorkshopServiceTypes.normalizeAppointmentType("warranty"));
        assertEquals("RECALL", WorkshopServiceTypes.normalizeAppointmentType("RECALL"));
        assertEquals("RECALL_SERVICE", WorkshopServiceTypes.normalizeAppointmentType("RECALL_SERVICE"));
        assertNull(WorkshopServiceTypes.normalizeAppointmentType("BODY_PAINT"));
        assertNull(WorkshopServiceTypes.normalizeAppointmentType("UNKNOWN"));
        assertNull(WorkshopServiceTypes.normalizeAppointmentType("   "));
        assertNull(WorkshopServiceTypes.normalizeAppointmentType(null));
    }

    @Test
    void normalizesAllFiveServiceTypesAndAliasesForJobCards() {
        assertEquals("PERIODIC_MAINTENANCE", WorkshopServiceTypes.normalizeJobCardServiceType("MAINTENANCE"));
        assertEquals("PERIODIC_MAINTENANCE", WorkshopServiceTypes.normalizeJobCardServiceType("PERIODIC_MAINTENANCE"));
        assertEquals("GENERAL_REPAIR", WorkshopServiceTypes.normalizeJobCardServiceType("REPAIR"));
        assertEquals("GENERAL_REPAIR", WorkshopServiceTypes.normalizeJobCardServiceType("GENERAL_REPAIR"));
        assertEquals("INSPECTION_PACKAGE", WorkshopServiceTypes.normalizeJobCardServiceType("INSPECTION"));
        assertEquals("INSPECTION_PACKAGE", WorkshopServiceTypes.normalizeJobCardServiceType("PACKAGE_INSPECTION"));
        assertEquals("INSPECTION_PACKAGE", WorkshopServiceTypes.normalizeJobCardServiceType("INSPECTION_PACKAGE"));
        assertEquals("WARRANTY_CLAIM", WorkshopServiceTypes.normalizeJobCardServiceType("WARRANTY"));
        assertEquals("WARRANTY_CLAIM", WorkshopServiceTypes.normalizeJobCardServiceType("WARRANTY_CLAIM"));
        assertEquals("RECALL_SERVICE", WorkshopServiceTypes.normalizeJobCardServiceType("RECALL"));
        assertEquals("RECALL_SERVICE", WorkshopServiceTypes.normalizeJobCardServiceType("RECALL_SERVICE"));
        assertEquals("BODY_PAINT", WorkshopServiceTypes.normalizeJobCardServiceType("BODY_PAINT"));
        assertNull(WorkshopServiceTypes.normalizeJobCardServiceType("INVALID_TYPE"));
        assertNull(WorkshopServiceTypes.normalizeJobCardServiceType(null));
    }
}
