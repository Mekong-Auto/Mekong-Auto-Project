package com.mekong.sales.repository;

import com.mekong.sales.dto.request.TestDriveListRequest;
import com.mekong.sales.entity.*;
import jakarta.persistence.criteria.*;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.*;

class TestDriveSpecificationsTest {
    @Test @SuppressWarnings("unchecked") void allFiltersKeepOwnerAndInclusiveExclusiveDateBounds() {
        Root<TestDriveAppointment> root=mock(Root.class); var builder=mock(CriteriaBuilder.class);
        Path<Object> ownerPath=mock(Path.class); Path<OffsetDateTime> date=mock(Path.class);
        when(root.get("salesStaffId")).thenReturn(ownerPath); when(root.<OffsetDateTime>get("appointmentDate")).thenReturn(date);
        UUID forced=UUID.randomUUID(), supplied=UUID.randomUUID(); var request=new TestDriveListRequest();
        request.setSalesStaffId(supplied.toString()); request.setLeadId(UUID.randomUUID().toString());
        request.setCustomerId(UUID.randomUUID().toString()); request.setVin("tstp5xxx000000001"); request.setStatus(TestDriveStatus.SCHEDULED);
        request.setFrom("2030-01-01T00:00:00Z"); request.setTo("2030-01-02T00:00:00Z");
        TestDriveSpecifications.filter(request,forced).toPredicate(root,null,builder);
        verify(builder).equal(ownerPath,forced); verify(builder,never()).equal(ownerPath,supplied);
        verify(builder).greaterThanOrEqualTo(date,request.getFrom()); verify(builder).lessThan(date,request.getTo());
        verify(root).get("leadId"); verify(root).get("customerId"); verify(root).get("vin"); verify(root).get("status");
    }
}
