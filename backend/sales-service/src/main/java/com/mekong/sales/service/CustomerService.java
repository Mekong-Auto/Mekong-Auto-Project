package com.mekong.sales.service;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.entity.Customer;
import com.mekong.sales.exception.CustomerConflictException;
import com.mekong.sales.exception.CustomerNotFoundException;
import com.mekong.sales.mapper.CustomerMapper;
import com.mekong.sales.repository.CustomerRepository;
import com.mekong.sales.repository.CustomerSpecifications;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import jakarta.persistence.EntityManager;
import org.hibernate.exception.ConstraintViolationException;
import java.util.Objects;
import java.util.Set;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(readOnly = true)
public class CustomerService {
    private final CustomerRepository repository;
    private static final Set<String> CONFLICT_CONSTRAINTS = Set.of("customers_phone_key", "customers_identity_number_key");
    private final CustomerMapper mapper;
    private final EntityManager entityManager;
    private final CurrentActorProvider actors;

    public CustomerService(CustomerRepository repository, CustomerMapper mapper, EntityManager entityManager,
            CurrentActorProvider actors) {
        this.repository = repository;
        this.mapper = mapper;
        this.entityManager = entityManager;
        this.actors = actors;
    }

    @Transactional
    public CustomerResponse create(CreateCustomerRequest request) {
        checkUnique(request.getPhone(), request.getIdentityNumber());
        Customer customer = new Customer();
        mapper.apply(request, customer);
        return mapper.response(save(customer));
    }

    public CustomerResponse get(UUID id) { return mapper.response(findVisible(id, actors.current())); }

    public CustomerLookupResponse resolve(String phone) {
        CurrentActor actor = actors.current();
        String normalizedPhone = phone.replaceAll("\\s", "");
        if (normalizedPhone.isEmpty() || normalizedPhone.length() > 20) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        UUID customerId = repository.findByPhone(normalizedPhone)
                .or(() -> repository.findByNormalizedPhone(normalizedPhone))
                .map(Customer::getCustomerId)
                .filter(id -> !isStaffOnly(actor) || repository.existsAssignedLead(id, actor.userId()))
                .orElse(null);
        return new CustomerLookupResponse(customerId);
    }

    public ApiResponse<List<CustomerResponse>> list(CustomerListRequest request) {
        var actor = actors.current();
        var page = repository.findAll(visibility(actor).and(CustomerSpecifications.search(request.getQ())),
                request.pageable());
        return new ApiResponse<>(page.getContent().stream().map(mapper::response).toList(), null,
                new PaginationMeta(page.getNumber() + 1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }

    @Transactional
    public CustomerResponse patch(UUID id, PatchCustomerRequest request) {
        Customer customer = findForUpdate(id, actors.current());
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

    private Customer findVisible(UUID id, CurrentActor actor) {
        if (isStaffOnly(actor)) {
            return repository.findByIdAndAssignedStaff(id, actor.userId()).orElseThrow(CustomerNotFoundException::new);
        }
        if (isSalesManagerOnly(actor)) {
            return repository.findByIdWithLead(id).orElseThrow(CustomerNotFoundException::new);
        }
        return find(id);
    }

    private Customer findForUpdate(UUID id, CurrentActor actor) {
        if (isStaffOnly(actor)) {
            return repository.lockByIdAndAssignedStaff(id, actor.userId()).orElseThrow(CustomerNotFoundException::new);
        }
        if (isSalesManagerOnly(actor)) {
            return repository.lockByIdWithLead(id).orElseThrow(CustomerNotFoundException::new);
        }
        return repository.lockById(id).orElseThrow(CustomerNotFoundException::new);
    }

    private static Specification<Customer> visibility(CurrentActor actor) {
        if (isStaffOnly(actor)) return CustomerSpecifications.assignedTo(actor.userId());
        if (isSalesManagerOnly(actor)) return CustomerSpecifications.linkedToLead();
        return (root, query, builder) -> builder.conjunction();
    }

    private static boolean isSalesManagerOnly(CurrentActor actor) {
        return actor.roles().contains("SALES_MANAGER") && !actor.roles().contains("GENERAL_MANAGER");
    }

    private static boolean isStaffOnly(CurrentActor actor) {
        return actor.roles().contains("CAR_SALES_STAFF")
                && !actor.roles().contains("SALES_MANAGER")
                && !actor.roles().contains("GENERAL_MANAGER");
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
