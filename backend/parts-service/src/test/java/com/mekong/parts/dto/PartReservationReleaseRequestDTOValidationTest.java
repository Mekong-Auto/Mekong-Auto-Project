package com.mekong.parts.dto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("Unit Test: PartReservationReleaseRequestDTO Validation")
class PartReservationReleaseRequestDTOValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    @DisplayName("Request hợp lệ: không có vi phạm validation nào")
    void testValidRequest() {
        PartReservationReleaseRequestDTO request = PartReservationReleaseRequestDTO.builder()
                .quotationId(UUID.randomUUID())
                .quotationVersion(1)
                .reason("CUSTOMER_REJECTED")
                .notes("Khách từ chối sửa")
                .build();

        Set<ConstraintViolation<PartReservationReleaseRequestDTO>> violations = validator.validate(request);
        assertThat(violations).isEmpty();
    }

    @Test
    @DisplayName("Vi phạm khi quotationId null")
    void testQuotationIdNull() {
        PartReservationReleaseRequestDTO request = PartReservationReleaseRequestDTO.builder()
                .quotationId(null)
                .quotationVersion(1)
                .build();

        Set<ConstraintViolation<PartReservationReleaseRequestDTO>> violations = validator.validate(request);
        assertThat(violations).hasSize(1);
        assertThat(violations.iterator().next().getMessage()).contains("quotationId không được để trống");
    }

    @Test
    @DisplayName("Vi phạm khi quotationVersion < 1")
    void testQuotationVersionLessThanOne() {
        PartReservationReleaseRequestDTO request = PartReservationReleaseRequestDTO.builder()
                .quotationId(UUID.randomUUID())
                .quotationVersion(0)
                .build();

        Set<ConstraintViolation<PartReservationReleaseRequestDTO>> violations = validator.validate(request);
        assertThat(violations).hasSize(1);
        assertThat(violations.iterator().next().getMessage()).contains("quotationVersion");
    }
}
