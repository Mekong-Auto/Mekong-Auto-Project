package com.mekong.workshop.service;

import com.mekong.workshop.dto.AdminMasterDataRequests;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminMasterDataServiceTest {

    @Mock
    private ServiceBayRepository bays;
    @Mock
    private JobCardRepository jobCards;
    @Mock
    private JobTaskRepository jobTasks;
    @InjectMocks
    private AdminMasterDataService service;

    @Test
    void refusesToDeactivateServiceBayInUseByAnActiveJobCardOrTask() {
        short bayId = 7;
        ServiceBay bay = new ServiceBay();
        bay.setId(bayId);
        bay.setActive(true);
        when(bays.findById(bayId)).thenReturn(Optional.of(bay));
        when(jobCards.countActiveJobCardsUsingBay(
                eq(bayId), eq(new UUID(0L, 0L)), eq(List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED"))))
                .thenReturn(1L);

        BusinessException exception = assertThrows(
                BusinessException.class, () -> service.setBayActive(bayId, false));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("SERVICE_BAY_IN_USE", exception.getCode());
        verify(bays, never()).save(bay);
    }

    @Test
    void refusesToDeactivateBayAssignedToAnActiveTask() {
        short bayId = 7;
        ServiceBay bay = new ServiceBay();
        bay.setId(bayId);
        bay.setActive(true);
        when(bays.findById(bayId)).thenReturn(Optional.of(bay));
        when(jobCards.countActiveJobCardsUsingBay(
                eq(bayId), eq(new UUID(0L, 0L)), eq(List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED"))))
                .thenReturn(0L);
        when(jobTasks.existsByBayIdAndStatusIn(
                bayId, List.of("DISPATCHED", "IN_PROGRESS", "PAUSED"))).thenReturn(true);

        BusinessException exception = assertThrows(
                BusinessException.class, () -> service.setBayActive(bayId, false));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("SERVICE_BAY_IN_USE", exception.getCode());
        verify(bays, never()).save(bay);
    }

    @Test
    void updateEndpointCannotBypassBayDeactivationGuard() {
        short bayId = 7;
        ServiceBay bay = new ServiceBay();
        bay.setId(bayId);
        bay.setBayNumber("BAY-07");
        bay.setActive(true);
        when(bays.findById(bayId)).thenReturn(Optional.of(bay));
        when(jobCards.countActiveJobCardsUsingBay(
                eq(bayId), eq(new UUID(0L, 0L)), eq(List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED"))))
                .thenReturn(1L);

        BusinessException exception = assertThrows(
                BusinessException.class,
                () -> service.saveBay(bayId, new AdminMasterDataRequests.ServiceBayRequest("BAY-07", false)));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("SERVICE_BAY_IN_USE", exception.getCode());
        verify(bays, never()).save(bay);
    }

    @Test
    void deactivatesServiceBayWhenNoActiveJobCardsOrTasksUseIt() {
        short bayId = 7;
        ServiceBay bay = new ServiceBay();
        bay.setId(bayId);
        bay.setActive(true);
        when(bays.findById(bayId)).thenReturn(Optional.of(bay));
        when(jobCards.countActiveJobCardsUsingBay(
                eq(bayId), eq(new UUID(0L, 0L)), eq(List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED"))))
                .thenReturn(0L);
        when(jobTasks.existsByBayIdAndStatusIn(
                bayId, List.of("DISPATCHED", "IN_PROGRESS", "PAUSED"))).thenReturn(false);
        when(bays.save(bay)).thenReturn(bay);

        ServiceBay saved = service.setBayActive(bayId, false);

        assertEquals(false, saved.isActive());
        verify(bays).save(bay);
    }

    @Test
    void saveBayDefaultsBayTypeToQuickServiceNormalizesValidEnumAndRejectsInvalidEnum() {
        when(bays.findAll()).thenReturn(List.of());
        when(bays.save(any(ServiceBay.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ServiceBay defaulted = service.saveBay(null,
                new AdminMasterDataRequests.ServiceBayRequest("BAY-26", true));
        assertEquals("BAY-26", defaulted.getBayNumber());
        assertEquals("QUICK_SERVICE", defaulted.getBayType());

        ServiceBay normalized = service.saveBay(null,
                new AdminMasterDataRequests.ServiceBayRequest("BAY-27", " heavy_repair ", true));
        assertEquals("HEAVY_REPAIR", normalized.getBayType());

        ServiceBay existing = new ServiceBay();
        existing.setId((short) 8);
        existing.setBayNumber("BAY-08");
        existing.setBayType("PAINT_BODY");
        existing.setActive(true);
        when(bays.findById((short) 8)).thenReturn(Optional.of(existing));
        ServiceBay preserved = service.saveBay((short) 8,
                new AdminMasterDataRequests.ServiceBayRequest("BAY-08", null, true));
        assertEquals("PAINT_BODY", preserved.getBayType());

        BusinessException invalid = assertThrows(BusinessException.class,
                () -> service.saveBay(null,
                        new AdminMasterDataRequests.ServiceBayRequest("BAY-28", "INVALID_TYPE", true)));
        assertEquals(HttpStatus.BAD_REQUEST, invalid.getStatus());
        assertEquals("BAY_TYPE_INVALID", invalid.getCode());
    }
}
