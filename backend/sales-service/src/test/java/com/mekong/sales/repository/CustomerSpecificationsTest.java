package com.mekong.sales.repository;

import com.mekong.sales.entity.Customer;
import jakarta.persistence.criteria.*;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class CustomerSpecificationsTest {
    @Test
    void wildcardEscapingAndCaseInsensitiveFourFieldSearch() {
        assertThat(CustomerSpecifications.escape("A%_\\B")).isEqualTo("A\\%\\_\\\\B");
        Root<Customer> root = mock(Root.class);
        CriteriaBuilder builder = mock(CriteriaBuilder.class);
        Expression<String> lowered = mock(Expression.class);
        when(builder.lower(any())).thenReturn(lowered);
        CustomerSpecifications.search(" TEST-P2%_\\ ").toPredicate(root, mock(CriteriaQuery.class), builder);
        verify(root).get("fullName"); verify(root).get("phone"); verify(root).get("email"); verify(root).get("identityNumber");
        verify(builder, times(4)).like(lowered, "%test-p2\\%\\_\\\\%", '\\');
        CustomerSpecifications.search("  ").toPredicate(root, null, builder);
        verify(builder).conjunction();
    }
}
