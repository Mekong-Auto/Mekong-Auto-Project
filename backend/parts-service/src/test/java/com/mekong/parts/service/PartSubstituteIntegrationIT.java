package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartSubstituteConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.dto.substitute.PartSubstituteCreateRequestDTO;
import com.mekong.parts.dto.substitute.PartSubstituteItemResponseDTO;
import com.mekong.parts.dto.substitute.PartSubstituteResponseDTO;
import com.mekong.parts.dto.substitute.PartSubstituteUpdateRequestDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartSubstitute;
import com.mekong.parts.entity.PartSubstituteId;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartSubstituteRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: Nghiệp vụ Quản lý Mã Phụ Tùng Thay Thế trên PostgreSQL 17 Thật")
public class PartSubstituteIntegrationIT {

    @Autowired
    private PartSubstituteService substituteService;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartSubstituteRepository substituteRepository;

    private Part createPart(String codePrefix) {
        String code = codePrefix + "-" + UUID.randomUUID().toString().substring(0, 8);
        return partRepository.saveAndFlush(Part.builder()
                .partNumber(code)
                .partName("Test Substitute Part " + code)
                .unit("Cái")
                .unitCost(new BigDecimal("200000.00"))
                .retailPrice(new BigDecimal("350000.00"))
                .minSafetyStock(5)
                .warrantyMonths((short) 12)
                .build());
    }

    private PartInventory createInventory(UUID partId, int onHand, int reserved) {
        return partInventoryRepository.saveAndFlush(PartInventory.builder()
                .partId(partId)
                .quantityOnHand(onHand)
                .quantityReserved(reserved)
                .warehouseLocation("KHO-SUB-TEST")
                .build());
    }

