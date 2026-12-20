package com.mekong.workshop.service;

import com.mekong.workshop.dto.CounterCustomerRequest;
import com.mekong.workshop.dto.CustomerCounterResponse;
import com.mekong.workshop.dto.CustomerSearchResponse;
import com.mekong.workshop.exception.BusinessException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class WorkshopCustomerDirectoryService {
    private final IdentityCustomerClient identityCustomerClient;

    public WorkshopCustomerDirectoryService(IdentityCustomerClient identityCustomerClient) {
        this.identityCustomerClient = identityCustomerClient;
    }

    public CustomerCounterResponse createAtCounter(CounterCustomerRequest request, String authorization) {
        return identityCustomerClient.createAtCounter(request, authorization);
    }

    public CustomerSearchResponse search(
            String phone, String name, int page, int size, String authorization) {
        if ((phone == null || phone.isBlank()) && (name == null || name.isBlank())) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "CUSTOMER_SEARCH_REQUIRED",
                    "Nhập số điện thoại hoặc tên khách hàng để tra cứu.");
        }
        if (page < 1 || size < 1 || size > 20) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_PAGE_SIZE",
                    "Số trang phải từ 1 và kích thước trang từ 1 đến 20.");
        }
        return identityCustomerClient.search(phone, name, page, size, authorization);
    }

    public boolean hasPortalAccount(UUID customerId, String authorization) {
        return identityCustomerClient.hasPortalAccount(customerId, authorization);
    }
}
