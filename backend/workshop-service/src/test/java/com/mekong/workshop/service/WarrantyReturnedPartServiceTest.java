package com.mekong.workshop.service;

import com.mekong.workshop.dto.WarrantyReturnedPartCreateRequest;
import com.mekong.workshop.dto.WarrantyReturnedPartResponse;
import com.mekong.workshop.dto.WarrantyReturnedPartStatusUpdateRequest;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WarrantyReturnedPart;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyReturnedPartRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WarrantyReturnedPartServiceTest {

    private WarrantyReturnedPartRepository returnedPartRepository;
    private WarrantyClaimRepository warrantyClaimRepository;
    private JobCardRepository jobCardRepository;
    private WarrantyReturnedPartService service;

    @BeforeEach
    void setUp() {
        returnedPartRepository = mock(WarrantyReturnedPartRepository.class);
        warrantyClaimRepository = mock(WarrantyClaimRepository.class);
        jobCardRepository = mock(JobCardRepository.class);
        service = new WarrantyReturnedPartService(
                returnedPartRepository, warrantyClaimRepository, jobCardRepository);
    }

    @Test
    void createForClaimInheritsJobCardIdAndInitializesPendingReturn() {
        UUID jobCardId = UUID.randomUUID();
        WarrantyClaim claim = new WarrantyClaim();
        claim.setId(42L);
        claim.setJobCardId(jobCardId);
        when(warrantyClaimRepository.findById(42L)).thenReturn(Optional.of(claim));
        when(jobCardRepository.existsById(jobCardId)).thenReturn(true);
        when(returnedPartRepository.save(any(WarrantyReturnedPart.class))).thenAnswer(inv -> {
            WarrantyReturnedPart saved = inv.getArgument(0);
            saved.setId(UUID.randomUUID());
            return saved;
        });

        WarrantyReturnedPartResponse created = service.create(42L,
                new WarrantyReturnedPartCreateRequest(
                        null, null, "AIRBAG-MODULE-01", "Cụm bơm khí túi khí lỗi", 1,
                        null, "Đã tháo khỏi xe và niêm phong"),
                auth("WARRANTY_SPECIALIST"));

        assertNotNull(created.id());
        assertEquals(42L, created.warrantyClaimId());
        assertEquals(jobCardId, created.jobCardId());
        assertEquals("PENDING_RETURN", created.returnStatus());
        assertEquals("AIRBAG-MODULE-01", created.partNumber());
        assertEquals(1, created.quantity());
        assertEquals("warranty.staff", created.handledBy());
    }

    @Test
    void createRejectsMissingLinksAndInvalidQuantity() {
        BusinessException missingRef = assertThrows(BusinessException.class, () -> service.create(
                null,
                new WarrantyReturnedPartCreateRequest(null, null, "PT-001", "Phụ tùng", 1, null, null),
                auth("WARRANTY_SPECIALIST")));
        assertEquals(HttpStatus.BAD_REQUEST, missingRef.getStatus());
        assertEquals("RETURNED_PART_REFERENCE_REQUIRED", missingRef.getCode());

        UUID jobCardId = UUID.randomUUID();
        when(jobCardRepository.existsById(jobCardId)).thenReturn(true);
        BusinessException invalidQty = assertThrows(BusinessException.class, () -> service.create(
                null,
                new WarrantyReturnedPartCreateRequest(null, jobCardId, "PT-001", "Phụ tùng", 0, null, null),
                auth("FOREMAN_QC")));
        assertEquals(HttpStatus.BAD_REQUEST, invalidQty.getStatus());
        assertEquals("RETURNED_PART_QUANTITY_INVALID", invalidQty.getCode());
        verify(returnedPartRepository, never()).save(any());
    }

    @Test
    void statusTransitionsFollowLifecycleAndRejectTerminalChanges() {
        UUID id = UUID.randomUUID();
        WarrantyReturnedPart entity = new WarrantyReturnedPart();
        entity.setId(id);
        entity.setWarrantyClaimId(42L);
        entity.setPartNumber("AIRBAG-MODULE-01");
        entity.setPartName("Cụm túi khí");
        entity.setQuantity(1);
        entity.setReturnStatus("PENDING_RETURN");
        entity.setCreatedAt(OffsetDateTime.now());
        entity.setUpdatedAt(OffsetDateTime.now());

        when(returnedPartRepository.findByIdForUpdate(id)).thenReturn(Optional.of(entity));
        when(returnedPartRepository.save(entity)).thenReturn(entity);

        WarrantyReturnedPartResponse received = service.updateStatus(id,
                new WarrantyReturnedPartStatusUpdateRequest("RECEIVED_AT_WAREHOUSE", null, "Nhập kho thu hồi"),
                auth("FOREMAN_QC"));
        assertEquals("RECEIVED_AT_WAREHOUSE", received.returnStatus());

        WarrantyReturnedPartResponse shipped = service.updateStatus(id,
                new WarrantyReturnedPartStatusUpdateRequest("SHIPPED_TO_OEM", "VNPOST-OEM-999", "Đã gửi hãng"),
                auth("WARRANTY_SPECIALIST"));
        assertEquals("SHIPPED_TO_OEM", shipped.returnStatus());
        assertEquals("VNPOST-OEM-999", shipped.trackingNumber());

        BusinessException terminal = assertThrows(BusinessException.class, () -> service.updateStatus(id,
                new WarrantyReturnedPartStatusUpdateRequest("SCRAPPED", null, null),
                auth("WARRANTY_SPECIALIST")));
        assertEquals(HttpStatus.CONFLICT, terminal.getStatus());
        assertEquals("RETURNED_PART_INVALID_TRANSITION", terminal.getCode());
    }

    @Test
    void listFiltersByClaimIdOrJobCardId() {
        UUID jobCardId = UUID.randomUUID();
        WarrantyReturnedPart row = new WarrantyReturnedPart();
        row.setId(UUID.randomUUID());
        row.setWarrantyClaimId(10L);
        row.setJobCardId(jobCardId);
        row.setPartNumber("PT-001");
        row.setPartName("Cảm biến ABS");
        row.setQuantity(1);
        row.setReturnStatus("PENDING_RETURN");
        when(returnedPartRepository.findByWarrantyClaimIdOrderByCreatedAtDesc(10L)).thenReturn(List.of(row));
        when(returnedPartRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId)).thenReturn(List.of(row));

        assertEquals(1, service.list(10L, null).size());
        assertEquals(1, service.list(null, jobCardId).size());
        assertEquals(0, service.list(10L, UUID.randomUUID()).size());
    }

    private UsernamePasswordAuthenticationToken auth(String role) {
        return new UsernamePasswordAuthenticationToken("warranty.staff", "password",
                List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
