package com.mekong.workshop.service;

import com.mekong.workshop.dto.InspectionPackageQuoteRequest;
import com.mekong.workshop.entity.InspectionGroup;
import com.mekong.workshop.entity.InspectionPackage;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.InspectionGroupRepository;
import com.mekong.workshop.repository.InspectionPackageRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class InspectionCatalogServiceTest {

    private final InspectionPackageRepository packages = mock(InspectionPackageRepository.class);
    private final InspectionGroupRepository groups = mock(InspectionGroupRepository.class);
    private final InspectionCatalogService service = new InspectionCatalogService(packages, groups);

    @Test
    void quoteAppliesIncludedSystemsExtraPriceAndRepairDiscount() {
        InspectionPackage inspectionPackage = new InspectionPackage();
        inspectionPackage.setCode("TOPIC");
        inspectionPackage.setSelectionMode("COUNT");
        inspectionPackage.setMinSystems(2);
        inspectionPackage.setIncludedSystems(2);
        inspectionPackage.setBasePrice(new BigDecimal("600000.00"));
        inspectionPackage.setExtraSystemPrice(new BigDecimal("50000.00"));
        inspectionPackage.setRepairDiscountPercent(new BigDecimal("50.00"));
        when(packages.findByCodeIgnoreCaseAndActiveTrue("TOPIC"))
                .thenReturn(Optional.of(inspectionPackage));
        when(groups.findByActiveTrueOrderBySortOrderAscCodeAsc()).thenReturn(List.of(
                group("ENGINE"), group("BRAKES"), group("ELECTRICAL")));

        var quote = service.quote(" topic ", new InspectionPackageQuoteRequest(
                List.of("ENGINE", "BRAKES", "ELECTRICAL"), "REPAIR"));

        assertEquals(3, quote.systemCount());
        assertEquals(new BigDecimal("600000.00"), quote.base());
        assertEquals(new BigDecimal("50000.00"), quote.extra());
        assertEquals(new BigDecimal("325000.00"), quote.payable());
    }

    @Test
    void quoteRejectsDuplicateAndInsufficientSystemSelections() {
        InspectionPackage inspectionPackage = new InspectionPackage();
        inspectionPackage.setCode("TOPIC");
        inspectionPackage.setSelectionMode("COUNT");
        inspectionPackage.setMinSystems(2);
        inspectionPackage.setIncludedSystems(2);
        inspectionPackage.setBasePrice(new BigDecimal("600000.00"));
        inspectionPackage.setExtraSystemPrice(new BigDecimal("50000.00"));
        inspectionPackage.setRepairDiscountPercent(new BigDecimal("50.00"));
        when(packages.findByCodeIgnoreCaseAndActiveTrue("TOPIC"))
                .thenReturn(Optional.of(inspectionPackage));
        when(groups.findByActiveTrueOrderBySortOrderAscCodeAsc())
                .thenReturn(List.of(group("ENGINE"), group("BRAKES")));

        BusinessException duplicate = assertThrows(BusinessException.class,
                () -> service.quote("TOPIC", new InspectionPackageQuoteRequest(
                        List.of("ENGINE", " engine "), "PENDING")));
        assertEquals("INSPECTION_SYSTEM_DUPLICATE", duplicate.getCode());

        BusinessException insufficient = assertThrows(BusinessException.class,
                () -> service.quote("TOPIC", new InspectionPackageQuoteRequest(
                        List.of("ENGINE"), "PENDING")));
        assertEquals("INSPECTION_SYSTEMS_INSUFFICIENT", insufficient.getCode());
    }

    private InspectionGroup group(String code) {
        InspectionGroup group = new InspectionGroup();
        group.setCode(code);
        return group;
    }
}
