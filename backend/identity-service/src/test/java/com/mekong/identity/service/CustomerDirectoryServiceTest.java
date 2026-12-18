package com.mekong.identity.service;

import com.mekong.identity.dto.CounterCustomerRequest;
import com.mekong.identity.dto.CustomerDirectoryPage;
import com.mekong.identity.entity.CustomerProfile;
import com.mekong.identity.repository.CustomerProfileRepository;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CustomerDirectoryServiceTest {
    private final CustomerProfileRepository profiles = mock(CustomerProfileRepository.class);
    private final CustomerDirectoryService service = new CustomerDirectoryService(profiles);

    @Test
    void createsNormalizedCounterCustomerWithoutPortalAccount() {
        when(profiles.findByPhone("0912345678")).thenReturn(Optional.empty());
        when(profiles.saveAndFlush(any(CustomerProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.createAtCounter(
                new CounterCustomerRequest("  Nguyen  Van A ", "+84 912 345 678", null));

        assertThat(result.customerId()).isNotNull();
        assertThat(result.fullName()).isEqualTo("Nguyen Van A");
        assertThat(result.phone()).isEqualTo("0912345678");
        assertThat(result.hasPortalAccount()).isFalse();
        assertThat(result.created()).isTrue();
    }

    @Test
    void returnsExistingCustomerIdempotentlyAndReportsPortalAccount() {
        UUID customerId = UUID.randomUUID();
        CustomerProfile profile = new CustomerProfile();
        profile.setCustomerId(customerId);
        profile.setUserId(customerId);
        profile.setFullName("Existing Customer");
        profile.setPhone("0912345678");
        when(profiles.findByPhone("0912345678")).thenReturn(Optional.of(profile));

        var result = service.createAtCounter(
                new CounterCustomerRequest("Different Name", "0912345678", null));

        assertThat(result.customerId()).isEqualTo(customerId);
        assertThat(result.hasPortalAccount()).isTrue();
        assertThat(result.created()).isFalse();
    }

    @Test
    void rejectsMalformedPhoneWithStableErrorCode() {
        assertThatThrownBy(() -> service.createAtCounter(
                new CounterCustomerRequest("Customer", "123456", null)))
                .isInstanceOfSatisfying(com.mekong.identity.exception.IdentityBusinessException.class,
                        exception -> assertThat(exception.getCode()).isEqualTo("INVALID_PHONE"));
    }

    @Test
    void reportsWhetherCustomerHasPortalAccount() {
        UUID customerId = UUID.randomUUID();
        when(profiles.existsByCustomerIdAndUserIdIsNotNull(customerId)).thenReturn(true);

        assertThat(service.hasPortalAccount(customerId)).isTrue();
        verify(profiles).existsByCustomerIdAndUserIdIsNotNull(customerId);
    }

    @Test
    void searchesByNameUsingNonNullStringForOmittedPhoneFilter() {
        when(profiles.search(eq(""), eq("Nguyen"), any(Pageable.class)))
                .thenReturn(Page.empty());

        CustomerDirectoryPage result = service.search(null, " Nguyen ", 1, 20);

        assertThat(result.data()).isEmpty();
        verify(profiles).search(eq(""), eq("Nguyen"), any(Pageable.class));
    }
}
