package com.mekong.sales.mapper;

import com.mekong.sales.dto.response.*;
import com.mekong.sales.entity.*;
import java.time.ZoneOffset;
import java.time.OffsetDateTime;
import org.springframework.stereotype.Component;

@Component
public class TestDriveMapper {
    public TestDriveResponse response(TestDriveAppointment appointment, Customer customer, int slotMinutes) {
        return new TestDriveResponse(appointment.getId(), appointment.getLeadId(), appointment.getCustomerId(),
                customer == null ? null : new TestDriveCustomerSummary(customer.getCustomerId(), customer.getFullName(), customer.getPhone()),
                appointment.getSalesStaffId(), appointment.getVin(), appointment.getAppointmentDate().withOffsetSameInstant(ZoneOffset.UTC),
                appointment.getLicenseImageUrl(), appointment.getStatus(), appointment.getFeedbackNotes(),
                utc(appointment.getEndAt() == null ? appointment.getAppointmentDate().plusMinutes(slotMinutes) : appointment.getEndAt()),
                utc(appointment.getCreatedAt()));
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
