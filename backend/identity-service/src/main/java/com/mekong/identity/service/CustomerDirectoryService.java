package com.mekong.identity.service;

import com.mekong.identity.dto.CounterCustomerRequest;
import com.mekong.identity.dto.CustomerCounterResponse;
import com.mekong.identity.dto.CustomerDirectoryItem;
import com.mekong.identity.dto.CustomerDirectoryPage;
import com.mekong.identity.entity.CustomerProfile;
import com.mekong.identity.repository.CustomerProfileRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;

@Service
public class CustomerDirectoryService {
    private final CustomerProfileRepository profiles;

    public CustomerDirectoryService(CustomerProfileRepository profiles) {
        this.profiles = profiles;
    }

    @Transactional
    public CustomerCounterResponse createAtCounter(CounterCustomerRequest request) {
        String phone = CustomerPhoneNormalizer.normalize(request.phone());
        String fullName = request.fullName().trim().replaceAll("\\s+", " ");
        String email = request.email() == null || request.email().isBlank()
                ? null : request.email().trim().toLowerCase(java.util.Locale.ROOT);
        var existing = profiles.findByPhone(phone);
        if (existing.isPresent()) {
            CustomerProfile profile = existing.get();
            return new CustomerCounterResponse(profile.getCustomerId(), profile.getFullName(),
                    profile.getPhone(), profile.getEmail(), profile.getUserId() != null, false);
        }

        LocalDateTime now = LocalDateTime.now();
        CustomerProfile profile = new CustomerProfile();
        profile.setCustomerId(java.util.UUID.randomUUID());
        profile.setFullName(fullName);
        profile.setPhone(phone);
        profile.setEmail(email);
        profile.setCreatedAt(now);
        profile.setUpdatedAt(now);
        CustomerProfile saved = profiles.saveAndFlush(profile);
        return new CustomerCounterResponse(saved.getCustomerId(), saved.getFullName(),
                saved.getPhone(), saved.getEmail(), false, true);
    }

    @Transactional(readOnly = true)
    public CustomerDirectoryPage search(String phone, String name, int page, int size) {
        String normalizedPhone = phone == null || phone.isBlank()
                ? null : CustomerPhoneNormalizer.normalizeSearch(phone);
        String normalizedName = name == null || name.isBlank()
                ? null : name.trim().replaceAll("\\s+", " ");
        if (normalizedPhone == null && normalizedName == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "CUSTOMER_SEARCH_REQUIRED");
        }
        if (page < 1 || size < 1 || size > 20) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_PAGE_SIZE");
        }
        Page<CustomerProfile> results = profiles.search(
                normalizedPhone == null ? "" : normalizedPhone,
                normalizedName == null ? "" : normalizedName,
                PageRequest.of(page - 1, size));
        return new CustomerDirectoryPage(results.getContent().stream()
                .map(profile -> new CustomerDirectoryItem(profile.getCustomerId(), profile.getFullName(),
                        profile.getPhone(), profile.getEmail(), profile.getUserId() != null))
                .toList(), new CustomerDirectoryPage.Meta(results.getTotalElements(), page, size));
    }

    @Transactional(readOnly = true)
    public boolean hasPortalAccount(java.util.UUID customerId) {
        return profiles.existsByCustomerIdAndUserIdIsNotNull(customerId);
    }
}
