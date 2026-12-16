package com.mekong.identity.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CustomerPhoneNormalizerTest {
    @Test
    void acceptsNationalAndInternationalForms() {
        assertThat(CustomerPhoneNormalizer.normalize("0912 345 678")).isEqualTo("0912345678");
        assertThat(CustomerPhoneNormalizer.normalize("+84 912 345 678")).isEqualTo("0912345678");
    }

    @Test
    void requiresTenDigitsStartingWithZero() {
        assertThatThrownBy(() -> CustomerPhoneNormalizer.normalize("091234567"))
                .isInstanceOf(com.mekong.identity.exception.IdentityBusinessException.class);
        assertThatThrownBy(() -> CustomerPhoneNormalizer.normalize("84123456789"))
                .isInstanceOf(com.mekong.identity.exception.IdentityBusinessException.class);
    }
}
