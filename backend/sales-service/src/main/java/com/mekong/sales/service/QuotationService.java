package com.mekong.sales.service;

import com.mekong.sales.config.QuotationProperties;
import com.mekong.sales.client.VehicleClient;
import jakarta.persistence.EntityManager;
import java.time.temporal.ChronoUnit;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.*;
import com.mekong.sales.mapper.QuotationMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import java.math.BigDecimal;
import java.util.*;
import java.time.*;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@EnableConfigurationProperties(QuotationProperties.class)
public class QuotationService {
    private final QuotationRepository quotations;
    private final LeadRepository leads;
    private final CurrentActorProvider actors;
    private final QuotationMapper mapper;
    private final QuotationPricingPolicy pricing;
    private final Clock clock;
    private final EntityManager entityManager;
    private final ObjectProvider<VehicleClient> vehicles;
    private final QuotationCodeGenerator codes;
    private final TransactionTemplate writes;

    public QuotationService(QuotationRepository quotations, LeadRepository leads, CurrentActorProvider actors,
            QuotationMapper mapper, QuotationPricingPolicy pricing, Clock clock, EntityManager entityManager,
            ObjectProvider<VehicleClient> vehicles, QuotationCodeGenerator codes, PlatformTransactionManager transactions) {
        this.quotations = quotations;
        this.leads = leads;
        this.actors = actors;
        this.mapper = mapper;
        this.pricing = pricing;
        this.clock = clock;
        this.entityManager = entityManager;
        this.vehicles = vehicles;
        this.codes = codes;
        this.writes = new TransactionTemplate(transactions);
        this.writes.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public QuotationResponse create(CreateQuotationRequest request) {
        var actor = actors.current();
        var leadId = request.getLeadId();
        eligibleLead(restricted(actor) ? leads.findByLeadIdAndAssignedSalesStaffId(leadId, actor.userId())
                : leads.findById(leadId));
        validateNewExpiry(request.getValidUntil());
        var amounts = pricing.calculate(request.getBasePrice(), request.getDiscountAmount(),
                request.getRegistrationFeeEstimated(), request.getInsuranceEstimated(), request.getAccessoriesAmount());
        requireVariant(request.getVariantId());
        return writes.execute(transaction -> {
            Lead lead = eligibleLead(restricted(actor) ? leads.lockByIdAndOwner(leadId, actor.userId()) : leads.lockById(leadId));
            var quotation = new SalesQuotation();
            quotation.setLeadId(lead.getLeadId());
            quotation.setSalesStaffId(lead.getAssignedSalesStaffId());
            quotation.setVariantId(request.getVariantId());
            quotation.setQuotationCode(codes.nextCode(now().getYear()));
            validateNewExpiry(request.getValidUntil());
            quotation.setValidUntil(request.getValidUntil());
            quotation.setApprovalStatus(QuotationApprovalStatus.DRAFT);
            apply(quotation, amounts);
            return save(quotation);
        });
    }

    private static Lead eligibleLead(Optional<Lead> result) {
        Lead lead = result.orElseThrow(LeadNotFoundException::new);
        if (lead.getStatus() == LeadStatus.WON || lead.getStatus() == LeadStatus.LOST) {
            throw new QuotationException(422, "LEAD_NOT_ELIGIBLE_FOR_QUOTATION");
        }
        return lead;
    }

    @Transactional(readOnly = true)
    public QuotationResponse get(UUID id) { return mapper.response(find(id, false)); }
    @Transactional(readOnly = true)
    public ApiResponse<List<QuotationResponse>> list(QuotationListRequest request) {
        var actor = actors.current(); UUID owner = restricted(actor) ? actor.userId() : null;
        if (owner != null && request.isStaffProvided()) throw new AccessDeniedException("Staff filter not allowed");
        var page = quotations.findAll(QuotationSpecifications.filter(request, owner), request.pageable());
        return new ApiResponse<>(page.getContent().stream().map(mapper::response).toList(), null,
                new PaginationMeta(page.getNumber()+1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }
    public QuotationResponse patch(UUID id, PatchQuotationRequest request) {
        Integer verifiedVariant = null;
        if (request.hasField("variantId")) {
            SalesQuotation snapshot = find(id, false);
            requireDraft(snapshot);
            if (!request.getVariantId().equals(snapshot.getVariantId())) {
                requireVariant(request.getVariantId());
                verifiedVariant = request.getVariantId();
            }
        }
        Integer checked = verifiedVariant;
        QuotationResponse result = writes.execute(transaction -> patchLocked(id, request, checked));
        if (result != null) return result;

        // The requested variant matched the snapshot but no longer matches the locked row.
        requireVariant(request.getVariantId());
        return writes.execute(transaction -> patchLocked(id, request, request.getVariantId()));
    }

    private QuotationResponse patchLocked(UUID id, PatchQuotationRequest request, Integer verifiedVariant) {
        SalesQuotation quotation = find(id, true);
        requireDraft(quotation);
        Integer variant = request.hasField("variantId") ? request.getVariantId() : quotation.getVariantId();
        boolean variantChanged = !variant.equals(quotation.getVariantId());
        if (variantChanged && !variant.equals(verifiedVariant)) return null;
        var expiry = request.hasField("validUntil") ? request.getValidUntil() : quotation.getValidUntil();
        boolean expiryChanged = !sameInstant(expiry, quotation.getValidUntil());
        if (expiryChanged) validateNewExpiry(expiry);
        BigDecimal base = request.hasField("basePrice") ? request.getBasePrice() : quotation.getBasePrice();
        BigDecimal discount = request.hasField("discountAmount") ? request.getDiscountAmount() : quotation.getDiscountAmount();
        BigDecimal registration = request.hasField("registrationFeeEstimated") ? request.getRegistrationFeeEstimated() : quotation.getRegistrationFeeEstimated();
        BigDecimal insurance = request.hasField("insuranceEstimated") ? request.getInsuranceEstimated() : quotation.getInsuranceEstimated();
        BigDecimal accessories = request.hasField("accessoriesAmount") ? request.getAccessoriesAmount() : quotation.getAccessoriesAmount();
        boolean amountsChanged = base.compareTo(quotation.getBasePrice()) != 0
                || discount.compareTo(quotation.getDiscountAmount()) != 0
                || registration.compareTo(quotation.getRegistrationFeeEstimated()) != 0
                || insurance.compareTo(quotation.getInsuranceEstimated()) != 0
                || accessories.compareTo(quotation.getAccessoriesAmount()) != 0;
        if (!variantChanged && !expiryChanged && !amountsChanged) return mapper.response(quotation);
        if (amountsChanged || variantChanged) {
            apply(quotation, pricing.calculate(base, discount, registration, insurance, accessories));
        }
        quotation.setVariantId(variant);
        quotation.setValidUntil(expiry);
        return save(quotation);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public QuotationResponse submit(UUID id) {
        SalesQuotation quotation = find(id, true);
        boolean requiresApproval = pricing.requiresManagerApproval(quotation.getBasePrice(), quotation.getDiscountAmount());
        QuotationApprovalStatus target = QuotationApprovalPolicy.submit(quotation.getApprovalStatus(), requiresApproval);
        var timestamp = now();
        requireUnexpired(quotation, timestamp);
        eligibleLead(leads.findById(quotation.getLeadId()));
        quotation.setRequiresManagerApproval(requiresApproval);
        quotation.setApprovalStatus(target);
        quotation.setApprovedByManagerId(null);
        quotation.setApprovedAt(target == QuotationApprovalStatus.APPROVED ? timestamp : null);
        return save(quotation);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public QuotationResponse approve(UUID id) {
        return decide(id, QuotationApprovalStatus.APPROVED, null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public QuotationResponse reject(UUID id, String reason) {
        return decide(id, QuotationApprovalStatus.REJECTED, reason.strip());
    }

    private QuotationResponse decide(UUID id, QuotationApprovalStatus target, String reason) {
        SalesQuotation quotation = find(id, true);
        QuotationApprovalPolicy.requirePending(quotation.getApprovalStatus(), target);
        var timestamp = now();
        if (target == QuotationApprovalStatus.APPROVED) requireUnexpired(quotation, timestamp);
        UUID actor = actors.current().userId();
        QuotationApprovalPolicy.requireDifferentActor(quotation.getSalesStaffId(), actor);
        quotation.setApprovalStatus(target);
        if (target == QuotationApprovalStatus.APPROVED) {
            quotation.setApprovedByManagerId(actor);
            quotation.setApprovedAt(timestamp);
        } else {
            quotation.setRejectionReason(reason);
        }
        return save(quotation);
    }

    private QuotationResponse save(SalesQuotation quotation) {
        SalesQuotation saved = quotations.saveAndFlush(quotation);
        entityManager.refresh(saved);
        return mapper.response(saved);
    }

    private static void requireDraft(SalesQuotation quotation) {
        if (quotation.getApprovalStatus() != QuotationApprovalStatus.DRAFT) {
            throw new QuotationException(422, "QUOTATION_NOT_EDITABLE");
        }
    }

    private void validateNewExpiry(OffsetDateTime expiry) {
        if (expiry != null && !expiry.isAfter(now())) throw new QuotationException(422, "VALID_UNTIL_IN_PAST");
    }

    private static void requireUnexpired(SalesQuotation quotation, OffsetDateTime now) {
        var expiry = quotation.getValidUntil();
        if (expiry != null && !expiry.isAfter(now)) throw new QuotationException(422, "QUOTATION_EXPIRED");
    }

    private static boolean sameInstant(OffsetDateTime first, OffsetDateTime second) {
        return first == null ? second == null : second != null && first.isEqual(second);
    }

    private void requireVariant(int id) {
        VehicleClient client = vehicles.getIfAvailable();
        if (client == null) throw new QuotationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        client.findVariantById(id).orElseThrow(() -> new QuotationException(404, "VARIANT_NOT_FOUND"));
    }

    private OffsetDateTime now() {
        return OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }

    private SalesQuotation find(UUID id, boolean lock) {
        var actor = actors.current();
        return (restricted(actor) ? (lock ? quotations.lockByIdAndOwner(id, actor.userId()) : quotations.findByIdAndSalesStaffId(id, actor.userId()))
                : (lock ? quotations.lockById(id) : quotations.findById(id)))
                .orElseThrow(() -> new QuotationException(404, "QUOTATION_NOT_FOUND"));
    }
    private static boolean restricted(CurrentActor actor) { return !actor.roles().contains("SALES_MANAGER") && !actor.roles().contains("GENERAL_MANAGER"); }
    private static void apply(SalesQuotation quotation, QuotationPricingPolicy.Amounts amounts) {
        quotation.setBasePrice(amounts.basePrice()); quotation.setDiscountAmount(amounts.discountAmount());
        quotation.setRegistrationFeeEstimated(amounts.registrationFeeEstimated()); quotation.setInsuranceEstimated(amounts.insuranceEstimated());
        quotation.setAccessoriesAmount(amounts.accessoriesAmount());
        quotation.setTotalAmount(amounts.totalAmount()); quotation.setRequiresManagerApproval(amounts.requiresManagerApproval());
    }
}
