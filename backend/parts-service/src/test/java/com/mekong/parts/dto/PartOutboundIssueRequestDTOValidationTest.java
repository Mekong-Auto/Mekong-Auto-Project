package com.mekong.parts.dto;

import com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO;
import com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("Unit Test: PartOutboundIssueRequestDTO Validation")
class PartOutboundIssueRequestDTOValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    @DisplayName("Request hợp lệ: không có vi phạm validation nào")
    void testValidRequest() {
        PartOutboundIssueRequestDTO request = PartOutboundIssueRequestDTO.builder()
                .requestId(UUID.randomUUID())
                .quotationId(UUID.randomUUID())
                .quotationVersion(1)
                .items(List.of(
                        PartOutboundIssueItemRequestDTO.builder()
                                .partNumber("OIL-FIL-001")
                                .quantity(2)
                                .build()
                ))
                .notes("Xuất phụ tùng thay dầu")
                .performedBy(UUID.randomUUID())
                .build();

        Set<ConstraintViolation<PartOutboundIssueRequestDTO>> violations = validator.validate(request);
        assertThat(violations).isEmpty();
    }

    @Test
    @DisplayName("Vi phạm khi requestId null")
    void testRequestIdNull() {
        PartOutboundIssueRequestDTO request = PartOutboundIssueRequestDTO.builder()
                .requestId(null)
                .quotationId(UUID.randomUUID())
                .quotationVersion(1)
                .items(List.of(
                        PartOutboundIssueItemRequestDTO.builder()
                                .partNumber("OIL-FIL-001")
                                .quantity(2)
                                .build()
                ))
                .build();

        Set<ConstraintViolation<PartOutboundIssueRequestDTO>> violations = validator.validate(request);
        assertThat(violations).anyMatch(v -> v.getMessage().contains("requestId không được để trống"));
    }

    @Test
    @DisplayName("Vi phạm khi quotationId null")
    void testQuotationIdNull() {
        PartOutboundIssueRequestDTO request = PartOutboundIssueRequestDTO.builder()
                .requestId(UUID.randomUUID())
                .quotationId(null)
                .quotationVersion(1)
                .items(List.of(
                        PartOutboundIssueItemRequestDTO.builder()
                                .partNumber("OIL-FIL-001")
                                .quantity(2)
                                .build()
                ))
                .build();

        Set<ConstraintViolation<PartOutboundIssueRequestDTO>> violations = validator.validate(request);
        assertThat(violations).anyMatch(v -> v.getMessage().contains("quotationId không được để trống"));
    }

    @Test
    @DisplayName("Vi phạm khi quotationVersion null hoặc < 1")
    void testQuotationVersionInvalid() {
        PartOutboundIssueRequestDTO request = PartOutboundIssueRequestDTO.builder()
                .requestId(UUID.randomUUID())
                .quotationId(UUID.randomUUID())
                .quotationVersion(0)
                .items(List.of(
                        PartOutboundIssueItemRequestDTO.builder()
                                .partNumber("OIL-FIL-001")
                                .quantity(2)
                                .build()
                ))
                .build();

        Set<ConstraintViolation<PartOutboundIssueRequestDTO>> violations = validator.validate(request);
        assertThat(violations).anyMatch(v -> v.getMessage().contains("quotationVersion"));
    }

    @Test
    @DisplayName("Vi phạm khi items rỗng hoặc null")
    void testItemsEmpty() {
        PartOutboundIssueRequestDTO request = PartOutboundIssueRequestDTO.builder()
                .requestId(UUID.randomUUID())
                .quotationId(UUID.randomUUID())
                .quotationVersion(1)
                .items(Collections.emptyList())
                .build();

        Set<ConstraintViolation<PartOutboundIssueRequestDTO>> violations = validator.validate(request);
        assertThat(violations).anyMatch(v -> v.getMessage().contains("Danh sách phụ tùng"));
    }

    @Test
    @DisplayName("Vi phạm khi item con có partNumber rỗng hoặc quantity <= 0")
    void testItemInvalid() {
        PartOutboundIssueRequestDTO request = PartOutboundIssueRequestDTO.builder()
                .requestId(UUID.randomUUID())
                .quotationId(UUID.randomUUID())
                .quotationVersion(1)
                .items(List.of(
                        PartOutboundIssueItemRequestDTO.builder()
                                .partNumber("")
                                .quantity(0)
                                .build()
                ))
                .build();

        Set<ConstraintViolation<PartOutboundIssueRequestDTO>> violations = validator.validate(request);
        assertThat(violations).hasSizeGreaterThanOrEqualTo(2);
    }
}
