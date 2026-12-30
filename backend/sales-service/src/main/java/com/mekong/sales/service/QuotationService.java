package com.mekong.sales.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.sales.config.QuotationProperties;
import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.client.VehicleVariantInfo;
import jakarta.persistence.EntityManager;
import java.time.temporal.ChronoUnit;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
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
    private final PromotionRepository promotions;
    private final PromotionEligibilityPolicy promotionEligibility;
    private final PromotionPricingPolicy promotionPricing;
    private final ObjectMapper objectMapper;
    private final ObjectProvider<LeadRescoringService> rescorer;

    public QuotationService(QuotationRepository quotations, LeadRepository leads, CurrentActorProvider actors,
            QuotationMapper mapper, QuotationPricingPolicy pricing, Clock clock, EntityManager entityManager,
            ObjectProvider<VehicleClient> vehicles, QuotationCodeGenerator codes, PlatformTransactionManager transactions,
            PromotionRepository promotions, PromotionEligibilityPolicy promotionEligibility,
            PromotionPricingPolicy promotionPricing, ObjectMapper objectMapper) {
        this(quotations, leads, actors, mapper, pricing, clock, entityManager, vehicles, codes, transactions,
                promotions, promotionEligibility, promotionPricing, objectMapper, null);
    }

    @Autowired
    public QuotationService(QuotationRepository quotations, LeadRepository leads, CurrentActorProvider actors,
            QuotationMapper mapper, QuotationPricingPolicy pricing, Clock clock, EntityManager entityManager,
            ObjectProvider<VehicleClient> vehicles, QuotationCodeGenerator codes, PlatformTransactionManager transactions,
            PromotionRepository promotions, PromotionEligibilityPolicy promotionEligibility,
            PromotionPricingPolicy promotionPricing, ObjectMapper objectMapper,
            ObjectProvider<LeadRescoringService> rescorer) {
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
        this.promotions = promotions;
        this.promotionEligibility = promotionEligibility;
        this.promotionPricing = promotionPricing;
        this.objectMapper = objectMapper;
        this.rescorer = rescorer;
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
        QuotationResponse created = writes.execute(transaction -> {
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
        if (rescorer != null) {
            LeadRescoringService service = rescorer.getIfAvailable();
            if (service != null) {
                service.rescore(created.leadId());
            }
        }
        return created;
    }

    private static Lead eligibleLead(Optional<Lead> result) {
        Lead lead = result.orElseThrow(LeadNotFoundException::new);
        if (lead.getAssignedSalesStaffId() == null) {
            throw new QuotationException(422, "LEAD_UNASSIGNED");
        }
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
                if (snapshot.getPromotionSnapshot() != null) {
                    throw new QuotationException(422, "QUOTATION_PROMOTION_LOCKED");
                }
                requireVariant(request.getVariantId());
                verifiedVariant = request.getVariantId();
            }
        }
        Integer checked = verifiedVariant;
        QuotationResponse result = writes.execute(transaction -> patchLocked(id, request, checked));
        if (result != null) return result;

        // The requested variant matched the snapshot but no longer matches the locked row.
        SalesQuotation latest = find(id, false);
        requireDraft(latest);
        if (latest.getPromotionSnapshot() != null) {
            throw new QuotationException(422, "QUOTATION_PROMOTION_LOCKED");
        }
        requireVariant(request.getVariantId());
        return writes.execute(transaction -> patchLocked(id, request, request.getVariantId()));
    }

    private QuotationResponse patchLocked(UUID id, PatchQuotationRequest request, Integer verifiedVariant) {
        SalesQuotation quotation = find(id, true);
        requireDraft(quotation);
        Integer variant = request.hasField("variantId") ? request.getVariantId() : quotation.getVariantId();
        boolean variantChanged = !variant.equals(quotation.getVariantId());
        BigDecimal base = request.hasField("basePrice") ? request.getBasePrice() : quotation.getBasePrice();
        BigDecimal discount = request.hasField("discountAmount") ? request.getDiscountAmount() : quotation.getDiscountAmount();
        if (quotation.getPromotionSnapshot() != null
                && (variantChanged || base.compareTo(quotation.getBasePrice()) != 0 || discount.compareTo(quotation.getDiscountAmount()) != 0)) {
            throw new QuotationException(422, "QUOTATION_PROMOTION_LOCKED");
        }
        if (variantChanged && !variant.equals(verifiedVariant)) return null;
        var expiry = request.hasField("validUntil") ? request.getValidUntil() : quotation.getValidUntil();
        boolean expiryChanged = !sameInstant(expiry, quotation.getValidUntil());
        if (expiryChanged) validateNewExpiry(expiry);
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

    public QuotationResponse applyPromotion(UUID id, UUID promotionId) {
        SalesQuotation precheck = find(id, false);
        requireDraft(precheck);
        requireUnexpired(precheck, now());
        if (isPromotionReplay(precheck, promotionId)) {
            QuotationResponse replayResult = writes.execute(tx -> {
                SalesQuotation locked = find(id, true);
                requireDraft(locked);
                requireUnexpired(locked, now());
                return isPromotionReplay(locked, promotionId) ? mapper.response(locked) : null;
            });
            if (replayResult != null) return replayResult;
        }
        for (int attempt = 0; attempt < 3; attempt++) {
            SalesQuotation snapshot = attempt == 0 ? precheck : find(id, false);
            requireDraft(snapshot);
            requireUnexpired(snapshot, now());
            Integer checkedVariantId = snapshot.getVariantId();
            VehicleVariantInfo variant = requireVariant(checkedVariantId);
            QuotationResponse result = writes.execute(tx -> {
                SalesQuotation locked = find(id, true);
                requireDraft(locked);
                requireUnexpired(locked, now());
                if (isPromotionReplay(locked, promotionId)) {
                    return mapper.response(locked);
                }
                if (locked.getPromotionSnapshot() == null && locked.getDiscountAmount().signum() > 0) {
                    throw new QuotationException(422, "MANUAL_DISCOUNT_PRESENT");
                }
                if (!locked.getVariantId().equals(checkedVariantId)) {
                    return null;
                }
                Promotion promotion = promotions.lockById(promotionId)
                        .orElseThrow(() -> new PromotionException(404, "PROMOTION_NOT_FOUND"));
                OffsetDateTime decisionNow = now();
                var terms = promotionEligibility.validateTerms(promotion.getTerms());
                promotionEligibility.requireEligible(promotion, terms, variant, decisionNow);
                BigDecimal discount = promotionPricing.calculateDiscount(
                        promotion.getDiscountType(), promotion.getDiscountValue(), terms.maxDiscount(), locked.getBasePrice());
                var amounts = pricing.calculate(locked.getBasePrice(), discount, locked.getRegistrationFeeEstimated(),
                        locked.getInsuranceEstimated(), locked.getAccessoriesAmount());
                ObjectNode snapshotNode = buildPromotionSnapshot(promotion, terms.maxDiscount(), variant, locked.getBasePrice(), discount, decisionNow);
                locked.setPromotionId(promotion.getId());
                locked.setPromotionCodeSnapshot(promotion.getPromotionCode());
                locked.setPromotionDiscountAmount(discount);
                locked.setPromotionAppliedAt(decisionNow);
                locked.setPromotionSnapshot(snapshotNode);
                apply(locked, amounts);
                return save(locked);
            });
            if (result != null) return result;
        }
        throw new PromotionException(503, "PROMOTION_CONCURRENT_MODIFICATION");
    }

    public QuotationResponse removePromotion(UUID id) {
        return writes.execute(tx -> {
            SalesQuotation locked = find(id, true);
            requireDraft(locked);
            requireUnexpired(locked, now());
            if (locked.getPromotionSnapshot() == null) {
                return mapper.response(locked);
            }
            locked.setPromotionId(null);
            locked.setPromotionCodeSnapshot(null);
            locked.setPromotionDiscountAmount(new BigDecimal("0.00"));
            locked.setPromotionAppliedAt(null);
            locked.setPromotionSnapshot(null);
            var amounts = pricing.calculate(locked.getBasePrice(), BigDecimal.ZERO,
                    locked.getRegistrationFeeEstimated(), locked.getInsuranceEstimated(), locked.getAccessoriesAmount());
            apply(locked, amounts);
            return save(locked);
        });
    }

    public QuotationResponse submit(UUID id) {
        for (int attempt = 0; attempt < 3; attempt++) {
            SalesQuotation precheck = find(id, false);
            boolean precheckRequiresApproval = pricing.requiresManagerApproval(precheck.getBasePrice(), precheck.getDiscountAmount());
            QuotationApprovalPolicy.submit(precheck.getApprovalStatus(), precheckRequiresApproval);
            VehicleVariantInfo variant = precheck.getPromotionSnapshot() != null
                    ? requireVariant(precheck.getVariantId())
                    : null;
            QuotationResponse result = writes.execute(tx -> {
                SalesQuotation quotation = find(id, true);
                boolean requiresApproval = quotation.getRevisionNote() != null
                        || pricing.requiresManagerApproval(quotation.getBasePrice(), quotation.getDiscountAmount());
                QuotationApprovalStatus target = QuotationApprovalPolicy.submit(quotation.getApprovalStatus(), requiresApproval);
                if (quotation.getPromotionSnapshot() != null) {
                    if (variant == null || !quotation.getVariantId().equals(variant.variantId())) {
                        return null;
                    }
                    UUID promoId = quotation.getPromotionId();
                    if (promoId == null) {
                        throw new PromotionException(422, "PROMOTION_NOT_ACTIVE");
                    }
                    Promotion promotion = promotions.lockById(promoId)
                            .orElseThrow(() -> new PromotionException(422, "PROMOTION_NOT_ACTIVE"));
                    OffsetDateTime decisionNow = now();
                    var terms = promotionEligibility.validateTerms(promotion.getTerms());
                    promotionEligibility.requireEligible(promotion, terms, variant, decisionNow);
                    BigDecimal expectedDiscount = promotionPricing.calculateDiscount(
                            promotion.getDiscountType(), promotion.getDiscountValue(), terms.maxDiscount(), quotation.getBasePrice());
                    verifyPromotionSnapshotMatches(quotation, promotion, expectedDiscount);
                }
                var timestamp = now();
                requireUnexpired(quotation, timestamp);
                eligibleLead(leads.findById(quotation.getLeadId()));
                quotation.setRequiresManagerApproval(requiresApproval);
                quotation.setApprovalStatus(target);
                quotation.setApprovedByManagerId(null);
                quotation.setApprovedAt(target == QuotationApprovalStatus.APPROVED ? timestamp : null);
                return save(quotation);
            });
            if (result != null) return result;
        }
        throw new PromotionException(503, "PROMOTION_CONCURRENT_MODIFICATION");
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public QuotationResponse approve(UUID id) {
        return decide(id, QuotationApprovalStatus.APPROVED, null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public QuotationResponse reject(UUID id, String reason) {
        return decide(id, QuotationApprovalStatus.REJECTED, reason.strip());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public QuotationResponse requestChanges(UUID id, String reason) {
        var actor = actors.current();
        if (!actor.roles().contains("SALES_MANAGER")) {
            throw new AccessDeniedException("Quotation revision requires SALES_MANAGER");
        }
        if (reason == null || reason.isBlank() || reason.strip().length() > 500 || reason.indexOf(0) >= 0) {
            throw new QuotationException(400, "QUOTATION_REVISION_NOTE_REQUIRED");
        }
        var quotation = find(id, true);
        QuotationApprovalPolicy.decide(quotation.getApprovalStatus(), QuotationApprovalStatus.DRAFT,
                quotation.getSalesStaffId(), actor.userId());
        quotation.setApprovalStatus(QuotationApprovalStatus.DRAFT);
        quotation.setRevisionNote(reason.strip());
        quotation.setRequiresManagerApproval(true);
        quotation.setApprovedByManagerId(null);
        quotation.setApprovedAt(null);
        return save(quotation);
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

    private VehicleVariantInfo requireVariant(int id) {
        VehicleClient client = vehicles.getIfAvailable();
        if (client == null) throw new QuotationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        return client.findVariantById(id).orElseThrow(() -> new QuotationException(404, "VARIANT_NOT_FOUND"));
    }

    private static boolean isPromotionReplay(SalesQuotation quotation, UUID requestedPromotionId) {
        JsonNode snap = quotation.getPromotionSnapshot();
        if (snap == null || !snap.hasNonNull("promotionId")) return false;
        return requestedPromotionId.toString().equals(snap.get("promotionId").asText());
    }

    private ObjectNode buildPromotionSnapshot(Promotion promotion, BigDecimal maxDiscount, VehicleVariantInfo variant,
            BigDecimal basePrice, BigDecimal discountAmount, OffsetDateTime appliedAt) {
        ObjectNode node = objectMapper.createObjectNode();
        node.put("schemaVersion", 1);
        node.put("promotionId", promotion.getId().toString());
        node.put("promotionCode", promotion.getPromotionCode());
        node.put("promotionName", promotion.getPromotionName());
        node.put("discountType", promotion.getDiscountType().name());
        node.put("discountValue", promotion.getDiscountValue().setScale(2));
        if (maxDiscount != null) {
            node.put("maxDiscount", maxDiscount.setScale(2));
        } else {
            node.putNull("maxDiscount");
        }
        node.set("termsApplied", promotion.getTerms());
        node.put("variantId", variant.variantId());
        node.put("modelCode", variant.modelCode());
        node.put("basePrice", basePrice.setScale(2));
        node.put("discountAmount", discountAmount.setScale(2));
        node.put("appliedAt", appliedAt.toString());
        return node;
    }

    private static void verifyPromotionSnapshotMatches(SalesQuotation quotation, Promotion promotion, BigDecimal expectedDiscount) {
        JsonNode snap = quotation.getPromotionSnapshot();
        if (quotation.getPromotionDiscountAmount() == null
                || quotation.getPromotionDiscountAmount().compareTo(expectedDiscount) != 0
                || quotation.getDiscountAmount().compareTo(expectedDiscount) != 0
                || !Objects.equals(quotation.getPromotionCodeSnapshot(), promotion.getPromotionCode())
                || snap == null
                || !promotion.getDiscountType().name().equals(snap.path("discountType").asText())
                || promotion.getDiscountValue().compareTo(snap.path("discountValue").decimalValue()) != 0
                || !Objects.equals(promotion.getTerms(), snap.get("termsApplied"))) {
            throw new PromotionException(422, "PROMOTION_SNAPSHOT_MISMATCH");
        }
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
        quotation.setTotalAmount(amounts.totalAmount());
        quotation.setRequiresManagerApproval(quotation.getRevisionNote() != null || amounts.requiresManagerApproval());
    }
}
