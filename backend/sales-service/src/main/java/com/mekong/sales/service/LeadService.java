package com.mekong.sales.service;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.client.SalesStaffDirectory;
import com.mekong.sales.client.LeadScoringClient;
import com.mekong.sales.client.LeadScoringResult;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.*;
import com.mekong.sales.mapper.LeadMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.Clock;
import java.time.ZoneOffset;
import jakarta.persistence.EntityManager;
import java.math.RoundingMode;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(readOnly = true)
public class LeadService {
    private final LeadRepository leads;
    private final CustomerRepository customers;
    private final CurrentActorProvider actors;
    private final LeadMapper mapper;
    private final Clock clock;
    private final EntityManager entityManager;
    private final LeadAssignmentRepository assignments;
    private final SalesStaffDirectory salesStaff;
    private final LeadCodeGenerator codes;
    private final CustomerService customerService;
    private final LeadScoringClient scoring;
    private final org.springframework.beans.factory.ObjectProvider<LeadRescoringService> rescorer;
    private final TransactionTemplate createAttempt;
    private final TransactionTemplate reads;

    public LeadService(LeadRepository leads, CustomerRepository customers, CurrentActorProvider actors, LeadMapper mapper,
            Clock clock, EntityManager entityManager, LeadAssignmentRepository assignments, LeadCodeGenerator codes,
            PlatformTransactionManager transactions, SalesStaffDirectory salesStaff, CustomerService customerService,
            LeadScoringClient scoring) {
        this(leads, customers, actors, mapper, clock, entityManager, assignments, codes, transactions, salesStaff,
                customerService, scoring, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public LeadService(LeadRepository leads, CustomerRepository customers, CurrentActorProvider actors, LeadMapper mapper,
            Clock clock, EntityManager entityManager, LeadAssignmentRepository assignments, LeadCodeGenerator codes,
            PlatformTransactionManager transactions, SalesStaffDirectory salesStaff, CustomerService customerService,
            LeadScoringClient scoring, org.springframework.beans.factory.ObjectProvider<LeadRescoringService> rescorer) {
        this.leads = leads; this.customers = customers; this.actors = actors; this.mapper = mapper;
        this.clock = clock;
        this.entityManager = entityManager;
        this.assignments = assignments;
        this.salesStaff = salesStaff;
        this.codes = codes;
        this.customerService = customerService;
        this.scoring = scoring;
        this.rescorer = rescorer;
        this.createAttempt = new TransactionTemplate(transactions);
        this.createAttempt.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.createAttempt.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        this.createAttempt.setReadOnly(false);
        this.reads = new TransactionTemplate(transactions);
        this.reads.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.reads.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        this.reads.setReadOnly(true);
    }

    @Transactional(propagation = Propagation.NEVER)
    public LeadResponse create(CreateLeadRequest request) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Lead creation retry requires a non-transactional caller");
        }
        CurrentActor actor = actors.current();
        UUID owner;
        if (actor.roles().contains("SALES_MANAGER")) {
            owner = request.getAssignedSalesStaffId();
            if (owner == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        } else {
            if (request.isAssignedProvided()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            owner = actor.userId();
        }
        Customer linkedCustomer = request.getCustomerId() == null
                ? null : customerService.findForLead(request.getCustomerId());
        validateSalesStaff(owner);
        BigDecimal minimum = normalizeBudget(request.getBudgetMin());
        BigDecimal maximum = normalizeBudget(request.getBudgetMax());
        validateBudgetRange(minimum, maximum);
        int utcYear = OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC).getYear();
        // Inference happens once, before advisory locks/INSERT transactions and their unique-code retries.
        LeadScoringResult score = scoring.scoreNew(request.getSource(), request.getInterestedModelId(), minimum, maximum);
        OffsetDateTime scoredAt = OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);

        LeadCodeGenerator.Code previous = null;
        for (int attempt = 0; attempt < 5; attempt++) {
            var attemptedCode = new AtomicReference<>(previous);
            try {
                return createAttempt.execute(status -> insert(
                        request, actor, owner, linkedCustomer, minimum, maximum, utcYear, attemptedCode, score, scoredAt));
            } catch (RuntimeException exception) {
                if (!"leads_lead_code_key".equals(uniqueConstraint(exception))) {
                    throw exception;
                }
                previous = attemptedCode.get();
            }
        }
        throw new LeadCodeGenerationException();
    }

