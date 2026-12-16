package com.mekong.workshop.service;

import com.mekong.workshop.dto.CounterCustomerRequest;
import com.mekong.workshop.dto.CustomerCounterResponse;
import com.mekong.workshop.dto.CustomerSearchResponse;
import com.mekong.workshop.exception.BusinessException;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WorkshopCustomerDirectoryServiceTest {
    private final IdentityCustomerClient identityClient = mock(IdentityCustomerClient.class);
    private final WorkshopCustomerDirectoryService service =
            new WorkshopCustomerDirectoryService(identityClient);

    @Test
    void searchRequiresPhoneOrNameAndCapsPageSize() {
        BusinessException missing = assertThrows(BusinessException.class,
                () -> service.search(null, " ", 1, 20, "Bearer token"));
        assertEquals("CUSTOMER_SEARCH_REQUIRED", missing.getCode());

        BusinessException tooMany = assertThrows(BusinessException.class,
                () -> service.search("0912", null, 1, 21, "Bearer token"));
        assertEquals("INVALID_PAGE_SIZE", tooMany.getCode());
    }

    @Test
    void forwardsAuthorizedCustomerDirectoryRequestsToIdentity() {
        UUID id = UUID.randomUUID();
        var created = new CustomerCounterResponse(id, "Customer", "0912345678", null, false, true);
        var found = new CustomerSearchResponse(List.of(), new CustomerSearchResponse.Meta(0, 1, 20));
        when(identityClient.createAtCounter(
                new CounterCustomerRequest("Customer", "0912345678", null), "Bearer token"))
                .thenReturn(created);
        when(identityClient.search("0912", null, 1, 20, "Bearer token")).thenReturn(found);

        assertEquals(created, service.createAtCounter(
                new CounterCustomerRequest("Customer", "0912345678", null), "Bearer token"));
        assertEquals(found, service.search("0912", null, 1, 20, "Bearer token"));
        verify(identityClient).search("0912", null, 1, 20, "Bearer token");
    }
}