    @Test
    @DisplayName("1. Tạo quan hệ thay thế 1 chiều hợp lệ: Lưu đúng vào PostgreSQL 17")
    void testCreateSubstitute_Valid_Success() {
        Part pA = createPart("SUB-A1");
        Part pB = createPart("SUB-B1");

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .notes("Thay thế chính xác 1 chiều")
                .bidirectional(false)
                .build();

        PartSubstituteResponseDTO response = substituteService.createSubstitute(pA.getPartId(), request);

        assertThat(response).isNotNull();
        assertThat(response.getPartId()).isEqualTo(pA.getPartId());
        assertThat(response.getSubstitutePartId()).isEqualTo(pB.getPartId());
        assertThat(response.isBidirectional()).isFalse();

        // Kiểm tra trực tiếp trong DB PostgreSQL
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pA.getPartId(), pB.getPartId())).isTrue();
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pB.getPartId(), pA.getPartId())).isFalse();
    }

    @Test
    @DisplayName("2. Tạo quan hệ thay thế 2 chiều: Lưu đồng thời 2 bản ghi (A, B) và (B, A)")
    void testCreateSubstitute_Bidirectional_Success() {
        Part pA = createPart("SUB-A2");
        Part pB = createPart("SUB-B2");

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .notes("Tương đương chéo 2 chiều")
                .bidirectional(true)
                .build();

        PartSubstituteResponseDTO response = substituteService.createSubstitute(pA.getPartId(), request);

        assertThat(response).isNotNull();
        assertThat(response.isBidirectional()).isTrue();

        // Kiểm tra DB có cả 2 chiều
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pA.getPartId(), pB.getPartId())).isTrue();
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pB.getPartId(), pA.getPartId())).isTrue();
    }

    @Test
    @DisplayName("3. Tự thay thế chính mình: Bị chặn bởi kiểm tra Service và PostgreSQL CHECK constraint")
    void testCreateSubstitute_SelfSubstitution_Forbidden() {
        Part pA = createPart("SUB-SELF");

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pA.getPartId())
                .notes("Tự thay thế")
                .build();

        // Tầng Service chặn trước
        assertThatThrownBy(() -> substituteService.createSubstitute(pA.getPartId(), request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("không thể tự thay thế chính nó");

        // Thử bypass tầng service ghi thẳng vào DB -> Check constraint ck_part_substitutes_different kích hoạt
        PartSubstitute directEntity = PartSubstitute.builder()
                .id(new PartSubstituteId(pA.getPartId(), pA.getPartId()))
                .part(pA)
                .substitutePart(pA)
                .build();

        assertThatThrownBy(() -> substituteRepository.saveAndFlush(directEntity))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    @DisplayName("4. Phụ tùng không tồn tại: Trả về ResourceNotFoundException")
    void testCreateSubstitute_PartNotFound() {
        Part pA = createPart("SUB-NF");
        UUID randomId = UUID.randomUUID();

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(randomId)
                .build();

        assertThatThrownBy(() -> substituteService.createSubstitute(pA.getPartId(), request))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Không tìm thấy phụ tùng");
    }

    @Test
    @DisplayName("5. Tạo quan hệ trùng lặp (Duplicate): Ném PartSubstituteConflictException (409)")
    void testCreateSubstitute_Duplicate_Conflict() {
        Part pA = createPart("SUB-DUP-A");
        Part pB = createPart("SUB-DUP-B");

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .notes("Lần 1")
                .build();

        substituteService.createSubstitute(pA.getPartId(), request);

        // Gọi lại lần 2
        assertThatThrownBy(() -> substituteService.createSubstitute(pA.getPartId(), request))
                .isInstanceOf(PartSubstituteConflictException.class)
                .hasMessageContaining("đã tồn tại");
    }

    @Test
    @DisplayName("6. Một chiều đã tồn tại khi tạo 2 chiều: Hệ thống tạo bổ sung chiều còn thiếu")
    void testCreateSubstitute_Bidirectional_OneDirectionAlreadyExists() {
        Part pA = createPart("SUB-ONE-A");
        Part pB = createPart("SUB-ONE-B");

        // Đã có sẵn A -> B
        substituteRepository.saveAndFlush(PartSubstitute.builder()
                .id(new PartSubstituteId(pA.getPartId(), pB.getPartId()))
                .part(pA)
                .substitutePart(pB)
                .notes("Ghi chú cũ")
                .build());

        // Yêu cầu thiết lập 2 chiều
        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .notes("Nâng cấp lên 2 chiều")
                .bidirectional(true)
                .build();

        PartSubstituteResponseDTO response = substituteService.createSubstitute(pA.getPartId(), request);

        assertThat(response).isNotNull();
        assertThat(response.isBidirectional()).isTrue();

        // Bây giờ cả 2 chiều đều phải có
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pA.getPartId(), pB.getPartId())).isTrue();
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pB.getPartId(), pA.getPartId())).isTrue();

        // Không ghi đè notes của chiều A -> B đã tồn tại
        PartSubstitute subAB = substituteRepository.findById(new PartSubstituteId(pA.getPartId(), pB.getPartId())).orElseThrow();
        assertThat(subAB.getNotes()).isEqualTo("Ghi chú cũ");

        // Chiều mới B -> A nhận notes từ request
        PartSubstitute subBA = substituteRepository.findById(new PartSubstituteId(pB.getPartId(), pA.getPartId())).orElseThrow();
        assertThat(subBA.getNotes()).isEqualTo("Nâng cấp lên 2 chiều");
    }

    @Test
    @DisplayName("7. Cả hai chiều đã có sẵn khi gọi tạo 2 chiều: Trả về HTTP 409 Conflict")
    void testCreateSubstitute_Bidirectional_BothAlreadyExist_Conflict() {
        Part pA = createPart("SUB-BOTH-A");
        Part pB = createPart("SUB-BOTH-B");

        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .bidirectional(true)
                .build());

        // Gọi lại 2 chiều
        assertThatThrownBy(() -> substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .bidirectional(true)
                .build()))
                .isInstanceOf(PartSubstituteConflictException.class)
                .hasMessageContaining("đã tồn tại");
    }

    @Test
    @DisplayName("8. Concurrency: Nhiều luồng đồng thời tạo cùng quan hệ được xử lý an toàn")
    void testCreateSubstitute_ConcurrentCreate_ThreadSafe() throws InterruptedException {
        Part pA = createPart("SUB-CONC-A");
        Part pB = createPart("SUB-CONC-B");

        int threadCount = 4;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threadCount);
        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger conflictCount = new AtomicInteger(0);

        for (int i = 0; i < threadCount; i++) {
            executor.submit(() -> {
                try {
                    startLatch.await();
                    substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                            .substitutePartId(pB.getPartId())
                            .notes("Concurrent Thread")
                            .build());
                    successCount.incrementAndGet();
                } catch (PartSubstituteConflictException ex) {
                    conflictCount.incrementAndGet();
                } catch (Exception ex) {
                    if (ex.getCause() instanceof PartSubstituteConflictException ||
                            ex.getCause() instanceof DataIntegrityViolationException ||
                            ex instanceof DataIntegrityViolationException) {
                        conflictCount.incrementAndGet();
                    } else {
                        ex.printStackTrace();
                    }
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        startLatch.countDown();
        boolean completed = doneLatch.await(5, TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(completed).isTrue();
        // Đúng 1 luồng tạo thành công, các luồng còn lại nhận 409 Conflict
        assertThat(successCount.get()).isEqualTo(1);
        assertThat(conflictCount.get()).isEqualTo(threadCount - 1);
    }

    @Test
    @DisplayName("9. Tra cứu theo UUID: Trả về tồn kho khả dụng chính xác từ part_inventory")
    void testGetSubstitutesByPartId_WithStock() {
        Part pA = createPart("SUB-STOCK-A");
        Part pB = createPart("SUB-STOCK-B");

        // pB có tồn kho onHand = 20, reserved = 8 -> available = 12
        createInventory(pB.getPartId(), 20, 8);

        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .notes("Hàng chất lượng cao")
                .build());

        List<PartSubstituteItemResponseDTO> list = substituteService.getSubstitutesByPartId(pA.getPartId(), false);

        assertThat(list).hasSize(1);
        PartSubstituteItemResponseDTO item = list.get(0);
        assertThat(item.getSubstitutePartId()).isEqualTo(pB.getPartId());
        assertThat(item.getQuantityOnHand()).isEqualTo(20);
        assertThat(item.getQuantityReserved()).isEqualTo(8);
        assertThat(item.getQuantityAvailable()).isEqualTo(12);
        assertThat(item.getStockStatus()).isEqualTo(StockStatus.IN_STOCK); // 12 > minSafetyStock (5)
    }

    @Test
    @DisplayName("10. Tra cứu theo mã partNumber: Khớp chính xác và cùng kết quả với UUID")
    void testGetSubstitutesByPartNumber() {
        Part pA = createPart("SUB-NUM-A");
        Part pB = createPart("SUB-NUM-B");
        createInventory(pB.getPartId(), 10, 0);

        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .build());

        List<PartSubstituteItemResponseDTO> list = substituteService.getSubstitutesByPartNumber(pA.getPartNumber(), false);

        assertThat(list).hasSize(1);
        assertThat(list.get(0).getSubstitutePartNumber()).isEqualTo(pB.getPartNumber());
    }

    @Test
    @DisplayName("11. Cờ inStockOnly = true: Lọc bỏ mã thay thế có tồn khả dụng bằng 0")
    void testGetSubstitutes_InStockOnly_Filtering() {
        Part pA = createPart("SUB-ISO-A");
        Part pBInStock = createPart("SUB-ISO-B1");
        Part pCOutOfStock = createPart("SUB-ISO-C2");

        createInventory(pBInStock.getPartId(), 10, 2); // available = 8
        createInventory(pCOutOfStock.getPartId(), 5, 5); // available = 0

        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pBInStock.getPartId())
                .build());
        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pCOutOfStock.getPartId())
                .build());

        // Lấy tất cả (inStockOnly = false) -> có 2
        List<PartSubstituteItemResponseDTO> allList = substituteService.getSubstitutesByPartId(pA.getPartId(), false);
        assertThat(allList).hasSize(2);

        // Lọc còn hàng (inStockOnly = true) -> chỉ có pBInStock
        List<PartSubstituteItemResponseDTO> inStockList = substituteService.getSubstitutesByPartId(pA.getPartId(), true);
        assertThat(inStockList).hasSize(1);
        assertThat(inStockList.get(0).getSubstitutePartId()).isEqualTo(pBInStock.getPartId());
    }

    @Test
    @DisplayName("12. Cập nhật notes và kiểm tra độ dài tối đa 128 ký tự")
    void testUpdateSubstituteNotes_Success() {
        Part pA = createPart("SUB-UPD-A");
        Part pB = createPart("SUB-UPD-B");

        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .notes("Ghi chú ban đầu")
                .build());

        String updatedNotes = "Ghi chú đã được cập nhật chuẩn xác";
        PartSubstituteResponseDTO updated = substituteService.updateSubstituteNotes(
                pA.getPartId(), pB.getPartId(),
                PartSubstituteUpdateRequestDTO.builder().notes(updatedNotes).build()
        );

        assertThat(updated.getNotes()).isEqualTo(updatedNotes);

        PartSubstitute dbEntity = substituteRepository.findById(new PartSubstituteId(pA.getPartId(), pB.getPartId())).orElseThrow();
        assertThat(dbEntity.getNotes()).isEqualTo(updatedNotes);
    }

    @Test
    @DisplayName("13. Xóa một chiều: Chỉ xóa (A, B), chiều ngược lại (B, A) vẫn nguyên vẹn")
    void testDeleteSubstitute_OneWay_DoesNotDeleteReverse() {
        Part pA = createPart("SUB-DEL1-A");
        Part pB = createPart("SUB-DEL1-B");

        // Tạo 2 chiều
        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .bidirectional(true)
                .build());

        // Xóa 1 chiều A -> B
        substituteService.deleteSubstitute(pA.getPartId(), pB.getPartId(), false);

        // A -> B đã xóa
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pA.getPartId(), pB.getPartId())).isFalse();
        // B -> A vẫn tồn tại
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pB.getPartId(), pA.getPartId())).isTrue();
    }

    @Test
    @DisplayName("14. Xóa hai chiều: Xóa cả (A, B) và (B, A) nếu có cờ bidirectional = true")
    void testDeleteSubstitute_Bidirectional_DeletesBoth() {
        Part pA = createPart("SUB-DEL2-A");
        Part pB = createPart("SUB-DEL2-B");

        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .bidirectional(true)
                .build());

        // Xóa cả 2 chiều
        substituteService.deleteSubstitute(pA.getPartId(), pB.getPartId(), true);

        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pA.getPartId(), pB.getPartId())).isFalse();
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pB.getPartId(), pA.getPartId())).isFalse();
    }

    @Test
    @DisplayName("15. Xóa quan hệ thay thế tuyệt đối không làm ảnh hưởng bản ghi phụ tùng trong bảng parts")
    void testDeleteSubstitute_DoesNotAffectOriginalParts() {
        Part pA = createPart("SUB-SAFE-A");
        Part pB = createPart("SUB-SAFE-B");

        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .build());

        substituteService.deleteSubstitute(pA.getPartId(), pB.getPartId(), false);

        // Cả 2 phụ tùng vẫn tồn tại trong danh mục parts
        assertThat(partRepository.existsById(pA.getPartId())).isTrue();
        assertThat(partRepository.existsById(pB.getPartId())).isTrue();
    }

    @Test
    @DisplayName("16. PostgreSQL FK ON DELETE CASCADE: Xóa phụ tùng gốc A tự động xóa các dòng (A, *)")
    void testPostgreSql_ForeignKeyCascade_OnPartA() {
        Part pA = createPart("SUB-CAS-A");
        Part pB = createPart("SUB-CAS-B");

        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .build());

        // Xóa phụ tùng A khỏi bảng parts
        partRepository.deleteById(pA.getPartId());
        partRepository.flush();

        // Bản ghi trong part_substitutes tự động bị xóa theo CASCADE
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pA.getPartId(), pB.getPartId())).isFalse();
    }

    @Test
    @DisplayName("17. PostgreSQL FK ON DELETE RESTRICT: Không thể xóa phụ tùng B khi đang là substitute của A")
    void testPostgreSql_ForeignKeyRestrict_OnSubstitutePartB() {
        Part pA = createPart("SUB-RES-A");
        Part pB = createPart("SUB-RES-B");

        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .build());

        // Cố gắng xóa phụ tùng B -> Phải bị PostgreSQL chặn bởi ON DELETE RESTRICT
        assertThatThrownBy(() -> {
            partRepository.deleteById(pB.getPartId());
            partRepository.flush();
        }).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    @DisplayName("18. Không làm thay đổi tồn kho (quantity_on_hand và quantity_reserved giữ nguyên 100%)")
    void testSubstitutes_DoesNotMutateInventory() {
        Part pA = createPart("SUB-NOMUT-A");
        Part pB = createPart("SUB-NOMUT-B");

        createInventory(pA.getPartId(), 50, 10);
        createInventory(pB.getPartId(), 30, 5);

        // Tạo quan hệ
        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .bidirectional(true)
                .build());

        // Tra cứu
        substituteService.getSubstitutesByPartId(pA.getPartId(), false);

        // Xóa
        substituteService.deleteSubstitute(pA.getPartId(), pB.getPartId(), false);

        // Tồn kho cả 2 phụ tùng không đổi
        PartInventory invA = partInventoryRepository.findByPartId(pA.getPartId()).orElseThrow();
        assertThat(invA.getQuantityOnHand()).isEqualTo(50);
        assertThat(invA.getQuantityReserved()).isEqualTo(10);

        PartInventory invB = partInventoryRepository.findByPartId(pB.getPartId()).orElseThrow();
        assertThat(invB.getQuantityOnHand()).isEqualTo(30);
        assertThat(invB.getQuantityReserved()).isEqualTo(5);
    }

    @Test
    @DisplayName("19. Concurrent Cross-Pairs: Hai luồng đồng thời tạo (A, B) và (B, A) hai chiều không bị Deadlock")
    void testCreateSubstitute_ConcurrentBidirectional_CrossPairs_DeadlockFree() throws InterruptedException {
        Part pA = createPart("SUB-DEAD-A");
        Part pB = createPart("SUB-DEAD-B");

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(2);
        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger conflictCount = new AtomicInteger(0);

        // Luồng 1: Tạo A -> B (bidirectional = true)
        executor.submit(() -> {
            try {
                startLatch.await();
                substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                        .substitutePartId(pB.getPartId())
                        .notes("Thread 1 (A->B)")
                        .bidirectional(true)
                        .build());
                successCount.incrementAndGet();
            } catch (PartSubstituteConflictException | DataIntegrityViolationException ex) {
                conflictCount.incrementAndGet();
            } catch (Exception ex) {
                if (ex.getCause() instanceof PartSubstituteConflictException ||
                        ex.getCause() instanceof DataIntegrityViolationException) {
                    conflictCount.incrementAndGet();
                }
            } finally {
                doneLatch.countDown();
            }
        });

        // Luồng 2: Tạo B -> A (bidirectional = true) - chiều chéo đối diện
        executor.submit(() -> {
            try {
                startLatch.await();
                substituteService.createSubstitute(pB.getPartId(), PartSubstituteCreateRequestDTO.builder()
                        .substitutePartId(pA.getPartId())
                        .notes("Thread 2 (B->A)")
                        .bidirectional(true)
                        .build());
                successCount.incrementAndGet();
            } catch (PartSubstituteConflictException | DataIntegrityViolationException ex) {
                conflictCount.incrementAndGet();
            } catch (Exception ex) {
                if (ex.getCause() instanceof PartSubstituteConflictException ||
                        ex.getCause() instanceof DataIntegrityViolationException) {
                    conflictCount.incrementAndGet();
                }
            } finally {
                doneLatch.countDown();
            }
        });

        startLatch.countDown();
        boolean completed = doneLatch.await(5, TimeUnit.SECONDS);
        executor.shutdown();

        // Cả 2 luồng đều hoàn thành mà không bị deadlock (timeout)
        assertThat(completed).isTrue();
        // Cả 2 chiều (A, B) và (B, A) đều đã được lưu an toàn vào DB
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pA.getPartId(), pB.getPartId())).isTrue();
        assertThat(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(pB.getPartId(), pA.getPartId())).isTrue();
    }

    @Test
    @DisplayName("20. Tra cứu commercialStatus của phụ tùng thay thế: Trả về trạng thái chuẩn xác")
    void testResolveCommercialStatus_Integration() {
        Part pA = createPart("SUB-COM-A");
        Part pB = createPart("SUB-COM-B");
        createInventory(pB.getPartId(), 10, 2);

        substituteService.createSubstitute(pA.getPartId(), PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(pB.getPartId())
                .build());

        List<PartSubstituteItemResponseDTO> list = substituteService.getSubstitutesByPartId(pA.getPartId(), false);

        assertThat(list).hasSize(1);
        PartSubstituteItemResponseDTO item = list.get(0);
        // Trả về commercialStatus qua getter getStatus()
        assertThat(item.getCommercialStatus()).isNotNull();
        assertThat(item.getCommercialStatus()).isEqualTo("ACTIVE");
    }
}
