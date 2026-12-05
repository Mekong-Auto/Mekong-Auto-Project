package com.mekong.sales.service;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.entity.Customer;
import com.mekong.sales.exception.CustomerConflictException;
import com.mekong.sales.exception.CustomerNotFoundException;
import com.mekong.sales.exception.LeadConversionException;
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
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.UUID;
import java.util.Locale;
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
        CurrentActor actor = actors.current();
        Customer customer = new Customer();
        mapper.apply(request, customer);
        if (isStaffOnly(actor)) customer.setSalesStaffId(actor.userId());
        return mapper.response(save(customer));
    }

    public Customer findForLead(UUID id) {
        CurrentActor actor = actors.current();
        if (isStaffOnly(actor)) {
            return repository.findByIdAndAssignedStaff(id, actor.userId())
                    .orElseThrow(CustomerNotFoundException::new);
        }
        return repository.findById(id).orElseThrow(CustomerNotFoundException::new);
    }

    public LeadCustomerConversionPreview findLeadCustomerMatches(
            String phone, String email, UUID linkedCustomerId) {
        CurrentActor actor = actors.current();
        Map<UUID, CustomerMatch> candidates = new LinkedHashMap<>();
        String normalizedPhone = normalizePhone(phone);
        String normalizedEmail = normalizeEmail(email);
        if (normalizedPhone != null) {
            repository.findAllByNormalizedPhone(normalizedPhone)
                    .forEach(customer -> addMatch(candidates, customer, "PHONE"));
        }
        if (normalizedEmail != null) {
            repository.findAllByNormalizedEmail(normalizedEmail)
                    .forEach(customer -> addMatch(candidates, customer, "EMAIL"));
        }
        if (linkedCustomerId != null) {
            repository.findById(linkedCustomerId)
                    .ifPresent(customer -> addMatch(candidates, customer, "LEAD_LINK"));
        }
        boolean matchesRequireManager = candidates.values().stream()
                .anyMatch(candidate -> !canViewCustomer(candidate.customer(), actor));
        if (matchesRequireManager) return new LeadCustomerConversionPreview(List.of(), true);
        List<LeadCustomerMatchResponse> matches = candidates.values().stream()
                .map(candidate -> new LeadCustomerMatchResponse(candidate.customer().getCustomerId(),
                        candidate.customer().getFullName(), candidate.customer().getPhone(),
                        candidate.customer().getEmail(), List.copyOf(candidate.matchedBy())))
                .toList();
        return new LeadCustomerConversionPreview(matches, false);
    }

    @Transactional
    public Customer createFromLeadContact(String fullName, String phone, String email, String address,
            UUID assignedSalesStaffId) {
        String normalizedPhone = normalizePhone(phone);
        if (fullName == null || fullName.isBlank() || normalizedPhone == null) {
            throw new LeadConversionException("LEAD_CONTACT_INCOMPLETE");
        }
        LeadCustomerConversionPreview preview = findLeadCustomerMatches(normalizedPhone, email, null);
        if (preview.matchesRequireManager()) {
            throw new LeadConversionException("CUSTOMER_MATCH_REQUIRES_MANAGER");
        }
        if (!preview.matches().isEmpty()) {
            throw new LeadConversionException("CUSTOMER_MATCH_REQUIRES_SELECTION");
        }
        CreateCustomerRequest request = new CreateCustomerRequest();
        request.setFullName(fullName.strip());
        request.setPhone(normalizedPhone);
        request.setEmail(email);
        request.setAddress(address);
        checkUnique(normalizedPhone, null);
        Customer customer = new Customer();
        mapper.apply(request, customer);
        customer.setSalesStaffId(assignedSalesStaffId);
        return save(customer);
    }

    private static void addMatch(Map<UUID, CustomerMatch> candidates, Customer customer, String matchedBy) {
        candidates.computeIfAbsent(customer.getCustomerId(), ignored -> new CustomerMatch(customer))
                .matchedBy().add(matchedBy);
    }

    private boolean canViewCustomer(Customer customer, CurrentActor actor) {
        UUID id = customer.getCustomerId();
        if (isStaffOnly(actor)) {
            return Objects.equals(customer.getSalesStaffId(), actor.userId())
                    || repository.existsAssignedLead(id, actor.userId());
        }
        return true;
    }

    private static String normalizePhone(String phone) {
        if (phone == null || phone.isBlank()) return null;
        return phone.replaceAll("\\s", "");
    }

    private static String normalizeEmail(String email) {
        if (email == null || email.isBlank()) return null;
        return email.strip().toLowerCase(Locale.ROOT);
    }

    private record CustomerMatch(Customer customer, LinkedHashSet<String> matchedBy) {
        private CustomerMatch(Customer customer) {
            this(customer, new LinkedHashSet<>());
        }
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
                .filter(customer -> !isStaffOnly(actor) || canViewCustomer(customer, actor))
                .map(Customer::getCustomerId)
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
        return find(id);
    }

    private Customer findForUpdate(UUID id, CurrentActor actor) {
        if (isStaffOnly(actor)) {
            return repository.lockByIdAndAssignedStaff(id, actor.userId()).orElseThrow(CustomerNotFoundException::new);
        }
        return repository.lockById(id).orElseThrow(CustomerNotFoundException::new);
    }

    private static Specification<Customer> visibility(CurrentActor actor) {
        if (isStaffOnly(actor)) return CustomerSpecifications.assignedTo(actor.userId());
        return (root, query, builder) -> builder.conjunction();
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
