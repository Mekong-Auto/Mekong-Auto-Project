package com.mekong.sales.service;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.*;
import com.mekong.sales.mapper.ContractMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class ContractService {
    private static final List<ContractItemType> SERVICE_TYPES = List.of(ContractItemType.INSURANCE, ContractItemType.EXTENDED_WARRANTY);
    private final ContractRepository contracts;
    private final ContractItemRepository items;
    private final QuotationRepository quotations;
    private final LeadRepository leads;
    private final CustomerRepository customers;
    private final CurrentActorProvider actors;
    private final ContractMapper mapper;
    private final ContractPricingPolicy pricing;
    private final ContractNumberGenerator numbers;
    private final EntityManager entityManager;
    private final Clock clock;
    private final TransactionTemplate createAttempt;

    public ContractService(ContractRepository contracts, ContractItemRepository items, QuotationRepository quotations,
            LeadRepository leads, CustomerRepository customers, CurrentActorProvider actors, ContractMapper mapper,
            ContractPricingPolicy pricing, ContractNumberGenerator numbers, EntityManager entityManager, Clock clock,
            PlatformTransactionManager transactions) {
        this.contracts = contracts;
        this.items = items;
        this.quotations = quotations;
        this.leads = leads;
        this.customers = customers;
        this.actors = actors;
        this.mapper = mapper;
        this.pricing = pricing;
        this.numbers = numbers;
        this.entityManager = entityManager;
        this.clock = clock;
        this.createAttempt = new TransactionTemplate(transactions);
        createAttempt.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        createAttempt.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public ContractResponse create(CreateContractRequest request) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Contract creation retry requires a non-transactional caller");
        }
        CurrentActor actor = actors.current();
        for (int attempt = 0; attempt < 5; attempt++) {
            try {
                return createAttempt.execute(status -> insert(request, actor));
            } catch (RuntimeException exception) {
                String constraint = uniqueConstraint(exception);
                if ("ux_sales_contracts_active_quotation".equals(constraint)) throw duplicateQuotation();
                if (!"sales_contracts_contract_number_key".equals(constraint)) throw exception;
            }
        }
        throw new ContractException(503, "CONTRACT_NUMBER_GENERATION_FAILED");
    }

    private ContractResponse insert(CreateContractRequest request, CurrentActor actor) {
        UUID quotationId = request.getQuotationId();
        var quotation = (staffOnly(actor) ? quotations.lockByIdAndOwner(quotationId, actor.userId()) : quotations.lockById(quotationId))
                .orElseThrow(() -> new QuotationException(404, "QUOTATION_NOT_FOUND"));
        if (quotation.getApprovalStatus() != QuotationApprovalStatus.APPROVED) {
            throw new ContractException(422, "QUOTATION_NOT_APPROVED", Map.of("status", quotation.getApprovalStatus().name()));
        }
        Lead lead = leads.findById(quotation.getLeadId()).orElseThrow(LeadNotFoundException::new);
        if (lead.getStatus() == LeadStatus.WON || lead.getStatus() == LeadStatus.LOST) {
            throw new ContractException(422, "LEAD_NOT_ELIGIBLE_FOR_CONTRACT");
        }
        if (lead.getCustomerId() == null) throw new ContractException(422, "LEAD_WITHOUT_CUSTOMER");
        if (contracts.existsByQuotationIdAndContractStatusNot(quotationId, ContractStatus.CANCELLED)) {
            throw duplicateQuotation();
        }
        var amounts = pricing.fromQuotation(quotation);
        var contract = contracts.saveAndFlush(new SalesContract(numbers.next(), quotationId, quotation.getLeadId(),
                lead.getCustomerId(), quotation.getSalesStaffId(), request.getPaymentMethod(), amounts.vehicle(),
                amounts.insurance(), amounts.onBehalf(), amounts.total()));
        if (amounts.insurance().signum() > 0) {
            items.saveAndFlush(new SalesContractItem(contract.getId(), amounts.insurance()));
        }
        pricing.verifyServiceFees(contract.getServiceFeeTotal(), items.sumByContractAndTypes(contract.getId(), SERVICE_TYPES));
        entityManager.refresh(contract);
        return detail(contract);
    }

    @Transactional(readOnly = true)
    public ContractResponse get(UUID id) { return detail(find(id, false)); }

    @Transactional(readOnly = true)
    public ApiResponse<List<ContractResponse>> list(ContractListRequest request) {
        var actor = actors.current();
        UUID owner = staffOnly(actor) ? actor.userId() : null;
        if (owner != null && request.getSalesStaffId() != null) throw new AccessDeniedException("Staff filter not allowed");
        var page = contracts.findAll(ContractSpecifications.filter(request, owner), request.pageable());
        var customerIds = page.getContent().stream().map(SalesContract::getCustomerId).distinct().toList();
        var summaries = customerIds.isEmpty() ? Map.<UUID, Customer>of() : customers.findAllById(customerIds).stream()
                .collect(Collectors.toMap(Customer::getCustomerId, Function.identity()));
        return new ApiResponse<>(page.getContent().stream().map(c -> mapper.response(c, summaries.get(c.getCustomerId()), null)).toList(),
                null, new PaginationMeta(page.getNumber() + 1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }

    @Transactional
    public ContractResponse patch(UUID id, PatchContractRequest request) {
        var contract = find(id, true);
        if (contract.getContractStatus() != ContractStatus.DRAFT) throw new ContractException(422, "CONTRACT_NOT_EDITABLE");
        var method = request.getPaymentMethod();
        if (method != null && method != contract.getPaymentMethod()) {
            contract.changePaymentMethod(method, now());
            contracts.flush();
        }
        return detail(contract);
    }

    @Transactional
    public ContractResponse cancel(UUID id, String reason) {
        var contract = find(id, true);
        if (contract.getContractStatus() != ContractStatus.DRAFT) {
            throw new ContractException(422, "CONTRACT_STATUS_TRANSITION_INVALID",
                    Map.of("from", contract.getContractStatus().name(), "to", ContractStatus.CANCELLED.name()));
        }
        contract.cancel(reason, now());
        contracts.flush();
        return detail(contract);
    }

    private SalesContract find(UUID id, boolean lock) {
        var actor = actors.current();
        var result = staffOnly(actor)
                ? (lock ? contracts.lockByIdAndOwner(id, actor.userId()) : contracts.findByIdAndSalesStaffId(id, actor.userId()))
                : (lock ? contracts.lockById(id) : contracts.findById(id));
        return result.orElseThrow(() -> new ContractException(404, "CONTRACT_NOT_FOUND"));
    }

    private ContractResponse detail(SalesContract contract) {
        return mapper.response(contract, customers.findById(contract.getCustomerId()).orElse(null),
                items.findByContractIdOrderByIdAsc(contract.getId()));
    }

    private static boolean staffOnly(CurrentActor actor) {
        return !actor.roles().contains("SALES_MANAGER") && !actor.roles().contains("GENERAL_MANAGER")
                && !actor.roles().contains("FINANCE_CASHIER");
    }

    private OffsetDateTime now() {
        return OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC).truncatedTo(ChronoUnit.MILLIS);
    }

    private static ContractException duplicateQuotation() {
        return new ContractException(409, "CONTRACT_ALREADY_EXISTS_FOR_QUOTATION");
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
