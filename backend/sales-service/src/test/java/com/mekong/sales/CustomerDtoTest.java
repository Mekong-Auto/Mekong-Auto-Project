package com.mekong.sales;

import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.mekong.sales.dto.request.*;
import com.mekong.sales.entity.Customer;
import com.mekong.sales.mapper.CustomerMapper;
import jakarta.validation.Validation;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class CustomerDtoTest {
    private final com.fasterxml.jackson.databind.ObjectMapper mapper = JsonMapper.builder().findAndAddModules()
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS).build();

    @Test
    void patchPresenceIsDifferentFromNullAndDtoRejectsReadOnlyProperties() throws Exception {
        var request = mapper.readValue("{\"email\":null,\"identityNumber\":\"  \"}", PatchCustomerRequest.class);
        assertThat(request.hasField("email")).isTrue();
        assertThat(request.getEmail()).isNull();
        assertThat(request.getIdentityNumber()).isNull();
        assertThat(request.hasField("address")).isFalse();
        for (String field : new String[]{"id", "customerId", "userId", "createdAt", "unknown"}) {
            assertThatThrownBy(() -> mapper.readValue("{\"" + field + "\":null}", PatchCustomerRequest.class))
                    .isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
        }
    }

    @Test
    void boundariesAreValidatedAfterNormalization() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            var request = new CreateCustomerRequest(); request.setFullName(" TEST-P2 " + "x".repeat(152));
            request.setPhone(" +123456789012345 "); request.setIdentityNumber("x".repeat(32)); request.setAddress("x".repeat(500));
            assertThat(validator.validate(request)).isEmpty();
            request.setFullName("x".repeat(161)); request.setPhone("12345678");
            request.setEmail("bad"); request.setIdentityNumber("x".repeat(33)); request.setAddress("x".repeat(501));
            assertThat(validator.validate(request)).extracting(v -> v.getPropertyPath().toString())
                    .contains("fullName", "phone", "email", "identityNumber", "address");
        }
    }

    @Test
    void timestampIsIsoUtcAndPreservesInstantWithoutCustomFormatter() throws Exception {
        var customer = new Customer();
        for (String value : new String[]{"2026-11-21T07:00:00+07:00", "2026-11-21T07:00:00.123+07:00"}) {
            var original = OffsetDateTime.parse(value);
            org.springframework.test.util.ReflectionTestUtils.setField(customer, "createdAt", original);
            var json = mapper.readTree(mapper.writeValueAsString(new CustomerMapper().response(customer)));
            var parsed = OffsetDateTime.parse(json.get("createdAt").asText());
            assertThat(parsed.getOffset()).isEqualTo(ZoneOffset.UTC);
            assertThat(parsed.toInstant()).isEqualTo(original.toInstant());
        }
    }

    @Test
    void pageOneMapsToInternalPageZeroAndStableSort() {
        var request = new CustomerListRequest();
        assertThat(request.pageable().getPageNumber()).isZero();
        assertThat(request.pageable().getPageSize()).isEqualTo(20);
        assertThat(request.pageable().getSort().getOrderFor("createdAt").isDescending()).isTrue();
        assertThat(request.pageable().getSort().getOrderFor("customerId")).isNotNull();
    }
}
