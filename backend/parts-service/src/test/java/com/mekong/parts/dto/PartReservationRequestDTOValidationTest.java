package com.mekong.parts.dto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("Unit Test: PartReservationRequestDTO Validation")
class PartReservationRequestDTOValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    @DisplayName("Request hợp lệ: không có vi phạm validation nào")
    void testValidRequest() {
        PartReservationRequestDTO request = PartReservationRequestDTO.builder()
                .quotationId(UUID.randomUUID())
                .quotationVersion(1)
                .items(List.of(
                        PartReservationItemRequestDTO.builder()
                                .partNumber("OIL-5W30")
                                .quantity(4)
                                .build(),
                        PartReservationItemRequestDTO.builder()
                                .partNumber("FILTER-01")
                                .quantity(1)
                                .build()
                ))
                .notes("Ghi chú thử nghiệm")
                .build();

        Set<ConstraintViolation<PartReservationRequestDTO>> violations = validator.validate(request);
        assertThat(violations).isEmpty();
    }

    @Test
    @DisplayName("Vi phạm khi quotationId null")
    void testQuotationIdNull() {
        PartReservationRequestDTO request = PartReservationRequestDTO.builder()
                .quotationId(null)
                .quotationVersion(1)
                .items(List.of(new PartReservationItemRequestDTO("OIL-5W30", 2)))
                .build();

        Set<ConstraintViolation<PartReservationRequestDTO>> violations = validator.validate(request);
        assertThat(violations).hasSize(1);
        assertThat(violations.iterator().next().getMessage()).contains("quotationId không được để trống");
    }

    @Test
    @DisplayName("Vi phạm khi quotationVersion null hoặc < 1")
    void testQuotationVersionInvalid() {
        PartReservationRequestDTO requestZero = PartReservationRequestDTO.builder()
                .quotationId(UUID.randomUUID())
                .quotationVersion(0)
                .items(List.of(new PartReservationItemRequestDTO("OIL-5W30", 2)))
                .build();

        Set<ConstraintViolation<PartReservationRequestDTO>> violationsZero = validator.validate(requestZero);
        assertThat(violationsZero).hasSize(1);
        assertThat(violationsZero.iterator().next().getMessage()).contains("quotationVersion phải là số nguyên dương");

        PartReservationRequestDTO requestNull = PartReservationRequestDTO.builder()
                .quotationId(UUID.randomUUID())
                .quotationVersion(null)
                .items(List.of(new PartReservationItemRequestDTO("OIL-5W30", 2)))
                .build();

        Set<ConstraintViolation<PartReservationRequestDTO>> violationsNull = validator.validate(requestNull);
        assertThat(violationsNull).hasSize(1);
        assertThat(violationsNull.iterator().next().getMessage()).contains("quotationVersion không được để trống");
    }

    @Test
    @DisplayName("Vi phạm khi danh sách items rỗng hoặc null")
    void testItemsEmptyOrNull() {
        PartReservationRequestDTO requestEmpty = PartReservationRequestDTO.builder()
                .quotationId(UUID.randomUUID())
                .quotationVersion(1)
                .items(Collections.emptyList())
                .build();

        Set<ConstraintViolation<PartReservationRequestDTO>> violationsEmpty = validator.validate(requestEmpty);
        assertThat(violationsEmpty).hasSize(1);
        assertThat(violationsEmpty.iterator().next().getMessage()).contains("items");

        PartReservationRequestDTO requestNull = PartReservationRequestDTO.builder()
                .quotationId(UUID.randomUUID())
                .quotationVersion(1)
                .items(null)
                .build();

        Set<ConstraintViolation<PartReservationRequestDTO>> violationsNull = validator.validate(requestNull);
        assertThat(violationsNull).hasSize(1);
    }

    @Test
    @DisplayName("Vi phạm cascade khi item bên trong có partNumber rỗng hoặc quantity <= 0")
    void testNestedItemViolations() {
        PartReservationRequestDTO request = PartReservationRequestDTO.builder()
                .quotationId(UUID.randomUUID())
                .quotationVersion(1)
                .items(List.of(
                        new PartReservationItemRequestDTO("", 4),
                        new PartReservationItemRequestDTO("FILTER-01", 0)
                ))
                .build();

        Set<ConstraintViolation<PartReservationRequestDTO>> violations = validator.validate(request);
        assertThat(violations).hasSize(2);
    }
}