    private LeadResponse insert(CreateLeadRequest request, CurrentActor actor, UUID owner, Customer linkedCustomer,
            BigDecimal minimum, BigDecimal maximum, int utcYear, AtomicReference<LeadCodeGenerator.Code> attemptedCode,
            LeadScoringResult score, OffsetDateTime scoredAt) {
        int previousSuffix = attemptedCode.get() == null ? 0 : attemptedCode.get().suffix();
        LeadCodeGenerator.Code code = codes.next(utcYear, previousSuffix);
        attemptedCode.set(code);

        Lead lead = new Lead();
        lead.setLeadCode(code.value());
        lead.setCustomerId(linkedCustomer == null ? null : linkedCustomer.getCustomerId());
        lead.setAssignedSalesStaffId(owner);
        lead.setContactFullName(linkedCustomer == null ? request.getContactFullName() : linkedCustomer.getFullName());
        lead.setContactPhone(linkedCustomer == null ? request.getContactPhone() : linkedCustomer.getPhone());
        lead.setContactEmail(linkedCustomer == null ? request.getContactEmail() : linkedCustomer.getEmail());
        lead.setContactAddress(linkedCustomer == null ? request.getContactAddress() : linkedCustomer.getAddress());
        lead.setInterestedModelId(request.getInterestedModelId()); lead.setSource(request.getSource());
        lead.setStatus(LeadStatus.NEW); lead.setAiScore(new BigDecimal("0.00")); lead.setAiClassification(AiClassification.COLD);
        lead.recordInitialScoring(score, scoredAt);
        lead.setCreatedBy(actor.userId());
        if (request.getPriority() != null) lead.setPriority(request.getPriority());
        lead.setBudgetMin(minimum);
        lead.setBudgetMax(maximum);
        return mapper.response(save(lead), null);
    }
    public LeadResponse get(UUID id) { return response(find(id, false)); }

    public List<LeadAssigneeResponse> assignees() {
        return salesStaff.findActiveSalesStaff().stream()
                .map(staff -> new LeadAssigneeResponse(staff.id(), staff.name()))
                .toList();
    }

