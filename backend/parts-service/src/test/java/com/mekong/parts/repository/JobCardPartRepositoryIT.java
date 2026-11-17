package com.mekong.parts.repository;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.dto.JobCardPartStatus;
import com.mekong.parts.entity.JobCardPart;
import com.mekong.parts.entity.Part;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: JobCardPartRepository trên PostgreSQL 17 Thật")
class JobCardPartRepositoryIT {

    @Autowired
    private JobCardPartRepository jobCardPartRepository;

    @Autowired
    private PartRepository partRepository;

    private Part createAndSavePart() {
        String uniqueCode = "JC-PART-" + UUID.randomUUID().toString().substring(0, 8);
        return partRepository.saveAndFlush(Part.builder()
                .partNumber(uniqueCode)
                .partName("[JC Test] " + uniqueCode)
                .unit("Cái")
                .unitCost(new BigDecimal("100000.00"))
                .retailPrice(new BigDecimal("150000.00"))
                .warrantyMonths((short) 12)
                .minSafetyStock(5)
                .build());
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra lưu và truy vấn JobCardPart theo jobCardId")
    void testSaveAndFindByJobCardId() {
        Part part = createAndSavePart();
        UUID jobCardId = UUID.randomUUID();

        JobCardPart item = JobCardPart.builder()
                .jobCardId(jobCardId)
                .partId(part.getPartId())
                .quantityRequested(2)
                .quantityIssued(0)
                .unitPrice(new BigDecimal("150000.00"))
                .status(JobCardPartStatus.APPROVED)
                .build();

        JobCardPart saved = jobCardPartRepository.saveAndFlush(item);
        assertNotNull(saved.getItemId(), "ItemId phải được sinh tự động bởi gen_random_uuid()");

        List<JobCardPart> items = jobCardPartRepository.findByJobCardId(jobCardId);
        assertEquals(1, items.size());
        assertEquals(part.getPartId(), items.get(0).getPartId());
        assertEquals(JobCardPartStatus.APPROVED, items.get(0).getStatus());
        assertEquals(2, items.get(0).getQuantityRequested());
        assertEquals(0, items.get(0).getQuantityIssued());
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra lọc theo trạng thái phụ tùng trong Job Card (findByJobCardIdAndStatus)")
    void testFindByJobCardIdAndStatus() {
        Part part1 = createAndSavePart();
        Part part2 = createAndSavePart();
        UUID jobCardId = UUID.randomUUID();

        JobCardPart item1 = JobCardPart.builder()
                .jobCardId(jobCardId)
                .partId(part1.getPartId())
                .quantityRequested(1)
                .unitPrice(new BigDecimal("150000.00"))
                .status(JobCardPartStatus.APPROVED)
                .build();

        JobCardPart item2 = JobCardPart.builder()
                .jobCardId(jobCardId)
                .partId(part2.getPartId())
                .quantityRequested(4)
                .unitPrice(new BigDecimal("200000.00"))
                .status(JobCardPartStatus.RESERVED)
                .build();

        jobCardPartRepository.saveAndFlush(item1);
        jobCardPartRepository.saveAndFlush(item2);

        List<JobCardPart> approvedList = jobCardPartRepository.findByJobCardIdAndStatus(jobCardId, JobCardPartStatus.APPROVED);
        assertEquals(1, approvedList.size());
        assertEquals(part1.getPartId(), approvedList.get(0).getPartId());

        List<JobCardPart> reservedList = jobCardPartRepository.findByJobCardIdAndStatus(jobCardId, JobCardPartStatus.RESERVED);
        assertEquals(1, reservedList.size());
        assertEquals(part2.getPartId(), reservedList.get(0).getPartId());

        long totalCount = jobCardPartRepository.countByJobCardId(jobCardId);
        assertEquals(2, totalCount);

        long approvedCount = jobCardPartRepository.countByJobCardIdAndStatus(jobCardId, JobCardPartStatus.APPROVED);
        assertEquals(1, approvedCount);
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra tra cứu theo partId và trạng thái (findByPartIdAndStatus)")
    void testFindByPartIdAndStatus() {
        Part part = createAndSavePart();
        UUID jobCard1 = UUID.randomUUID();
        UUID jobCard2 = UUID.randomUUID();

        JobCardPart item1 = JobCardPart.builder()
                .jobCardId(jobCard1)
                .partId(part.getPartId())
                .quantityRequested(2)
                .unitPrice(new BigDecimal("150000.00"))
                .status(JobCardPartStatus.RESERVED)
                .build();

        JobCardPart item2 = JobCardPart.builder()
                .jobCardId(jobCard2)
                .partId(part.getPartId())
                .quantityRequested(3)
                .unitPrice(new BigDecimal("150000.00"))
                .status(JobCardPartStatus.ISSUED)
                .issuedBy(UUID.randomUUID())
                .issuedAt(LocalDateTime.now())
                .build();

        jobCardPartRepository.saveAndFlush(item1);
        jobCardPartRepository.saveAndFlush(item2);

        List<JobCardPart> allByPart = jobCardPartRepository.findByPartId(part.getPartId());
        assertEquals(2, allByPart.size());

        List<JobCardPart> reservedByPart = jobCardPartRepository.findByPartIdAndStatus(part.getPartId(), JobCardPartStatus.RESERVED);
        assertEquals(1, reservedByPart.size());
        assertEquals(jobCard1, reservedByPart.get(0).getJobCardId());
        assertEquals(2, reservedByPart.get(0).getQuantityRequested());
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra cập nhật trạng thái xuất kho (ISSUED) và thông tin người xuất")
    void testUpdateToIssuedStatus() {
        Part part = createAndSavePart();
        UUID jobCardId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        LocalDateTime issueTime = LocalDateTime.now();

        JobCardPart item = JobCardPart.builder()
                .jobCardId(jobCardId)
                .partId(part.getPartId())
                .quantityRequested(2)
                .quantityIssued(0)
                .unitPrice(new BigDecimal("150000.00"))
                .status(JobCardPartStatus.APPROVED)
                .build();

        JobCardPart saved = jobCardPartRepository.saveAndFlush(item);

        // Giả lập bước xuất kho vật lý
        saved.setQuantityIssued(2);
        saved.setStatus(JobCardPartStatus.ISSUED);
        saved.setIssuedBy(staffId);
        saved.setIssuedAt(issueTime);
        jobCardPartRepository.saveAndFlush(saved);

        JobCardPart reloaded = jobCardPartRepository.findById(saved.getItemId()).orElseThrow();
        assertEquals(JobCardPartStatus.ISSUED, reloaded.getStatus());
        assertEquals(2, reloaded.getQuantityIssued());
        assertEquals(staffId, reloaded.getIssuedBy());
        assertNotNull(reloaded.getIssuedAt());
    }
}
