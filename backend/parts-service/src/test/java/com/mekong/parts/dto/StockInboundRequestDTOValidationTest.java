package com.mekong.parts.dto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Unit Test: Stock Inbound DTO Validation & Mapping")
class StockInboundRequestDTOValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    @DisplayName("Hợp lệ khi đầy đủ dữ liệu đúng quy cách")
    void testValidRequestDTO() {
        StockInboundRequestDTO dto = StockInboundRequestDTO.builder()
                .quantity(15)
                .unitCost(new BigDecimal("1200000.00"))
                .warehouseLocation("KHO-B-12-K3")
                .build();

        Set<ConstraintViolation<StockInboundRequestDTO>> violations = validator.validate(dto);
        assertTrue(violations.isEmpty(), "DTO hợp lệ không được có vi phạm");
    }

    @Test
    @DisplayName("Hợp lệ khi warehouseLocation là null (trường tùy chọn)")
    void testValidRequestDTO_NullLocation() {
        StockInboundRequestDTO dto = new StockInboundRequestDTO(5, new BigDecimal("500000.00"), null);

        Set<ConstraintViolation<StockInboundRequestDTO>> violations = validator.validate(dto);
        assertTrue(violations.isEmpty());
        assertEquals(5, dto.getQuantity());
        assertEquals(new BigDecimal("500000.00"), dto.getUnitCost());
        assertNull(dto.getWarehouseLocation());
    }

    @Test
    @DisplayName("Hợp lệ khi unitCost bằng 0 (linh kiện khuyến mãi / phụ tùng bảo hành hãng)")
    void testValidRequestDTO_ZeroUnitCost() {
        StockInboundRequestDTO dto = StockInboundRequestDTO.builder()
                .quantity(1)
                .unitCost(BigDecimal.ZERO)
                .warehouseLocation("KHO-TIEP-NHAN")
                .build();

        Set<ConstraintViolation<StockInboundRequestDTO>> violations = validator.validate(dto);
        assertTrue(violations.isEmpty());
    }

    @Test
    @DisplayName("Vi phạm khi quantity là null")
    void testViolation_NullQuantity() {
        StockInboundRequestDTO dto = StockInboundRequestDTO.builder()
                .quantity(null)
                .unitCost(new BigDecimal("100000.00"))
                .build();

        Set<ConstraintViolation<StockInboundRequestDTO>> violations = validator.validate(dto);
        assertFalse(violations.isEmpty());
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("Số lượng nhập kho không được để trống")));
    }

    @Test
    @DisplayName("Vi phạm khi quantity <= 0 (bằng 0 hoặc số âm)")
    void testViolation_NonPositiveQuantity() {
        StockInboundRequestDTO dtoZero = StockInboundRequestDTO.builder()
                .quantity(0)
                .unitCost(new BigDecimal("100000.00"))
                .build();

        StockInboundRequestDTO dtoNegative = StockInboundRequestDTO.builder()
                .quantity(-10)
                .unitCost(new BigDecimal("100000.00"))
                .build();

        Set<ConstraintViolation<StockInboundRequestDTO>> vZero = validator.validate(dtoZero);
        Set<ConstraintViolation<StockInboundRequestDTO>> vNegative = validator.validate(dtoNegative);

        assertFalse(vZero.isEmpty());
        assertFalse(vNegative.isEmpty());
        assertTrue(vZero.stream().anyMatch(v -> v.getMessage().contains("Số lượng nhập kho phải lớn hơn 0")));
        assertTrue(vNegative.stream().anyMatch(v -> v.getMessage().contains("Số lượng nhập kho phải lớn hơn 0")));
    }

    @Test
    @DisplayName("Vi phạm khi unitCost là null")
    void testViolation_NullUnitCost() {
        StockInboundRequestDTO dto = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(null)
                .build();

        Set<ConstraintViolation<StockInboundRequestDTO>> violations = validator.validate(dto);
        assertFalse(violations.isEmpty());
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("Đơn giá vốn đợt nhập không được để trống")));
    }

    @Test
    @DisplayName("Vi phạm khi unitCost là số âm")
    void testViolation_NegativeUnitCost() {
        StockInboundRequestDTO dto = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("-0.01"))
                .build();

        Set<ConstraintViolation<StockInboundRequestDTO>> violations = validator.validate(dto);
        assertFalse(violations.isEmpty());
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("Đơn giá vốn đợt nhập không được âm")));
    }

    @Test
    @DisplayName("Vi phạm khi warehouseLocation vượt quá 64 ký tự")
    void testViolation_TooLongLocation() {
        String longLocation = "KHO-DAY-DU-A1-TANG-4-NGAN-9-KHU-VUC-LINH-KIEN-DAT-TIEN-HANG-BAC-1234567890";
        assertTrue(longLocation.length() > 64);

        StockInboundRequestDTO dto = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("50000.00"))
                .warehouseLocation(longLocation)
                .build();

        Set<ConstraintViolation<StockInboundRequestDTO>> violations = validator.validate(dto);
        assertFalse(violations.isEmpty());
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("Vị trí lưu kho không được vượt quá 64 ký tự")));
    }

    @Test
    @DisplayName("Vi phạm khi referenceNumber vượt quá 64 ký tự")
    void testViolation_TooLongReferenceNumber() {
        String longRef = "PO-LONG-REF-NUMBER-EXCEEDING-64-CHARACTERS-FOR-TESTING-VALIDATION-CONSTRAINT-1234567890";
        assertTrue(longRef.length() > 64);

        StockInboundRequestDTO dto = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("50000.00"))
                .referenceNumber(longRef)
                .build();

        Set<ConstraintViolation<StockInboundRequestDTO>> violations = validator.validate(dto);
        assertFalse(violations.isEmpty());
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("Mã chứng từ tham chiếu không được vượt quá 64 ký tự")));
    }

    @Test
    @DisplayName("Vi phạm khi notes vượt quá 255 ký tự")
    void testViolation_TooLongNotes() {
        String longNotes = "A".repeat(256);
        assertEquals(256, longNotes.length());

        StockInboundRequestDTO dto = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("50000.00"))
                .notes(longNotes)
                .build();

        Set<ConstraintViolation<StockInboundRequestDTO>> violations = validator.validate(dto);
        assertFalse(violations.isEmpty());
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("Ghi chú không được vượt quá 255 ký tự")));
    }

    @Test
    @DisplayName("Kiểm tra khởi tạo và Getter/Setter của StockInboundResponseDTO")
    void testResponseDTOMapping() {
        UUID partId = UUID.randomUUID();
        StockInboundResponseDTO response = StockInboundResponseDTO.builder()
                .partId(partId)
                .partNumber("PT-TEST-INBOUND")
                .previousQuantity(20)
                .addedQuantity(10)
                .newQuantityOnHand(30)
                .quantityAvailable(28)
                .previousUnitCost(new BigDecimal("100000.00"))
                .newUnitCost(new BigDecimal("110000.00"))
                .warehouseLocation("KHO-TEST-01")
                .build();

        assertEquals(partId, response.getPartId());
        assertEquals("PT-TEST-INBOUND", response.getPartNumber());
        assertEquals(20, response.getPreviousQuantity());
        assertEquals(10, response.getAddedQuantity());
        assertEquals(30, response.getNewQuantityOnHand());
        assertEquals(28, response.getQuantityAvailable());
        assertEquals(new BigDecimal("100000.00"), response.getPreviousUnitCost());
        assertEquals(new BigDecimal("110000.00"), response.getNewUnitCost());
        assertEquals("KHO-TEST-01", response.getWarehouseLocation());
    }
}
