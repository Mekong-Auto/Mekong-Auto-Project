package com.mekong.workshop.controller;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.service.JobCardService;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class JobCardControllerTest {

    private final JobCardService jobCardService = mock(JobCardService.class);
    private final JobCardController controller = new JobCardController(jobCardService);

    @Test
    void customerListIsScopedToTheAuthenticatedCustomer() {
        UUID customerId = UUID.randomUUID();
        List<JobCard> expected = List.of(new JobCard());
        when(jobCardService.getByCustomerId(customerId)).thenReturn(expected);

        List<JobCard> actual = controller.getAll(null, customerAuthentication(customerId));

        assertSame(expected, actual);
        verify(jobCardService).getByCustomerId(customerId);
    }

    @Test
    void customerVinSearchIsScopedToTheAuthenticatedCustomer() {
        UUID customerId = UUID.randomUUID();
        List<JobCard> expected = List.of(new JobCard());
        when(jobCardService.getByCustomerIdAndVin(customerId, "RL4BZ3CDX00000001")).thenReturn(expected);

        List<JobCard> actual = controller.getAll(
                "RL4BZ3CDX00000001", customerAuthentication(customerId));

        assertSame(expected, actual);
        verify(jobCardService).getByCustomerIdAndVin(customerId, "RL4BZ3CDX00000001");
    }

    private UsernamePasswordAuthenticationToken customerAuthentication(UUID customerId) {
        return new UsernamePasswordAuthenticationToken(
                "customer",
                "password",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));
    }
}
