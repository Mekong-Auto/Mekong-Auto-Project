package com.mekong.workshop.service;

import com.mekong.workshop.dto.CounterCustomerRequest;
import com.mekong.workshop.dto.CustomerCounterResponse;
import com.mekong.workshop.dto.CustomerSearchResponse;

import java.util.UUID;

public interface IdentityCustomerClient {
    CustomerCounterResponse createAtCounter(CounterCustomerRequest request, String authorization);

    CustomerSearchResponse search(String phone, String name, int page, int size, String authorization);

    boolean hasPortalAccount(UUID customerId, String authorization);
}
