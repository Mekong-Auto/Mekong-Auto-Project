package com.mekong.sales.service;

import com.mekong.sales.dto.request.BankLoanDossierListRequest;
import com.mekong.sales.dto.request.BankLoanDossierStatusRequest;
import com.mekong.sales.dto.request.CreateBankLoanDossierRequest;
import com.mekong.sales.dto.request.PatchBankLoanDossierRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.BankLoanDossierResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.entity.BankLoanDossier;
import com.mekong.sales.entity.BankLoanDossierStatus;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.exception.BankLoanDossierException;
import com.mekong.sales.mapper.BankLoanDossierMapper;
import com.mekong.sales.repository.BankLoanDossierRepository;
import com.mekong.sales.repository.BankLoanDossierSpecifications;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BankLoanDossierService {
    private static final BigDecimal MAX_AMOUNT = new BigDecimal("9999999999999.99");
    private static final int BANK_NAME_MAX_LENGTH = 160;
    private static final int APPLICATION_REFERENCE_MAX_LENGTH = 120;
    private final BankLoanDossierRepository dossiers;
    private final ContractRepository contracts;
    private final CurrentActorProvider actors;
    private final BankLoanDossierMapper mapper;
    private final EntityManager entityManager;

    public BankLoanDossierService(BankLoanDossierRepository dossiers, ContractRepository contracts,
            CurrentActorProvider actors, BankLoanDossierMapper mapper, EntityManager entityManager) {
        this.dossiers = dossiers;
        this.contracts = contracts;
        this.actors = actors;
        this.mapper = mapper;
        this.entityManager = entityManager;
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<BankLoanDossierResponse>> list(BankLoanDossierListRequest request) {
        CurrentActor actor = actors.current();
        UUID owner = staffOnly(actor) ? actor.userId() : null;
        if (owner != null && request.isStaffFilterProvided()) throw new AccessDeniedException("Staff filter not allowed");
        var page = dossiers.findAll(BankLoanDossierSpecifications.filter(request, owner), request.pageable());
        return new ApiResponse<>(page.getContent().stream().map(mapper::response).toList(), null,
                new PaginationMeta(page.getNumber() + 1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }

    @Transactional(readOnly = true)
    public BankLoanDossierResponse get(UUID id) {
        BankLoanDossier dossier = dossiers.findById(id).orElseThrow(BankLoanDossierService::notFound);
        CurrentActor actor = actors.current();
        if (staffOnly(actor)) {
            contracts.findByIdAndSalesStaffId(dossier.getContractId(), actor.userId())
                    .orElseThrow(BankLoanDossierService::notFound);
        }
        return mapper.response(dossier);
    }

    @Transactional(readOnly = true)
    public BankLoanDossierResponse byContract(UUID contractId) {
        findContract(contractId, false);
        return dossiers.findByContractId(contractId).map(mapper::response)
                .orElseThrow(BankLoanDossierService::notFound);
    }

    @Transactional
    public BankLoanDossierResponse create(UUID contractId, CreateBankLoanDossierRequest request) {
        SalesContract contract = findContract(contractId, true);
        requireFinancing(contract);
        if (dossiers.findByContractId(contractId).isPresent()) {
            throw new BankLoanDossierException(409, "BANK_LOAN_DOSSIER_ALREADY_EXISTS");
        }
        validateDossierText(request.getBankName(), request.getApplicationReference(), request.getGuaranteeLetterUrl(),
                request.getNotes());
        BigDecimal requested = validateRequestedAmount(request.getLoanAmountRequested(), contract.getTotalPrice());
        BigDecimal rate = rate(request.getInterestRateAnnual());
        validateTerm(request.getLoanTermMonths());
        BankLoanDossier dossier = new BankLoanDossier(contractId, request.getBankName(), request.getApplicationReference(),
                requested, rate, request.getLoanTermMonths(),
                request.getGuaranteeLetterUrl(), actors.current().userId(), request.getNotes());
        return save(dossier);
    }

    @Transactional
    public BankLoanDossierResponse patch(UUID contractId, PatchBankLoanDossierRequest request) {
        SalesContract contract = findContract(contractId, true);
        requireFinancing(contract);
        BankLoanDossier dossier = dossiers.lockByContractId(contractId)
                .orElseThrow(BankLoanDossierService::notFound);
        if (!editable(dossier.getStatus(), request)) throw new BankLoanDossierException(422, "BANK_LOAN_DOSSIER_LOCKED");
        String bankName = request.has("bankName") ? request.getBankName() : dossier.getBankName();
        String applicationReference = request.has("applicationReference") ? request.getApplicationReference() : dossier.getApplicationReference();
        BigDecimal requested = validateRequestedAmount(
                request.has("loanAmountRequested") ? request.getLoanAmountRequested() : dossier.getLoanAmountRequested(),
                contract.getTotalPrice());
        BigDecimal rate = rate(request.has("interestRateAnnual") ? request.getInterestRateAnnual() : dossier.getInterestRateAnnual());
        Integer term = request.has("loanTermMonths") ? request.getLoanTermMonths() : dossier.getLoanTermMonths();
        String guarantee = request.has("guaranteeLetterUrl") ? request.getGuaranteeLetterUrl() : dossier.getGuaranteeLetterUrl();
        String notes = request.has("notes") ? request.getNotes() : dossier.getNotes();
        validateDossierText(bankName, applicationReference, guarantee, notes);
        validateTerm(term);
        boolean changed = !Objects.equals(bankName, dossier.getBankName())
                || !Objects.equals(applicationReference, dossier.getApplicationReference())
                || !same(requested, dossier.getLoanAmountRequested()) || !same(rate, dossier.getInterestRateAnnual())
                || !Objects.equals(term, dossier.getLoanTermMonths())
                || !Objects.equals(guarantee, dossier.getGuaranteeLetterUrl())
                || !Objects.equals(notes, dossier.getNotes());
        if (!changed) return mapper.response(dossier);
        dossier.setBankName(bankName);
        dossier.setApplicationReference(applicationReference);
        dossier.setLoanAmountRequested(requested);
        dossier.setInterestRateAnnual(rate);
        dossier.setLoanTermMonths(term);
        dossier.setGuaranteeLetterUrl(guarantee);
        dossier.setNotes(notes);
        dossier.setUpdatedBy(actors.current().userId());
        return save(dossier);
    }

    @Transactional
    public BankLoanDossierResponse status(UUID contractId, BankLoanDossierStatusRequest request) {
        SalesContract contract = findContract(contractId, true);
        requireFinancing(contract);
        BankLoanDossier dossier = dossiers.lockByContractId(contractId)
                .orElseThrow(BankLoanDossierService::notFound);
        BankLoanDossierStatus target = parseStatus(request.getStatus());
        CurrentActor actor = actors.current();
        if (target != BankLoanDossierStatus.SUBMITTED) requireManager(actor);
        if (target != BankLoanDossierStatus.APPROVED && request.hasApprovalFields()
                || target != BankLoanDossierStatus.REJECTED && request.hasReason()) {
            throw new BankLoanDossierException(400, "INVALID_REQUEST");
        }
        if (target == BankLoanDossierStatus.SUBMITTED) {
            requireStaffOrManager(actor);
            requireTransition(dossier, BankLoanDossierStatus.PREPARING, target);
        } else if (target == BankLoanDossierStatus.UNDER_REVIEW) {
            requireTransition(dossier, BankLoanDossierStatus.SUBMITTED, target);
        } else if (target == BankLoanDossierStatus.APPROVED) {
            requireTransition(dossier, BankLoanDossierStatus.UNDER_REVIEW, target);
            applyApproval(dossier, contract, request);
        } else if (target == BankLoanDossierStatus.REJECTED) {
            requireTransition(dossier, BankLoanDossierStatus.UNDER_REVIEW, target);
            String reason = request.getReason();
            if (reason == null || reason.isBlank() || reason.indexOf(0) >= 0) {
                throw new BankLoanDossierException(400, "INVALID_REQUEST");
            }
            String existingNotes = dossier.getNotes();
            String prefix = existingNotes == null || existingNotes.isEmpty() ? "" : existingNotes + "\n";
            dossier.setNotes(prefix + "REJECTED: " + reason);
        } else if (target == BankLoanDossierStatus.CANCELLED) {
            if (dossier.getStatus() != BankLoanDossierStatus.PREPARING && dossier.getStatus() != BankLoanDossierStatus.SUBMITTED) {
                throw new BankLoanDossierException(422, "BANK_LOAN_DOSSIER_STATUS_TRANSITION_INVALID");
            }
        } else {
            throw new BankLoanDossierException(403, "BANK_LOAN_DOSSIER_STATUS_NOT_WRITABLE");
        }
        dossier.setStatus(target);
        dossier.setUpdatedBy(actor.userId());
        return save(dossier);
    }

    private BankLoanDossierResponse save(BankLoanDossier dossier) {
        BankLoanDossier saved = dossiers.saveAndFlush(dossier);
        entityManager.refresh(saved);
        return mapper.response(saved);
    }

    private static BankLoanDossierException notFound() {
        return new BankLoanDossierException(404, "BANK_LOAN_DOSSIER_NOT_FOUND");
    }

    private SalesContract findContract(UUID id, boolean lock) {
        CurrentActor actor = actors.current();
        var result = staffOnly(actor)
                ? (lock ? contracts.lockByIdAndOwner(id, actor.userId()) : contracts.findByIdAndSalesStaffId(id, actor.userId()))
                : (lock ? contracts.lockById(id) : contracts.findById(id));
        return result.orElseThrow(() -> new BankLoanDossierException(404, "CONTRACT_NOT_FOUND"));
    }

    private static void applyApproval(BankLoanDossier dossier, SalesContract contract, BankLoanDossierStatusRequest request) {
        BigDecimal approved = money(request.getLoanAmountApproved());
        validateRequestedAmount(dossier.getLoanAmountRequested(), contract.getTotalPrice());
        if (approved.signum() <= 0 || approved.compareTo(dossier.getLoanAmountRequested()) > 0) {
            throw new BankLoanDossierException(422, "LOAN_APPROVED_AMOUNT_INVALID");
        }
        BigDecimal interestRate = rate(request.hasInterestRateAnnual()
                ? request.getInterestRateAnnual() : dossier.getInterestRateAnnual());
        Integer term = request.hasLoanTermMonths() ? request.getLoanTermMonths() : dossier.getLoanTermMonths();
        if (interestRate == null || term == null || term <= 0) {
            throw new BankLoanDossierException(422, "LOAN_APPROVAL_DETAILS_REQUIRED");
        }
        dossier.setLoanAmountApproved(approved);
        dossier.setInterestRateAnnual(interestRate);
        dossier.setLoanTermMonths(term);
    }

    private static void requireFinancing(SalesContract contract) {
        if (contract.getPaymentMethodExpected() != ContractPaymentMethod.FINANCING) {
            throw new BankLoanDossierException(422, "LOAN_NOT_APPLICABLE_FOR_PAYMENT_METHOD");
        }
    }

    private static BigDecimal validateRequestedAmount(BigDecimal requested, BigDecimal totalPrice) {
        BigDecimal value = money(requested);
        if (value.signum() <= 0) throw new BankLoanDossierException(422, "LOAN_AMOUNT_INVALID");
        if (value.compareTo(totalPrice) > 0) throw new BankLoanDossierException(422, "LOAN_AMOUNT_EXCEEDS_CONTRACT");
        return value;
    }

    private static void validateDossierText(String bankName, String applicationReference,
            String guaranteeLetterUrl, String notes) {
        if (bankName == null || bankName.isBlank() || bankName.codePointCount(0, bankName.length()) > BANK_NAME_MAX_LENGTH
                || (applicationReference != null && applicationReference.codePointCount(0, applicationReference.length())
                        > APPLICATION_REFERENCE_MAX_LENGTH)
                || containsNul(bankName) || containsNul(applicationReference) || containsNul(guaranteeLetterUrl)
                || containsNul(notes)) {
            throw new BankLoanDossierException(400, "INVALID_REQUEST");
        }
    }

    private static boolean containsNul(String value) {
        return value != null && value.indexOf(0) >= 0;
    }

    private static BigDecimal rate(BigDecimal value) {
        if (value == null) return null;
        if (value.signum() < 0 || value.compareTo(BigDecimal.valueOf(100)) > 0) {
            throw new BankLoanDossierException(422, "LOAN_INTEREST_RATE_OUT_OF_RANGE");
        }
        return money(value);
    }

    private static void validateTerm(Integer term) {
        if (term != null && term <= 0) throw new BankLoanDossierException(400, "INVALID_REQUEST");
    }

    private static BigDecimal money(BigDecimal value) {
        if (value == null) throw new BankLoanDossierException(400, "INVALID_REQUEST");
        BigDecimal normalized = value.stripTrailingZeros();
        if (normalized.scale() > 2 || normalized.signum() < 0 || normalized.compareTo(MAX_AMOUNT) > 0) {
            throw new BankLoanDossierException(normalized.compareTo(MAX_AMOUNT) > 0 ? 422 : 400,
                    normalized.compareTo(MAX_AMOUNT) > 0 ? "LOAN_AMOUNT_OUT_OF_RANGE" : "INVALID_REQUEST");
        }
        return normalized.setScale(2);
    }

    private static boolean same(BigDecimal left, BigDecimal right) { return left == null ? right == null : right != null && left.compareTo(right) == 0; }
    private static boolean editable(BankLoanDossierStatus status, PatchBankLoanDossierRequest request) {
        if (status == BankLoanDossierStatus.PREPARING) return true;
        return status == BankLoanDossierStatus.SUBMITTED
                && !request.has("bankName") && !request.has("applicationReference")
                && !request.has("loanAmountRequested") && !request.has("interestRateAnnual")
                && !request.has("loanTermMonths");
    }
    private static void requireManager(CurrentActor actor) { if (!actor.roles().contains("SALES_MANAGER")) throw new AccessDeniedException("Manager required"); }
    private static void requireStaffOrManager(CurrentActor actor) { if (!actor.roles().contains("CAR_SALES_STAFF") && !actor.roles().contains("SALES_MANAGER")) throw new AccessDeniedException("Sales role required"); }
    private static void requireTransition(BankLoanDossier dossier, BankLoanDossierStatus from, BankLoanDossierStatus to) { if (dossier.getStatus() != from) throw new BankLoanDossierException(422, "BANK_LOAN_DOSSIER_STATUS_TRANSITION_INVALID", Map.of("from", from.name(), "to", to.name())); }
    private static BankLoanDossierStatus parseStatus(String value) { try { return BankLoanDossierStatus.valueOf(value); } catch (Exception exception) { throw new BankLoanDossierException(400, "INVALID_REQUEST"); } }
    private static boolean staffOnly(CurrentActor actor) { return !actor.roles().contains("SALES_MANAGER") && !actor.roles().contains("GENERAL_MANAGER") && !actor.roles().contains("FINANCE_CASHIER"); }
}
