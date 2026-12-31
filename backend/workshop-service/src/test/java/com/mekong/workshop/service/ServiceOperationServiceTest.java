package com.mekong.workshop.service;

import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.repository.ServiceOperationRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ServiceOperationServiceTest {

    @Mock
    private ServiceOperationRepository repository;

    @Test
    void normalizesHiluxRevoToHiluxAndReturnsAllElevenOperations() {
        ServiceOperationService service = new ServiceOperationService(repository);
        List<ServiceOperation> hiluxCatalog = new ArrayList<>();
        for (int i = 1; i <= 9; i++) {
            hiluxCatalog.add(operation("GENERIC_" + i, "ENGINE", null));
        }
        hiluxCatalog.add(operation("HILUX_REVO_DRIVELINE_INSPECTION", "DRIVETRAIN", "HILUX"));
        hiluxCatalog.add(operation("HILUX_REVO_CHASSIS_LOAD_INSPECTION", "CHASSIS", "HILUX"));

        when(repository.findActiveOperationsForModel("HILUX")).thenReturn(hiluxCatalog);

        List<ServiceOperation> result = service.list("HILUX-REVO", null);

        assertEquals(11, result.size());
        verify(repository).findActiveOperationsForModel("HILUX");
    }

    @Test
    void normalizesUnderscoreModelAndCategoryAndFallsBackToGenericWhenBlank() {
        ServiceOperationService service = new ServiceOperationService(repository);
        ServiceOperation driveline = operation("HILUX_REVO_DRIVELINE_INSPECTION", "DRIVETRAIN", "HILUX");
        ServiceOperation generic = operation("OIL_CHANGE", "ENGINE", null);

        when(repository.findActiveOperationsForModelAndCategory("HILUX", "DRIVETRAIN"))
                .thenReturn(List.of(driveline));
        when(repository.findActiveGenericOperations()).thenReturn(List.of(generic));

        assertEquals(1, service.list(" hilux_revo ", " drivetrain ").size());
        assertEquals(1, service.list("   ", null).size());
        verify(repository).findActiveOperationsForModelAndCategory("HILUX", "DRIVETRAIN");
        verify(repository).findActiveGenericOperations();
    }

    @Test
    void normalizesSpaceSeparatedModelsAndHandlesNullModelWithAndWithoutCategory() {
        ServiceOperationService service = new ServiceOperationService(repository);
        ServiceOperation hiluxOp = operation("HILUX_OP", "CHASSIS", "HILUX");
        ServiceOperation corollaCrossOp = operation("CC_OP", "MAINTENANCE", "COROLLA-CROSS");
        ServiceOperation genericMaint = operation("GEN_MAINT", "MAINTENANCE", null);
        ServiceOperation genericAll = operation("GEN_ALL", "ENGINE", null);

        when(repository.findActiveOperationsForModel("HILUX")).thenReturn(List.of(hiluxOp));
        when(repository.findActiveOperationsForModel("COROLLA-CROSS")).thenReturn(List.of(corollaCrossOp));
        when(repository.findActiveGenericOperationsByCategory("MAINTENANCE")).thenReturn(List.of(genericMaint));
        when(repository.findActiveGenericOperations()).thenReturn(List.of(genericAll));

        assertEquals(1, service.list("HILUX REVO", null).size());
        assertEquals(1, service.list("Corolla Cross", null).size());
        assertEquals(1, service.list(null, " maintenance ").size());
        assertEquals(1, service.list(null, null).size());

        verify(repository).findActiveOperationsForModel("HILUX");
        verify(repository).findActiveOperationsForModel("COROLLA-CROSS");
        verify(repository).findActiveGenericOperationsByCategory("MAINTENANCE");
        verify(repository).findActiveGenericOperations();
    }

    private ServiceOperation operation(String code, String category, String model) {
        ServiceOperation op = new ServiceOperation();
        op.setId(UUID.randomUUID());
        op.setOperationCode(code);
        op.setName(code);
        op.setCategory(category);
        op.setStandardLaborHours(new BigDecimal("0.50"));
        op.setDefaultHourlyRate(new BigDecimal("350000.00"));
        op.setModel(model);
        op.setActive(true);
        return op;
    }
}