    public ApiResponse<List<LeadResponse>> list(LeadListRequest request) {
        CurrentActor actor = actors.current();
        UUID forcedOwner = restricted(actor) ? actor.userId() : null;
        if (forcedOwner != null && (request.isAssignedProvided() || request.getUnassignedOnly() != null)) {
            throw new AccessDeniedException("Owner filter is not allowed");
        }
        OffsetDateTime cutoff = OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);
        var page = leads.findAll(LeadSpecifications.filter(request, forcedOwner, cutoff), request.pageable());
        // Only explicitly converted Leads expose Customer summaries.
        Set<UUID> ids = page.getContent().stream()
                .filter(lead -> lead.getCustomerConvertedAt() != null)
                .map(Lead::getCustomerId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<UUID, Customer> summaries = ids.isEmpty() ? Map.of() : customers.findAllById(ids).stream()
                .collect(Collectors.toMap(Customer::getCustomerId, Function.identity()));
        var data = page.getContent().stream().map(l -> mapper.response(l,
                l.getCustomerId() == null ? null : summaries.get(l.getCustomerId()))).toList();
        return new ApiResponse<>(data, null, new PaginationMeta(page.getNumber() + 1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }
    @Transactional(propagation = Propagation.NEVER)
    public LeadResponse patch(UUID id, PatchLeadRequest request) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Lead patch requires a non-transactional caller");
        }
        record PatchResult(LeadResponse response, boolean rescoreNeeded) { }
        PatchResult committed = createAttempt.execute(tx -> {
            Lead lead = find(id, true);
            BigDecimal minimum = request.hasField("budgetMin") ? normalizeBudget(request.getBudgetMin()) : lead.getBudgetMin();
            BigDecimal maximum = request.hasField("budgetMax") ? normalizeBudget(request.getBudgetMax()) : lead.getBudgetMax();
            boolean changed = false;
            boolean rescoreNeeded = false;
            if (request.hasField("budgetMin") || request.hasField("budgetMax")) validateBudgetRange(minimum, maximum);
            if (!sameAmount(lead.getBudgetMin(), minimum)) {
                lead.setBudgetMin(minimum);
                changed = true;
                rescoreNeeded = true;
            }
            if (!sameAmount(lead.getBudgetMax(), maximum)) {
                lead.setBudgetMax(maximum);
                changed = true;
                rescoreNeeded = true;
            }
            if (request.hasField("priority") && lead.getPriority() != request.getPriority()) {
                lead.setPriority(request.getPriority());
                changed = true;
            }
            if (request.hasField("interestedModelId") && !Objects.equals(lead.getInterestedModelId(), request.getInterestedModelId())) {
                lead.setInterestedModelId(request.getInterestedModelId());
                changed = true;
                rescoreNeeded = true;
            }
            if (request.hasField("source") && lead.getSource() != request.getSource()) {
                lead.setSource(request.getSource());
                changed = true;
                rescoreNeeded = true;
            }
            if (request.hasField("lastContactDate") && !sameInstant(lead.getLastContactDate(), request.getLastContactDate())) {
                lead.setLastContactDate(request.getLastContactDate()); changed = true;
            }
            if (request.hasField("nextFollowUpDate") && !sameInstant(lead.getNextFollowUpDate(), request.getNextFollowUpDate())) {
                lead.setNextFollowUpDate(request.getNextFollowUpDate()); changed = true;
            }
            if (request.hasField("contactFullName") || request.hasField("contactPhone") || request.hasField("contactEmail")) {
                if (lead.getCustomerId() != null) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot patch contact fields on customer-linked lead");
                }
                if (request.hasField("contactFullName") && !Objects.equals(lead.getContactFullName(), request.getContactFullName())) {
                    lead.setContactFullName(request.getContactFullName()); changed = true;
                }
                if (request.hasField("contactPhone") && !Objects.equals(lead.getContactPhone(), request.getContactPhone())) {
                    lead.setContactPhone(request.getContactPhone()); changed = true;
                }
                if (request.hasField("contactEmail") && !Objects.equals(lead.getContactEmail(), request.getContactEmail())) {
                    lead.setContactEmail(request.getContactEmail()); changed = true;
                }
            }
            return new PatchResult(response(changed ? save(lead) : lead), rescoreNeeded);
        });
        if (committed.rescoreNeeded() && rescorer != null) {
            LeadRescoringService service = rescorer.getIfAvailable();
            if (service != null && service.rescore(id)) {
                return reads.execute(tx -> response(find(id, false)));
            }
        }
        return committed.response();
    }
    @Transactional
    public LeadResponse status(UUID id, LeadStatusRequest request) {
        Lead lead = find(id, true);
        LeadStatusPolicy.check(lead.getStatus(), request.getStatus());
        if (request.getStatus() == LeadStatus.LOST
                && (request.getLostReason() == null || request.getLostReason().isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A loss reason is required");
        }
        if (request.isLostReasonProvided() && request.getStatus() != LeadStatus.LOST) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        lead.setStatus(request.getStatus());
        if (request.getStatus() == LeadStatus.LOST) lead.setLostReason(request.getLostReason());
        return response(save(lead));
    }
    public ApiResponse<List<LeadAssignmentResponse>> listAssignments(UUID id, LeadAssignmentListRequest request) {
        Lead lead = find(id, false);
        var page = assignments.findByLeadId(lead.getLeadId(), request.pageable());
        var data = page.getContent().stream().map(a -> new LeadAssignmentResponse(
                a.getAssignmentId(),
                a.getLeadId(),
                a.getFromSalesStaffId(),
                a.getToSalesStaffId(),
                a.getAssignedByManagerId(),
                a.getReason(),
                a.getAssignedAt() == null ? null : a.getAssignedAt().withOffsetSameInstant(ZoneOffset.UTC))).toList();
        return new ApiResponse<>(data, null,
                new PaginationMeta(page.getNumber() + 1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }

    public LeadCustomerConversionPreview customerMatches(UUID id) {
        Lead lead = find(id, false);
        ensureEligibleForCustomer(lead);
        ensureContactAvailable(lead);
        return customerService.findLeadCustomerMatches(
                lead.getContactPhone(), lead.getContactEmail(), lead.getCustomerId());
    }

    @Transactional
    public LeadResponse convertToCustomer(UUID id, LeadCustomerConversionRequest request) {
        Lead lead = find(id, true);
        ensureEligibleForCustomer(lead);
        if (lead.getCustomerConvertedAt() != null) return response(lead);
        ensureContactAvailable(lead);
        LeadCustomerConversionPreview preview = customerService.findLeadCustomerMatches(
                lead.getContactPhone(), lead.getContactEmail(), lead.getCustomerId());
        if (preview.matchesRequireManager()) {
            throw new LeadConversionException("CUSTOMER_MATCH_REQUIRES_MANAGER");
        }
        UUID customerId;
        if (request.customerId() != null) {
            boolean candidate = preview.matches().stream().anyMatch(match -> match.id().equals(request.customerId()));
            if (!candidate) throw new LeadConversionException("CUSTOMER_MATCH_NOT_AVAILABLE");
            customerId = request.customerId();
        } else {
            if (!preview.matches().isEmpty()) {
                throw new LeadConversionException("CUSTOMER_MATCH_REQUIRES_SELECTION");
            }
            Customer customer = customerService.createFromLeadContact(
                    lead.getContactFullName(), lead.getContactPhone(), lead.getContactEmail(),
                    lead.getContactAddress(), lead.getAssignedSalesStaffId());
            customerId = customer.getCustomerId();
        }

        lead.setCustomerId(customerId);
        lead.setCustomerConvertedAt(OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC));
        lead.setCustomerConvertedBy(actors.current().userId());
        return response(save(lead));
    }

    private static void ensureEligibleForCustomer(Lead lead) {
        if (lead.getStatus() == LeadStatus.LOST) {
            throw new LeadConversionException("LEAD_NOT_ELIGIBLE_FOR_CUSTOMER");
        }
    }

    private static void ensureContactAvailable(Lead lead) {
        if ((lead.getContactFullName() == null || lead.getContactFullName().isBlank()
                || lead.getContactPhone() == null || lead.getContactPhone().isBlank())
                && lead.getCustomerId() == null) {
            throw new LeadConversionException("LEAD_CONTACT_INCOMPLETE");
        }
    }
    @Transactional
    public LeadResponse assignment(UUID id, LeadAssignmentRequest request) {
        Lead lead = leads.lockById(id).orElseThrow(LeadNotFoundException::new);
        if (lead.getStatus() == LeadStatus.WON || lead.getStatus() == LeadStatus.LOST) {
            throw new LeadAssignmentNotAllowedException(lead.getStatus());
        }
        UUID previous = lead.getAssignedSalesStaffId();
        UUID next = request.getAssignedSalesStaffId();
        if (Objects.equals(previous, next)) return response(lead);
        validateSalesStaff(next);
        OffsetDateTime assignedAt = Objects.requireNonNull(
                assignments.nextAssignedAt(id), "assignedAt must not be null")
                .atOffset(ZoneOffset.UTC);
        lead.setAssignedSalesStaffId(next);
        assignments.save(new LeadAssignment(id, previous, next, actors.current().userId(), request.getReason(), assignedAt));
        return response(save(lead));
    }
    private Lead find(UUID id, boolean lock) {
        CurrentActor actor = actors.current();
        var result = restricted(actor)
                ? (lock ? leads.lockByIdAndOwner(id, actor.userId()) : leads.findByLeadIdAndAssignedSalesStaffId(id, actor.userId()))
                : (lock ? leads.lockById(id) : leads.findById(id));
        return result.orElseThrow(LeadNotFoundException::new);
    }
    private LeadResponse response(Lead lead) {
        return mapper.response(lead, lead.getCustomerConvertedAt() == null || lead.getCustomerId() == null
                ? null : customers.findById(lead.getCustomerId()).orElse(null));
    }
    private static boolean restricted(CurrentActor actor) {
        return !actor.roles().contains("SALES_MANAGER") && !actor.roles().contains("GENERAL_MANAGER");
    }
    private void validateSalesStaff(UUID userId) {
        if (userId != null && !salesStaff.isActiveSalesStaff(userId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Assignee must be an active user with the CAR_SALES_STAFF role");
        }
    }
    private Lead save(Lead lead) {
        Lead saved = leads.saveAndFlush(lead);
        entityManager.refresh(saved);
        return saved;
    }

    private static BigDecimal normalizeBudget(BigDecimal amount) {
        if (amount == null) return null;
        BigDecimal normalized = amount.stripTrailingZeros();
        if (normalized.signum() < 0 || normalized.scale() > 2
                || amount.compareTo(new BigDecimal("9999999999999.99")) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        return normalized.setScale(2, RoundingMode.UNNECESSARY);
    }

    private static void validateBudgetRange(BigDecimal minimum, BigDecimal maximum) {
        if (minimum != null && maximum != null && minimum.compareTo(maximum) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }

    private static boolean sameAmount(BigDecimal left, BigDecimal right) {
        return left == null ? right == null : right != null && left.compareTo(right) == 0;
    }
    private static boolean sameInstant(OffsetDateTime a, OffsetDateTime b) {
        return a == null ? b == null : b != null && a.toInstant().equals(b.toInstant());
    }

    private static String uniqueConstraint(Throwable exception) {
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof ConstraintViolationException violation && "23505".equals(violation.getSQLState())) {
                return violation.getConstraintName();
            }
        }
        return null;
    }
}
