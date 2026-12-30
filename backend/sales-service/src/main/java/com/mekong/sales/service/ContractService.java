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
import jakarta.persistence.LockTimeoutException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import java.sql.SQLException;
import java.util.Objects;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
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
    private static final String HAS_PENDING_SIGNED_DOCUMENT = """
            SELECT EXISTS (
                SELECT 1 FROM public.sales_contract_signed_documents
                WHERE contract_id = ? AND document_status = 'PENDING'
            )
            """;
    private static final String HAS_REGISTRATION_EXPENSE_PAYMENTS = """
            SELECT EXISTS (
                SELECT 1 FROM public.registration_expenses
                WHERE contract_id = ? AND (total_collected > 0 OR total_actual_spent > 0)
            )
            """;
    private static final String HAS_WORKSHOP_REQUEST = """
            SELECT EXISTS (
                SELECT 1 FROM public.pre_delivery_accessory_requests
                WHERE contract_id = ? AND control_state IN ('SUBMIT_PENDING', 'SUBMITTED', 'CANCEL_PENDING')
            )
            """;

    private final ContractRepository contracts;
    private final ContractItemRepository items;
    private final QuotationRepository quotations;
    private final LeadRepository leads;
    private final VinReservationRepository reservations;
    private final CustomerRepository customers;
    private final CurrentActorProvider actors;
    private final ContractMapper mapper;
    private final ContractPricingPolicy pricing;
    private final ContractNumberGenerator numbers;
    private final BankLoanDossierRepository bankLoanDossiers;
    private final VehicleHandoverRepository handovers;
    private final VinReservationLockRepository locks;
    private final EntityManager entityManager;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate createAttempt;
    private final TransactionTemplate workflowWrites;

    public ContractService(ContractRepository contracts, ContractItemRepository items, QuotationRepository quotations,
            LeadRepository leads, VinReservationRepository reservations, CustomerRepository customers, CurrentActorProvider actors, ContractMapper mapper,
            ContractPricingPolicy pricing, ContractNumberGenerator numbers, EntityManager entityManager, JdbcTemplate jdbc,
            PlatformTransactionManager transactions, BankLoanDossierRepository bankLoanDossiers,
            VehicleHandoverRepository handovers, VinReservationLockRepository locks) {
        this.contracts = contracts;
        this.items = items;
        this.quotations = quotations;
        this.leads = leads;
        this.reservations = reservations;
        this.customers = customers;
        this.actors = actors;
        this.mapper = mapper;
        this.pricing = pricing;
        this.numbers = numbers;
        this.bankLoanDossiers = bankLoanDossiers;
        this.handovers = handovers;
        this.locks = locks;
        this.entityManager = entityManager;
        this.jdbc = jdbc;
        this.createAttempt = new TransactionTemplate(transactions);
        createAttempt.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        createAttempt.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        this.workflowWrites = new TransactionTemplate(transactions);
        workflowWrites.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public ContractResponse create(CreateContractRequest request) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Contract creation retry requires a non-transactional caller");
        }
        CurrentActor actor = actors.current();
        UUID reservationId = request.getReservationId();
        ContractNumberGenerator.Number previous = null;
        for (int attempt = 0; attempt < 5; attempt++) {
            UUID quotationId = reservation(reservationId, actor, false).getQuotationId();
            var attemptedNumber = new AtomicReference<>(previous);
            try {
                return createAttempt.execute(status -> insert(request, actor, quotationId, attemptedNumber));
            } catch (RuntimeException exception) {
                String constraint = uniqueConstraint(exception);
                if ("sales_contracts_vin_key".equals(constraint) || "uq_sales_contracts_active_vin".equals(constraint)) {
                    throw new ContractException(409, "CONTRACT_VIN_ALREADY_USED");
                }
                if (!"sales_contracts_contract_number_key".equals(constraint)) throw exception;
                previous = attemptedNumber.get();
            }
        }
        throw new ContractException(503, "CONTRACT_NUMBER_GENERATION_FAILED");
    }

    private ContractResponse insert(CreateContractRequest request, CurrentActor actor, UUID quotationId,
            AtomicReference<ContractNumberGenerator.Number> attemptedNumber) {
        SalesQuotation quotation = quotationId == null ? null : quotations.lockById(quotationId)
                .orElseThrow(() -> new ContractException(404, "QUOTATION_NOT_FOUND"));
        VinReservation reservation = reservation(request.getReservationId(), actor, true);
        if (!Objects.equals(quotationId, reservation.getQuotationId())) {
            throw new ContractException(422, "RESERVATION_WITHOUT_QUOTATION");
        }
        if (contracts.existsByReservationId(reservation.getId())) {
            throw new ContractException(409, "CONTRACT_ALREADY_EXISTS_FOR_RESERVATION");
        }
        if (contracts.existsByVinAndContractStatusNot(reservation.getVin(), ContractStatus.CANCELLED)) {
            throw new ContractException(409, "CONTRACT_VIN_ALREADY_USED");
        }
        OffsetDateTime now = databaseTime();
        requireActiveReservation(reservation, now);
        if (quotation == null) throw new ContractException(422, "RESERVATION_WITHOUT_QUOTATION");
        if (quotation.getApprovalStatus() != QuotationApprovalStatus.APPROVED) {
            throw new ContractException(422, "QUOTATION_NOT_APPROVED", Map.of("status", quotation.getApprovalStatus().name()));
        }
        requireUnexpiredQuotation(quotation, now);
        if (!quotation.getLeadId().equals(reservation.getLeadId())) {
            throw new ContractException(422, "LEAD_NOT_ELIGIBLE_FOR_CONTRACT");
        }
        Lead lead = leads.findById(reservation.getLeadId()).orElseThrow(LeadNotFoundException::new);
        if (lead.getAssignedSalesStaffId() == null) {
            throw new ContractException(422, "LEAD_UNASSIGNED");
        }
        if (lead.getStatus() == LeadStatus.WON || lead.getStatus() == LeadStatus.LOST) {
            throw new ContractException(422, "LEAD_NOT_ELIGIBLE_FOR_CONTRACT");
        }
        if (lead.getCustomerId() == null) throw new ContractException(422, "LEAD_WITHOUT_CUSTOMER");

        var total = pricing.fromQuotation(quotation);
        int year = now.getYear();
        var previous = attemptedNumber.get();
        var number = numbers.next(year, previous != null && previous.year() == year ? previous.suffix() : 0);
        attemptedNumber.set(number);
        now = databaseTime();
        requireActiveReservation(reservation, now);
        requireUnexpiredQuotation(quotation, now);
        SalesContract draft = new SalesContract(number.value(), reservation, lead.getCustomerId(), request.getPaymentMethodExpected(), total);
        draft.setPrintSupplement(request.getPrintSupplement());
        SalesContract contract = contracts.saveAndFlush(draft);
        List<SalesContractItem> snapshot = ContractItemSnapshotPolicy.createSnapshot(
                contract.getId(), quotation, contract.getTotalPrice());
        items.saveAllAndFlush(snapshot);
        jdbc.update("""
                INSERT INTO public.sales_contract_workflow_events
                    (contract_id, action, previous_status, next_status, actor_id, note)
                VALUES (?, 'CONTRACT_CREATED', 'DRAFT', 'DRAFT', ?, 'Lưu hợp đồng nháp')
                """, contract.getId(), actor.userId());
        entityManager.refresh(contract);
        return detail(contract);
    }

    private VinReservation reservation(UUID id, CurrentActor actor, boolean lock) {
        var result = staffOnly(actor)
                ? (lock ? reservations.lockByIdAndOwner(id, actor.userId()) : reservations.findByIdAndSalesStaffId(id, actor.userId()))
                : (lock ? reservations.lockById(id) : reservations.findById(id));
        return result.orElseThrow(() -> new ContractException(404, "RESERVATION_NOT_FOUND"));
    }

    private static void requireActiveReservation(VinReservation reservation, OffsetDateTime now) {
        if (!reservation.getStatus().isActive() || !reservation.getExpiresAt().isAfter(now)) {
            throw new ContractException(422, "RESERVATION_NOT_ELIGIBLE_FOR_CONTRACT",
                    Map.of("status", reservation.getStatus().name()));
        }
    }

    private static void requireUnexpiredQuotation(SalesQuotation quotation, OffsetDateTime now) {
        if (quotation.getValidUntil() != null && !quotation.getValidUntil().isAfter(now)) {
            throw new ContractException(422, "QUOTATION_EXPIRED");
        }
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
        if (contract.getContractStatus() != ContractStatus.DRAFT
                || (contract.getWorkflowStatus() != ContractWorkflowStatus.DRAFT
                        && contract.getWorkflowStatus() != ContractWorkflowStatus.CHANGES_REQUESTED)) {
            throw new ContractException(422, "CONTRACT_NOT_EDITABLE");
        }
        var method = request.getPaymentMethodExpected();
        boolean methodChanged = method != null && method != contract.getPaymentMethodExpected();
        Map<String, String> supplement = contract.getPrintSupplement();
        if (request.getPrintSupplement() != null && !request.getPrintSupplement().isEmpty()) {
            var actor = actors.current();
            if (!actor.roles().contains("SALES_MANAGER") && !contract.getSalesStaffId().equals(actor.userId())) {
                throw new ContractException(404, "CONTRACT_NOT_FOUND");
            }
            supplement = new HashMap<>(supplement == null ? Map.of() : supplement);
            supplement.putAll(request.getPrintSupplement());
        }
        boolean supplementChanged = !Objects.equals(supplement, contract.getPrintSupplement());
        if (methodChanged || supplementChanged) {
            if (contract.getSignedAt() != null) {
                throw new ContractException(422, "CONTRACT_ALREADY_SIGNED");
            }
            if (methodChanged && contract.getPaymentMethodExpected() == ContractPaymentMethod.FINANCING
                    && bankLoanDossiers.existsByContractIdAndStatusNotIn(id,
                            List.of(BankLoanDossierStatus.REJECTED, BankLoanDossierStatus.CANCELLED))) {
                throw new ContractException(422, "LOAN_DOSSIER_EXISTS");
            }
            if (methodChanged) contract.changePaymentMethodExpected(method);
            if (supplementChanged) contract.setPrintSupplement(supplement);
            contracts.flush();
            entityManager.refresh(contract);
        }
        return detail(contract);
    }

    public ContractResponse sign(UUID id) {
        var actor = actors.current();
        if (!actor.roles().contains("SALES_MANAGER")) {
            throw new AccessDeniedException("Contract verification requires SALES_MANAGER");
        }
        try {
            return workflowWrites.execute(status -> signLocked(id, actor));
        } catch (RuntimeException failure) {
            throw translateLockTimeout(failure);
        }
    }

    public CancelContractResponse cancel(UUID id, String reason) {
        var actor = actors.current();
        boolean manager = actor.roles().contains("SALES_MANAGER");
        if (!manager && !actor.roles().contains("CAR_SALES_STAFF")) {
            throw new AccessDeniedException("Contract cancellation requires Sales write permission");
        }
        if (reason == null || reason.isBlank() || reason.strip().length() > 500 || reason.indexOf(0) >= 0) {
            throw new ContractException(400, "CONTRACT_CANCEL_REASON_REQUIRED");
        }
        try {
            return workflowWrites.execute(status -> cancelLocked(id, reason.strip(), actor, manager));
        } catch (RuntimeException failure) {
            throw translateLockTimeout(failure);
        }
    }

    private CancelContractResponse cancelLocked(UUID id, String reason, CurrentActor actor, boolean manager) {
        locks.configureTimeout();
        var contract = (manager ? contracts.lockById(id) : contracts.lockByIdAndOwner(id, actor.userId()))
                .orElseThrow(() -> new ContractException(404, "CONTRACT_NOT_FOUND"));
        if (contract.getContractStatus() == ContractStatus.CANCELLED) {
            throw new ContractException(422, "CONTRACT_CANCELLED");
        }
        if (handovers.lockByContractId(id).filter(row -> row.getStatus() == HandoverStatus.COMPLETED).isPresent()) {
            throw new ContractException(422, "HANDOVER_ALREADY_COMPLETED");
        }
        var workflowStatus = contract.getWorkflowStatus();
        if (contract.getSignedAt() != null || workflowStatus == ContractWorkflowStatus.VERIFIED) {
            throw new ContractException(422, "CONTRACT_ALREADY_SIGNED");
        }
        if (contract.getContractStatus() != ContractStatus.DRAFT || contract.getPaidAmount().signum() > 0
                || Boolean.TRUE.equals(jdbc.queryForObject(HAS_REGISTRATION_EXPENSE_PAYMENTS, Boolean.class, id))) {
            throw new ContractException(422, "CONTRACT_PAYMENT_EXISTS");
        }
        if (bankLoanDossiers.existsByContractIdAndStatusNotIn(id,
                List.of(BankLoanDossierStatus.REJECTED, BankLoanDossierStatus.CANCELLED))) {
            throw new ContractException(422, "LOAN_DOSSIER_EXISTS");
        }
        if (Boolean.TRUE.equals(jdbc.queryForObject(HAS_WORKSHOP_REQUEST, Boolean.class, id))) {
            throw new ContractException(422, "CONTRACT_ACCESSORY_REQUEST_ACTIVE");
        }

        var reservationStatus = cancelLinkedReservation(contract, actor, manager, reason);
        contract.cancel();
        contracts.flush();
        jdbc.update("""
                INSERT INTO public.sales_contract_workflow_events
                    (contract_id, action, previous_status, next_status, actor_id, note)
                VALUES (?, 'CONTRACT_CANCELLED', ?, ?, ?, ?)
                """, id, workflowStatus.name(), workflowStatus.name(), actor.userId(), reason);
        entityManager.refresh(contract);
        return new CancelContractResponse(detail(contract), reservationStatus);
    }

    private VinReservationStatus cancelLinkedReservation(SalesContract contract, CurrentActor actor,
            boolean manager, String reason) {
        if (contract.getReservationId() == null) return null;
        var reservation = reservations.lockById(contract.getReservationId())
                .orElseThrow(() -> new ContractException(422, "CONTRACT_RESERVATION_MISMATCH"));
        var status = reservation.getStatus();
        if (!contract.getVin().equals(reservation.getVin()) || !contract.getLeadId().equals(reservation.getLeadId())
                || status == VinReservationStatus.CONVERTED_CONTRACT) {
            throw new ContractException(422, "CONTRACT_RESERVATION_MISMATCH");
        }
        if (!status.isActive() || (status == VinReservationStatus.LOCKED && !manager)) return status;
        VinReservationPolicy.requireCancellable(status, manager);
        reservation.cancel(reason, manager ? actor.userId() : null);
        return reservation.getStatus();
    }

    private ContractResponse signLocked(UUID id, CurrentActor actor) {
        locks.configureTimeout();
        var contract = (staffOnly(actor) ? contracts.lockByIdAndOwner(id, actor.userId()) : contracts.lockById(id))
                .orElseThrow(() -> new ContractException(404, "CONTRACT_NOT_FOUND"));
        if (contract.getContractStatus() == ContractStatus.CANCELLED) {
            throw new ContractException(422, "CONTRACT_CANCELLED");
        }
        if (contract.getWorkflowStatus() != ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION) {
            throw new ContractException(422, "CONTRACT_NOT_AWAITING_SIGNATURE_VERIFICATION");
        }
        if (contract.getSignedAt() != null) {
            markLeadWon(contract, true);
            return detail(contract);
        }
        Boolean hasPendingDocument = jdbc.queryForObject(
                HAS_PENDING_SIGNED_DOCUMENT, Boolean.class, contract.getId());
        if (!Boolean.TRUE.equals(hasPendingDocument)) {
            throw new ContractException(422, "CONTRACT_SIGNED_DOCUMENT_REQUIRED");
        }
        var handover = handovers.lockByContractId(contract.getId());
        if (handover.filter(row -> row.getStatus() == HandoverStatus.COMPLETED).isPresent()) {
            throw new ContractException(422, "HANDOVER_ALREADY_COMPLETED");
        }
        if (contract.getReservationId() == null) {
            throw new ContractException(422, "DEPOSIT_NOT_CONFIRMED");
        }
        var reservation = reservations.lockById(contract.getReservationId())
                .orElseThrow(() -> new ContractException(422, "DEPOSIT_NOT_CONFIRMED"));
        if (reservation.getStatus() != VinReservationStatus.LOCKED || reservation.getDepositId() == null) {
            throw new ContractException(422, "DEPOSIT_NOT_CONFIRMED");
        }
        if (!contract.getVin().equals(reservation.getVin())
                || !contract.getLeadId().equals(reservation.getLeadId())) {
            throw new ContractException(422, "CONTRACT_RESERVATION_MISMATCH");
        }
        contract.sign(databaseTime());
        var saved = contracts.saveAndFlush(contract);
        entityManager.refresh(saved);
        markLeadWon(contract, false);
        return detail(saved);
    }

    private void markLeadWon(SalesContract contract, boolean signedReplay) {
        Lead lead = leads.lockById(contract.getLeadId()).orElseThrow(LeadNotFoundException::new);
        if (lead.getStatus() == LeadStatus.LOST || (!signedReplay && lead.getStatus() == LeadStatus.WON)) {
            throw new ContractException(422, "LEAD_NOT_ELIGIBLE_FOR_CONTRACT");
        }
        if (lead.getStatus() != LeadStatus.WON) {
            lead.setStatus(LeadStatus.WON);
            leads.saveAndFlush(lead);
        }
    }

    private static RuntimeException translateLockTimeout(RuntimeException failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof LockTimeoutException
                    || cause instanceof PessimisticLockingFailureException
                    || (cause instanceof SQLException sql && "55P03".equals(sql.getSQLState()))) {
                return new ContractException(503, "CONTRACT_LOCK_TIMEOUT");
            }
        }
        return failure;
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

    private OffsetDateTime databaseTime() {
        return jdbc.queryForObject("SELECT clock_timestamp()",
                (row, index) -> row.getObject(1, OffsetDateTime.class)).withOffsetSameInstant(ZoneOffset.UTC);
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
