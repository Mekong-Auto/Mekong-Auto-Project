package com.mekong.sales.service;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.entity.Customer;
import com.mekong.sales.exception.CustomerConflictException;
import com.mekong.sales.exception.CustomerNotFoundException;
import com.mekong.sales.mapper.CustomerMapper;
import com.mekong.sales.repository.CustomerRepository;
import com.mekong.sales.repository.CustomerSpecifications;
import jakarta.persistence.EntityManager;
import org.hibernate.exception.ConstraintViolationException;
import java.util.Objects;
import java.util.Set;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class CustomerService {
    private final CustomerRepository repository;
    private static final Set<String> CONFLICT_CONSTRAINTS = Set.of("customers_phone_key", "customers_identity_number_key");
    private final CustomerMapper mapper;
    private final EntityManager entityManager;

    public CustomerService(CustomerRepository repository, CustomerMapper mapper, EntityManager entityManager) {
        this.repository = repository;
        this.mapper = mapper;
        this.entityManager = entityManager;
    }

    @Transactional
    public CustomerResponse create(CreateCustomerRequest request) {
        checkUnique(request.getPhone(), request.getIdentityNumber());
        Customer customer = new Customer();
        mapper.apply(request, customer);
        return mapper.response(save(customer));
    }

    public CustomerResponse get(UUID id) { return mapper.response(find(id)); }

    public ApiResponse<List<CustomerResponse>> list(CustomerListRequest request) {
        var page = repository.findAll(CustomerSpecifications.search(request.getQ()), request.pageable());
        return new ApiResponse<>(page.getContent().stream().map(mapper::response).toList(), null,
                new PaginationMeta(page.getNumber() + 1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }

    @Transactional
    public CustomerResponse patch(UUID id, PatchCustomerRequest request) {
        Customer customer = repository.lockById(id).orElseThrow(CustomerNotFoundException::new);
        if (request.hasField("phone") && !Objects.equals(customer.getPhone(), request.getPhone())
                && repository.existsByPhoneAndCustomerIdNot(request.getPhone(), id)) {
            throw new CustomerConflictException();
        }
        if (request.hasField("identityNumber") && request.getIdentityNumber() != null
                && !Objects.equals(customer.getIdentityNumber(), request.getIdentityNumber())
                && repository.existsByIdentityNumberAndCustomerIdNot(request.getIdentityNumber(), id)) {
            throw new CustomerConflictException();
        }
        return mapper.response(mapper.apply(request, customer) ? save(customer) : customer);
    }

    private Customer find(UUID id) {
        return repository.findById(id).orElseThrow(CustomerNotFoundException::new);
    }

    private void checkUnique(String phone, String identityNumber) {
        if (repository.existsByPhone(phone) || (identityNumber != null && repository.existsByIdentityNumber(identityNumber))) {
            throw new CustomerConflictException();
        }
    }

    private Customer save(Customer customer) {
        try {
            Customer saved = repository.saveAndFlush(customer);
            entityManager.refresh(saved);
            return saved;
        } catch (DataIntegrityViolationException exception) {
            for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
                if (cause instanceof ConstraintViolationException violation && "23505".equals(violation.getSQLState())
                        && violation.getConstraintName() != null && CONFLICT_CONSTRAINTS.contains(violation.getConstraintName())) {
                    throw new CustomerConflictException();
                }
            }
            throw exception;
        }
    }
}
