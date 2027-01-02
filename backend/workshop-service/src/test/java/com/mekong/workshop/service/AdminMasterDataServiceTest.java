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
    private ServiceOperationRepository operations;
    @Mock
    private MaintenancePackageRepository maintenancePackages;
    @Mock
    private MaintenancePackageOperationRepository packageOperations;
    @Mock
    private MaintenancePackageModelPriceRepository modelPrices;
    @Mock
    private WarrantyPolicyRepository warrantyPolicies;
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

    @Test
    void replacePackageOperationsFlushesDeleteBeforeInsertingNewLinks() {
        UUID packageId = UUID.randomUUID();
        UUID opId = UUID.randomUUID();
        com.mekong.workshop.entity.MaintenancePackage pkg = new com.mekong.workshop.entity.MaintenancePackage();
        pkg.setId(packageId);
        com.mekong.workshop.entity.ServiceOperation op = new com.mekong.workshop.entity.ServiceOperation();
        op.setId(opId);
        op.setActive(true);
        com.mekong.workshop.entity.MaintenancePackageOperation oldLink =
                new com.mekong.workshop.entity.MaintenancePackageOperation();
        oldLink.setMaintenancePackageId(packageId);
        oldLink.setOperationId(opId);

        when(maintenancePackages.findById(packageId)).thenReturn(Optional.of(pkg));
        when(operations.findAllById(List.of(opId))).thenReturn(List.of(op));
        when(packageOperations.findByMaintenancePackageIdOrderBySortOrderAscOperationIdAsc(packageId))
                .thenReturn(List.of(oldLink));
        when(maintenancePackages.findAllByOrderByMileageMilestoneAsc()).thenReturn(List.of(pkg));
        when(operations.findAll()).thenReturn(List.of(op));

        service.replacePackageOperations(packageId, List.of(opId));

        org.mockito.InOrder order = org.mockito.Mockito.inOrder(packageOperations);
        order.verify(packageOperations).deleteAll(List.of(oldLink));
        order.verify(packageOperations).flush();
        order.verify(packageOperations).saveAll(any());
    }

    @Test
    void adminMasterDataNormalizesModelCodesAndUppercasesOperationCategory() {
        when(operations.findByOperationCodeIgnoreCase("OP-HILUX-01")).thenReturn(Optional.empty());
        when(operations.save(any(com.mekong.workshop.entity.ServiceOperation.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        var savedOp = service.saveOperation(null, new AdminMasterDataRequests.ServiceOperationRequest(
                "op-hilux-01", "Kiểm tra cầu", "drivetrain",
                new java.math.BigDecimal("1.00"), new java.math.BigDecimal("350000"), "Hilux Revo", true));
        assertEquals("DRIVETRAIN", savedOp.getCategory());
        assertEquals("HILUX", savedOp.getModel());

        UUID packageId = UUID.randomUUID();
        when(maintenancePackages.findById(packageId))
                .thenReturn(Optional.of(new com.mekong.workshop.entity.MaintenancePackage()));
        when(modelPrices.findByMaintenancePackageIdInAndModelCodeIgnoreCase(List.of(packageId), "COROLLA-CROSS"))
                .thenReturn(List.of());
        when(modelPrices.save(any(com.mekong.workshop.entity.MaintenancePackageModelPrice.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        var savedPrice = service.saveMaintenanceModelPrice(packageId,
                new AdminMasterDataRequests.MaintenanceModelPriceRequest(
                        "Corolla Cross", new java.math.BigDecimal("500000"), new java.math.BigDecimal("900000")));
        assertEquals("COROLLA-CROSS", savedPrice.getModelCode());

        when(warrantyPolicies.findById("WP-HILUX")).thenReturn(Optional.empty());
        when(warrantyPolicies.existsById("WP-HILUX")).thenReturn(false);
        when(warrantyPolicies.findByModelCodeIgnoreCase("HILUX")).thenReturn(Optional.empty());
        when(warrantyPolicies.save(any(com.mekong.workshop.entity.WarrantyPolicy.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        var savedPolicy = service.saveWarrantyPolicy(null,
                new AdminMasterDataRequests.WarrantyPolicyRequest("wp-hilux", "Hilux Revo", 36, 100000, true));
        assertEquals("HILUX", savedPolicy.getModelCode());
    }
}
