package com.mekong.parts.entity;

import com.mekong.parts.dto.JobCardPartResponseDTO;
import com.mekong.parts.dto.JobCardPartStatus;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Unit Test: JobCardPart Entity & DTO Mapping")
class JobCardPartMappingUnitTest {

    @Test
    @DisplayName("Khởi tạo JobCardPart với Builder thành công")
    void testJobCardPartBuilder() {
        UUID itemId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        LocalDateTime now = LocalDateTime.now();

        JobCardPart item = JobCardPart.builder()
                .itemId(itemId)
                .jobCardId(jobCardId)
                .partId(partId)
                .quantityRequested(4)
                .quantityIssued(2)
                .unitPrice(new BigDecimal("250000.00"))
                .status(JobCardPartStatus.APPROVED)
                .issuedBy(staffId)
                .issuedAt(now)
                .build();

        assertEquals(itemId, item.getItemId());
        assertEquals(jobCardId, item.getJobCardId());
        assertEquals(partId, item.getPartId());
        assertEquals(4, item.getQuantityRequested());
        assertEquals(2, item.getQuantityIssued());
        assertEquals(new BigDecimal("250000.00"), item.getUnitPrice());
        assertEquals(JobCardPartStatus.APPROVED, item.getStatus());
        assertEquals(staffId, item.getIssuedBy());
        assertEquals(now, item.getIssuedAt());
    }

    @Test
    @DisplayName("Kiểm tra giá trị mặc định của quantityIssued là 0")
    void testDefaultQuantityIssued() {
        JobCardPart item = JobCardPart.builder()
                .jobCardId(UUID.randomUUID())
                .partId(UUID.randomUUID())
                .quantityRequested(2)
                .unitPrice(new BigDecimal("100000.00"))
                .status(JobCardPartStatus.DRAFT)
                .build();

        assertEquals(0, item.getQuantityIssued(), "Mặc định quantityIssued phải bằng 0");
    }

    @Test
    @DisplayName("Kiểm tra equals và hashCode dựa trên itemId")
    void testEqualsAndHashCode() {
        UUID id1 = UUID.randomUUID();
        UUID id2 = UUID.randomUUID();

        JobCardPart p1 = JobCardPart.builder().itemId(id1).build();
        JobCardPart p2 = JobCardPart.builder().itemId(id1).build();
        JobCardPart p3 = JobCardPart.builder().itemId(id2).build();

        assertEquals(p1, p2);
        assertNotEquals(p1, p3);
        assertEquals(p1.hashCode(), p2.hashCode());
    }

    @Test
    @DisplayName("Xác nhận đầy đủ 7 giá trị của JobCardPartStatus khớp CHECK constraint")
    void testJobCardPartStatusEnumValues() {
        assertEquals(7, JobCardPartStatus.values().length);
        assertNotNull(JobCardPartStatus.valueOf("DRAFT"));
        assertNotNull(JobCardPartStatus.valueOf("WAITING_APPROVAL"));
        assertNotNull(JobCardPartStatus.valueOf("APPROVED"));
        assertNotNull(JobCardPartStatus.valueOf("RESERVED"));
        assertNotNull(JobCardPartStatus.valueOf("OUT_OF_STOCK"));
        assertNotNull(JobCardPartStatus.valueOf("ISSUED"));
        assertNotNull(JobCardPartStatus.valueOf("RETURNED"));
    }

    @Test
    @DisplayName("Kiểm tra khởi tạo và Getter/Setter của JobCardPartResponseDTO")
    void testJobCardPartResponseDTO() {
        UUID itemId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        LocalDateTime now = LocalDateTime.now();

        JobCardPartResponseDTO dto = JobCardPartResponseDTO.builder()
                .itemId(itemId)
                .jobCardId(jobCardId)
                .partId(partId)
                .partNumber("PT-000001")
                .partName("Má phanh trước")
                .unit("Bộ")
                .quantityRequested(2)
                .quantityIssued(2)
                .unitPrice(new BigDecimal("500000.00"))
                .totalAmount(new BigDecimal("1000000.00"))
                .status(JobCardPartStatus.ISSUED)
                .issuedBy(staffId)
                .issuedAt(now)
                .build();

        assertEquals(itemId, dto.getItemId());
        assertEquals(jobCardId, dto.getJobCardId());
        assertEquals(partId, dto.getPartId());
        assertEquals("PT-000001", dto.getPartNumber());
        assertEquals("Má phanh trước", dto.getPartName());
        assertEquals("Bộ", dto.getUnit());
        assertEquals(2, dto.getQuantityRequested());
        assertEquals(2, dto.getQuantityIssued());
        assertEquals(new BigDecimal("500000.00"), dto.getUnitPrice());
        assertEquals(new BigDecimal("1000000.00"), dto.getTotalAmount());
        assertEquals(JobCardPartStatus.ISSUED, dto.getStatus());
        assertEquals(staffId, dto.getIssuedBy());
        assertEquals(now, dto.getIssuedAt());
    }
}
