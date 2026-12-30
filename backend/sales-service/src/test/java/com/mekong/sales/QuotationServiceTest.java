package com.mekong.sales;

import com.mekong.sales.config.QuotationProperties;
import com.mekong.sales.dto.request.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.*;
import com.mekong.sales.mapper.QuotationMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import com.mekong.sales.service.*;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.any;

class QuotationServiceTest {
    private final QuotationRepository quotations=mock(QuotationRepository.class);
    private final LeadRepository leads=mock(LeadRepository.class);
    private final CurrentActorProvider actors=mock(CurrentActorProvider.class);
    private final QuotationPricingPolicy pricing=new QuotationPricingPolicy(new QuotationProperties(new BigDecimal("5")));
    private final java.time.Clock clock=java.time.Clock.fixed(java.time.Instant.parse("2026-11-21T00:00:00.123456Z"),java.time.ZoneOffset.UTC);
    private final jakarta.persistence.EntityManager entityManager=mock(jakarta.persistence.EntityManager.class);
    private final com.mekong.sales.client.VehicleClient vehicle = mock(com.mekong.sales.client.VehicleClient.class);
    @SuppressWarnings("unchecked")
    private final org.springframework.beans.factory.ObjectProvider<com.mekong.sales.client.VehicleClient> vehicles =
            mock(org.springframework.beans.factory.ObjectProvider.class);
    private final QuotationCodeGenerator codes = mock(QuotationCodeGenerator.class);
    private final org.springframework.transaction.PlatformTransactionManager transactions =
            mock(org.springframework.transaction.PlatformTransactionManager.class);
    private final PromotionRepository promotions = mock(PromotionRepository.class);
    private final PromotionEligibilityPolicy promotionEligibility = new PromotionEligibilityPolicy();
    private final PromotionPricingPolicy promotionPricing = new PromotionPricingPolicy();
    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper = new com.fasterxml.jackson.databind.ObjectMapper();
    private final QuotationService service=new QuotationService(quotations,leads,actors,new QuotationMapper(),pricing,clock,entityManager,vehicles,codes,transactions,promotions,promotionEligibility,promotionPricing,objectMapper);
    private final UUID owner=UUID.randomUUID(),leadId=UUID.randomUUID(),id=UUID.randomUUID();
    private SalesQuotation quotation; private Lead lead;
    @BeforeEach void setup() {
        when(actors.current()).thenReturn(new CurrentActor(owner,Set.of("CAR_SALES_STAFF")));
        lead=new Lead();lead.setStatus(LeadStatus.NEW);lead.setAssignedSalesStaffId(owner);
        org.springframework.test.util.ReflectionTestUtils.setField(lead,"leadId",leadId);
        when(leads.findById(leadId)).thenReturn(Optional.of(lead));
        when(leads.findByLeadIdAndAssignedSalesStaffId(leadId, owner)).thenReturn(Optional.of(lead));
        when(vehicles.getIfAvailable()).thenReturn(vehicle);
        when(vehicle.findVariantById(1)).thenReturn(Optional.of(new com.mekong.sales.client.VehicleVariantInfo(
                1, 1, "Variant", "Model", "COROLLA-CROSS", new BigDecimal("999.00"))));
        when(codes.nextCode(2026)).thenReturn("BG-2026-0202");
        when(transactions.getTransaction(any())).thenAnswer(call -> new org.springframework.transaction.support.SimpleTransactionStatus());
        doAnswer(call -> {
            org.springframework.test.util.ReflectionTestUtils.setField(call.getArgument(0, SalesQuotation.class), "updatedAt",
                    java.time.OffsetDateTime.now(clock));
            return null;
        }).when(entityManager).refresh(any());
        when(leads.lockByIdAndOwner(leadId,owner)).thenReturn(Optional.of(lead));
        quotation=new SalesQuotation();quotation.setLeadId(leadId);quotation.setSalesStaffId(owner);quotation.setVariantId(1);
        quotation.setBasePrice(new BigDecimal("100.00"));quotation.setDiscountAmount(new BigDecimal("5.00"));
        quotation.setRegistrationFeeEstimated(new BigDecimal("0.00"));quotation.setInsuranceEstimated(new BigDecimal("0.00"));
        quotation.setTotalAmount(new BigDecimal("95.00"));quotation.setApprovalStatus(QuotationApprovalStatus.DRAFT);
        var initial=java.time.OffsetDateTime.parse("2026-01-01T00:00:00Z");
        org.springframework.test.util.ReflectionTestUtils.setField(quotation,"createdAt",initial);
        org.springframework.test.util.ReflectionTestUtils.setField(quotation,"updatedAt",initial);
        when(quotations.lockByIdAndOwner(id,owner)).thenReturn(Optional.of(quotation));
        when(quotations.findByIdAndSalesStaffId(id,owner)).thenReturn(Optional.of(quotation));
        when(quotations.saveAndFlush(any())).thenAnswer(i->i.getArgument(0));
    }
    private CreateQuotationRequest request() throws Exception {
        return new com.fasterxml.jackson.databind.ObjectMapper().readValue("{\"leadId\":\""+leadId+"\",\"variantId\":1,\"basePrice\":100}",CreateQuotationRequest.class);
    }
    @Test void createLocksOwnedLeadAndDefaultsToDraftZeroAndSnapshotOwner() throws Exception {
        var result=service.create(request());assertThat(result.salesStaffId()).isEqualTo(owner);
        assertThat(result.approvalStatus()).isEqualTo(QuotationApprovalStatus.DRAFT);assertThat(result.totalAmount()).isEqualTo(new BigDecimal("100.00"));
        assertThat(result.discountAmount()).isEqualTo(new BigDecimal("0.00"));verify(leads).lockByIdAndOwner(leadId,owner);
        assertThat(result.quotationCode()).isEqualTo("BG-2026-0202");
        var order = inOrder(vehicle, transactions, leads, codes, quotations, entityManager);
        order.verify(vehicle).findVariantById(1);
        order.verify(transactions).getTransaction(any());
        order.verify(leads).lockByIdAndOwner(leadId, owner);
        order.verify(codes).nextCode(2026);
        order.verify(quotations).saveAndFlush(any());
        order.verify(entityManager).refresh(any());
        verify(leads,never()).save(any());
    }

    @Test void createAndPatchKeepExpandedVariant32WithoutRemappingOrChangingMoney() throws Exception {
        var veloz = new com.mekong.sales.client.VehicleVariantInfo(32, 8,
                "Veloz Cross CVT - Bạc Ánh Tím", "Toyota Veloz Cross", "VELOZ-CROSS",
                new BigDecimal("638000000.00"));
        when(vehicle.findVariantById(32)).thenReturn(Optional.of(veloz));
        lead.setInterestedModelId(8);
        var request = objectMapper.readValue("{\"leadId\":\"" + leadId
                + "\",\"variantId\":32,\"basePrice\":638000000.00}", CreateQuotationRequest.class);

        var created = service.create(request);

        assertThat(created.variantId()).isEqualTo(32);
        assertThat(created.basePrice()).isEqualTo(new BigDecimal("638000000.00"));
        assertThat(created.totalAmount()).isEqualTo(new BigDecimal("638000000.00"));
        var saved = org.mockito.ArgumentCaptor.forClass(SalesQuotation.class);
        verify(quotations).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getVariantId()).isEqualTo(32);
        assertThat(saved.getValue().getLeadId()).isEqualTo(leadId);
        verify(leads).lockByIdAndOwner(leadId, owner);

        clearInvocations(quotations, vehicle);
        var patch = objectMapper.readValue("{\"variantId\":32,\"basePrice\":638000000.00}", PatchQuotationRequest.class);
        var patched = service.patch(id, patch);
        assertThat(patched.variantId()).isEqualTo(32);
        assertThat(quotation.getVariantId()).isEqualTo(32);
        assertThat(patched.totalAmount()).isEqualTo(new BigDecimal("637999995.00"));
        verify(vehicle).findVariantById(32);
        verify(quotations).saveAndFlush(quotation);
        verify(quotations, never()).lockById(any());
    }

    @Test void expandedCatalogLookupFailureDoesNotSaveOrRemapToLegacyVariant() throws Exception {
        when(vehicle.findVariantById(32)).thenReturn(Optional.empty());
        var request = objectMapper.readValue("{\"leadId\":\"" + leadId
                + "\",\"variantId\":32,\"basePrice\":638000000.00}", CreateQuotationRequest.class);
        assertThatThrownBy(() -> service.create(request))
                .isInstanceOfSatisfying(QuotationException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(404);
                    assertThat(e.getCode()).isEqualTo("VARIANT_NOT_FOUND");
                });
        verify(vehicle).findVariantById(32);
        verify(vehicle, never()).findVariantById(1);
        verifyNoInteractions(transactions);
        verify(quotations, never()).saveAndFlush(any());
    }

    @Test void expandedVariantPromotionUsesVehicleModelCodeAndReplayKeepsTheSnapshot() {
        UUID promoId = UUID.randomUUID();
        quotation.setVariantId(32);
        quotation.setBasePrice(new BigDecimal("638000000.00"));
        quotation.setDiscountAmount(new BigDecimal("0.00"));
        quotation.setTotalAmount(new BigDecimal("638000000.00"));
        when(vehicle.findVariantById(32)).thenReturn(Optional.of(new com.mekong.sales.client.VehicleVariantInfo(
                32, 8, "Veloz Cross CVT - Bạc Ánh Tím", "Toyota Veloz Cross", "VELOZ-CROSS",
                new BigDecimal("638000000.00"))));
        Promotion promotion = activePromotion(promoId, "VELOZ-32", new BigDecimal("10000000.00"));
        var terms = (com.fasterxml.jackson.databind.node.ObjectNode) promotion.getTerms();
        terms.putArray("applicable_variants").add(32);
        terms.putArray("applicable_models").add("VELOZ-CROSS");
        when(promotions.lockById(promoId)).thenReturn(Optional.of(promotion));

        var applied = service.applyPromotion(id, promoId);

        assertThat(applied.variantId()).isEqualTo(32);
        assertThat(applied.promotionSnapshot().path("variantId").asInt()).isEqualTo(32);
        assertThat(applied.promotionSnapshot().path("modelCode").asText()).isEqualTo("VELOZ-CROSS");
        assertThat(applied.promotionSnapshot().path("basePrice").decimalValue()).isEqualByComparingTo("638000000.00");
        assertThat(applied.discountAmount()).isEqualTo(new BigDecimal("10000000.00"));
        assertThat(applied.totalAmount()).isEqualTo(new BigDecimal("628000000.00"));
        assertThat(applied.promotionSnapshot().path("termsApplied").path("applicable_variants").get(0).asInt()).isEqualTo(32);
        verify(quotations).saveAndFlush(quotation);

        var snapshot = applied.promotionSnapshot().deepCopy();
        clearInvocations(vehicle, promotions, quotations, entityManager);
        var replay = service.applyPromotion(id, promoId);
        assertThat(replay.promotionSnapshot()).isEqualTo(snapshot);
        assertThat(replay.updatedAt()).isEqualTo(applied.updatedAt());
        assertThat(replay.totalAmount()).isEqualTo(new BigDecimal("628000000.00"));
        verifyNoInteractions(vehicle, promotions);
        verify(quotations, never()).saveAndFlush(any());
        verify(entityManager, never()).refresh(any());
    }

    @Test void expandedVariantStillRejectsPromotionForAnotherModelWithoutSaving() {
        UUID promoId = UUID.randomUUID();
        quotation.setVariantId(32);
        quotation.setDiscountAmount(new BigDecimal("0.00"));
        when(vehicle.findVariantById(32)).thenReturn(Optional.of(new com.mekong.sales.client.VehicleVariantInfo(
                32, 8, "Veloz Cross CVT - Bạc Ánh Tím", "Toyota Veloz Cross", "VELOZ-CROSS",
                new BigDecimal("638000000.00"))));
        Promotion promotion = activePromotion(promoId, "WRONG-MODEL", new BigDecimal("10.00"));
        var terms = (com.fasterxml.jackson.databind.node.ObjectNode) promotion.getTerms();
        terms.putArray("applicable_variants").add(32);
        terms.putArray("applicable_models").add("VIOS");
        when(promotions.lockById(promoId)).thenReturn(Optional.of(promotion));

        assertThatThrownBy(() -> service.applyPromotion(id, promoId))
                .isInstanceOfSatisfying(PromotionException.class,
                        e -> assertThat(e.getCode()).isEqualTo("PROMOTION_NOT_APPLICABLE"));
        assertThat(quotation.getPromotionSnapshot()).isNull();
        verify(quotations, never()).saveAndFlush(any());
    }
    @Test void managerCreatesForLeadOwnerAndTerminalLeadIs422() throws Exception {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(),Set.of("SALES_MANAGER")));
        when(leads.lockById(leadId)).thenReturn(Optional.of(lead));assertThat(service.create(request()).salesStaffId()).isEqualTo(owner);
        var request=request();for(LeadStatus status:List.of(LeadStatus.WON,LeadStatus.LOST)) {
            lead.setStatus(status);assertThatThrownBy(()->service.create(request)).isInstanceOfSatisfying(QuotationException.class,e->assertThat(e.getCode()).isEqualTo("LEAD_NOT_ELIGIBLE_FOR_QUOTATION"));
        }
        lead.setStatus(LeadStatus.NEW);
        when(leads.lockById(leadId)).thenReturn(Optional.empty());assertThatThrownBy(()->service.create(request)).isInstanceOf(LeadNotFoundException.class);
    }
    @Test void mergedValidationHappensBeforeMutatingEntityAndChangedPatchRecalculates() {
        var invalid=new PatchQuotationRequest();invalid.setBasePrice(new BigDecimal("4"));
        assertThatThrownBy(()->service.patch(id,invalid)).isInstanceOf(QuotationException.class);
        assertThat(quotation.getBasePrice()).isEqualTo(new BigDecimal("100.00"));verify(quotations,never()).saveAndFlush(any());
        var valid=new PatchQuotationRequest();valid.setBasePrice(new BigDecimal("50"));
        var result=service.patch(id,valid);assertThat(result.totalAmount()).isEqualTo(new BigDecimal("45.00"));assertThat(result.requiresManagerApproval()).isTrue();
        assertThat(result.salesStaffId()).isEqualTo(owner);verify(quotations).saveAndFlush(quotation);
        assertThat(result.updatedAt()).isEqualTo(java.time.OffsetDateTime.parse("2026-11-21T00:00:00.123456Z"));
        assertThat(result.createdAt()).isEqualTo(java.time.OffsetDateTime.parse("2026-01-01T00:00:00Z"));
    }
    @Test void noOpDoesNotRecalculateStoredApprovalEvenAfterConfigurationChange() {
        quotation.setRequiresManagerApproval(true);
        service.patch(id,new PatchQuotationRequest());var request=new PatchQuotationRequest();request.setBasePrice(new BigDecimal("100.000"));
        var response=service.patch(id,request);
        assertThat(response.requiresManagerApproval()).isTrue();verify(quotations,never()).saveAndFlush(any());
        assertThat(response.updatedAt()).isEqualTo(java.time.OffsetDateTime.parse("2026-01-01T00:00:00Z"));
    }
    @Test void nonDraftNeverEditableAndOwnershipUsesScopedLocks() {
        for(QuotationApprovalStatus status:List.of(QuotationApprovalStatus.PENDING,QuotationApprovalStatus.APPROVED,QuotationApprovalStatus.REJECTED)) {
            quotation.setApprovalStatus(status);assertThatThrownBy(()->service.patch(id,new PatchQuotationRequest())).isInstanceOfSatisfying(QuotationException.class,e->assertThat(e.getCode()).isEqualTo("QUOTATION_NOT_EDITABLE"));
        }
        UUID hidden=UUID.randomUUID();assertThatThrownBy(()->service.get(hidden)).isInstanceOfSatisfying(QuotationException.class,e->assertThat(e.getCode()).isEqualTo("QUOTATION_NOT_FOUND"));
        assertThatThrownBy(()->service.patch(hidden,new PatchQuotationRequest())).isInstanceOf(QuotationException.class);
        verify(quotations).findByIdAndSalesStaffId(hidden,owner);verify(quotations).lockByIdAndOwner(hidden,owner);verify(quotations,never()).lockById(any());
    }
    @Test void submitReadsLeadByIdAfterReassignmentAndRecomputesCurrentThreshold() {
        lead.setAssignedSalesStaffId(UUID.randomUUID());
        when(leads.findById(leadId)).thenReturn(Optional.of(lead));
        quotation.setDiscountAmount(new BigDecimal("0.01"));quotation.setRequiresManagerApproval(true);
        var response=service.submit(id);
        assertThat(response.approvalStatus()).isEqualTo(QuotationApprovalStatus.APPROVED);
        assertThat(response.requiresManagerApproval()).isFalse();
        assertThat(response.approvedByManagerId()).isNull();
        assertThat(response.rejectionReason()).isNull();
        assertThat(response.approvedAt()).isEqualTo(java.time.OffsetDateTime.now(clock));
        verify(entityManager).refresh(quotation);
        verify(leads).findById(leadId);verify(leads,never()).findByLeadIdAndAssignedSalesStaffId(any(),any());
        verify(leads,never()).lockById(any());
    }
    @Test void submitAtZeroPercentCanTurnOldFalseFlagIntoPendingAndRejectsIneligibleLead() {
        var zero=new QuotationService(quotations,leads,actors,new QuotationMapper(),
                new QuotationPricingPolicy(new QuotationProperties(BigDecimal.ZERO)),clock,entityManager,vehicles,codes,transactions,promotions,promotionEligibility,promotionPricing,objectMapper);
        when(leads.findById(leadId)).thenReturn(Optional.of(lead));
        quotation.setRequiresManagerApproval(false);
        var response=zero.submit(id);assertThat(response.approvalStatus()).isEqualTo(QuotationApprovalStatus.PENDING);
        assertThat(response.requiresManagerApproval()).isTrue();assertThat(response.approvedAt()).isNull();
        quotation.setApprovalStatus(QuotationApprovalStatus.DRAFT);lead.setStatus(LeadStatus.LOST);
        assertThatThrownBy(()->zero.submit(id)).isInstanceOfSatisfying(QuotationException.class,
                e->assertThat(e.getCode()).isEqualTo("LEAD_NOT_ELIGIBLE_FOR_QUOTATION"));
        lead.setStatus(LeadStatus.WON);
        assertThatThrownBy(()->zero.submit(id)).isInstanceOf(QuotationException.class);
    }
    @Test void expiredDraftAllowsOtherFieldsAndIdenticalExpiryNeverWrites() throws Exception {
        var expired = java.time.OffsetDateTime.parse("2026-11-21T00:00:00.000001Z");
        quotation.setValidUntil(expired);
        var same = new com.fasterxml.jackson.databind.ObjectMapper().readValue(
                "{\"validUntil\":\"2026-11-21T07:00:00.000001+07:00\"}", PatchQuotationRequest.class);
        assertThat(service.patch(id, same).validUntil()).isEqualTo(expired);
        verify(quotations, never()).saveAndFlush(any());
        var patch = new PatchQuotationRequest();
        patch.setAccessoriesAmount(new BigDecimal("0.20"));
        assertThat(service.patch(id, patch).accessoriesAmount()).isEqualTo(new BigDecimal("0.20"));
        assertThatThrownBy(() -> service.submit(id)).isInstanceOfSatisfying(QuotationException.class,
                error -> assertThat(error.getCode()).isEqualTo("QUOTATION_EXPIRED"));
    }

    @Test void unknownVariantDoesNotReachTheWriteTransaction() throws Exception {
        when(vehicle.findVariantById(1)).thenReturn(Optional.empty());
        var valid = request();
        assertThatThrownBy(() -> service.create(valid)).isInstanceOfSatisfying(QuotationException.class,
                error -> assertThat(error.getCode()).isEqualTo("VARIANT_NOT_FOUND"));
        verifyNoInteractions(transactions, quotations, codes, entityManager);
    }

    @Test void decisionUsesLockedStatusBeforeSelfApprovalAndTruncatesTimestamp() {
        when(actors.current()).thenReturn(new CurrentActor(owner,Set.of("SALES_MANAGER")));
        when(quotations.lockById(id)).thenReturn(Optional.of(quotation));
        quotation.setApprovalStatus(QuotationApprovalStatus.PENDING);
        assertThatThrownBy(()->service.approve(id)).isInstanceOfSatisfying(QuotationException.class,
                e->assertThat(e.getCode()).isEqualTo("QUOTATION_SELF_APPROVAL_NOT_ALLOWED"));
        assertThatThrownBy(()->service.reject(id,"TEST-P7 reason")).isInstanceOf(QuotationException.class);
        UUID manager=UUID.randomUUID();when(actors.current()).thenReturn(new CurrentActor(manager,Set.of("SALES_MANAGER")));
        var response=service.approve(id);
        assertThat(response.approvedByManagerId()).isEqualTo(manager);
        assertThat(response.rejectionReason()).isNull();
        assertThat(response.approvedAt()).isEqualTo(java.time.OffsetDateTime.now(clock));
        quotation.setApprovalStatus(QuotationApprovalStatus.PENDING);
        quotation.setApprovedAt(null);
        quotation.setApprovedByManagerId(null);
        var rejection = service.reject(id," TEST-P7 reason ");
        assertThat(rejection.rejectionReason()).isEqualTo("TEST-P7 reason");
        assertThat(rejection.approvedAt()).isNull();
        assertThat(rejection.approvedByManagerId()).isNull();
        verify(quotations,atLeast(4)).lockById(id);
    }

    @Test void managerReturnsPendingQuoteToDraftAndCorrectedQuoteGoesBackToReview() {
        quotation.setApprovalStatus(QuotationApprovalStatus.PENDING);
        var manager = UUID.randomUUID();
        when(actors.current()).thenReturn(new CurrentActor(manager, Set.of("SALES_MANAGER")));
        when(quotations.lockById(id)).thenReturn(Optional.of(quotation));

        var returned = service.requestChanges(id, "  Xác nhận lại phí đăng ký  ");
        assertThat(returned.approvalStatus()).isEqualTo(QuotationApprovalStatus.DRAFT);
        assertThat(returned.revisionNote()).isEqualTo("Xác nhận lại phí đăng ký");
        assertThat(returned.rejectionReason()).isNull();
        assertThat(returned.requiresManagerApproval()).isTrue();

        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        var corrections = new PatchQuotationRequest();
        corrections.setDiscountAmount(BigDecimal.ZERO);
        assertThat(service.patch(id, corrections).requiresManagerApproval()).isTrue();
        var resubmitted = service.submit(id);
        assertThat(resubmitted.approvalStatus()).isEqualTo(QuotationApprovalStatus.PENDING);
        assertThat(resubmitted.revisionNote()).isEqualTo(returned.revisionNote());
    }

    @Test void revisionRequiresManagerDifferentFromOwnerAndNonBlankNote() {
        quotation.setApprovalStatus(QuotationApprovalStatus.PENDING);
        assertThatThrownBy(() -> service.requestChanges(id, "Điều chỉnh"))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("SALES_MANAGER")));
        when(quotations.lockById(id)).thenReturn(Optional.of(quotation));
        assertThatThrownBy(() -> service.requestChanges(id, "Điều chỉnh"))
                .isInstanceOfSatisfying(QuotationException.class, error ->
                        assertThat(error.getCode()).isEqualTo("QUOTATION_SELF_APPROVAL_NOT_ALLOWED"));
        assertThatThrownBy(() -> service.requestChanges(id, "  "))
                .isInstanceOfSatisfying(QuotationException.class, error ->
                        assertThat(error.getCode()).isEqualTo("QUOTATION_REVISION_NOTE_REQUIRED"));
        assertThat(quotation.getApprovalStatus()).isEqualTo(QuotationApprovalStatus.PENDING);
        verify(quotations, never()).saveAndFlush(any());
    }

    @Test void applyPromotionSetsAllFiveFieldsAndReplaySkipsPromotionLockAndVehicle() {
        UUID promoId = UUID.randomUUID();
        quotation.setDiscountAmount(new BigDecimal("0.00"));
        Promotion promo = activePromotion(promoId, "PROMO-2026", new BigDecimal("10.00"));
        when(quotations.findByIdAndSalesStaffId(id, owner)).thenReturn(Optional.of(quotation));
        when(quotations.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(quotation));
        when(promotions.lockById(promoId)).thenReturn(Optional.of(promo));
        when(quotations.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        var applied = service.applyPromotion(id, promoId);
        assertThat(applied.promotionId()).isEqualTo(promoId);
        assertThat(applied.promotionCodeSnapshot()).isEqualTo("PROMO-2026");
        assertThat(applied.promotionDiscountAmount()).isEqualByComparingTo("10.00");
        assertThat(applied.promotionAppliedAt()).isEqualTo(java.time.OffsetDateTime.now(clock));
        assertThat(applied.promotionSnapshot()).isNotNull();
        assertThat(applied.discountAmount()).isEqualByComparingTo("10.00");

        clearInvocations(promotions, vehicle, quotations);
        var replayed = service.applyPromotion(id, promoId);
        assertThat(replayed.promotionId()).isEqualTo(promoId);
        verifyNoInteractions(promotions, vehicle);
        verify(quotations, never()).saveAndFlush(any());
    }

    @Test void applyPromotionRejectsManualDiscountAndConcurrentVariantRetriesExhausted() {
        UUID promoId = UUID.randomUUID();
        quotation.setDiscountAmount(new BigDecimal("5.00"));
        when(quotations.findByIdAndSalesStaffId(id, owner)).thenReturn(Optional.of(quotation));
        when(quotations.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(quotation));
        assertThatThrownBy(() -> service.applyPromotion(id, promoId))
                .isInstanceOfSatisfying(QuotationException.class, e -> assertThat(e.getCode()).isEqualTo("MANUAL_DISCOUNT_PRESENT"));

        quotation.setDiscountAmount(new BigDecimal("0.00"));
        clearInvocations(vehicle);
        SalesQuotation lockedWithDifferentVariant = new SalesQuotation();
        org.springframework.test.util.ReflectionTestUtils.setField(lockedWithDifferentVariant, "id", id);
        lockedWithDifferentVariant.setLeadId(leadId);
        lockedWithDifferentVariant.setSalesStaffId(owner);
        lockedWithDifferentVariant.setVariantId(2);
        lockedWithDifferentVariant.setBasePrice(new BigDecimal("100.00"));
        lockedWithDifferentVariant.setDiscountAmount(new BigDecimal("0.00"));
        lockedWithDifferentVariant.setRegistrationFeeEstimated(new BigDecimal("0.00"));
        lockedWithDifferentVariant.setInsuranceEstimated(new BigDecimal("0.00"));
        lockedWithDifferentVariant.setAccessoriesAmount(new BigDecimal("0.00"));
        lockedWithDifferentVariant.setTotalAmount(new BigDecimal("100.00"));
        lockedWithDifferentVariant.setApprovalStatus(QuotationApprovalStatus.DRAFT);
        when(quotations.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(lockedWithDifferentVariant));
        assertThatThrownBy(() -> service.applyPromotion(id, promoId))
                .isInstanceOfSatisfying(PromotionException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(503);
                    assertThat(e.getCode()).isEqualTo("PROMOTION_CONCURRENT_MODIFICATION");
                });
        verify(vehicle, times(3)).findVariantById(1);
    }

    @Test void removePromotionResetsAllFiveFieldsAndNoOpPreservesManualDiscount() {
        quotation.setDiscountAmount(new BigDecimal("12.00"));
        when(quotations.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(quotation));
        var noOp = service.removePromotion(id);
        assertThat(noOp.discountAmount()).isEqualByComparingTo("12.00");
        verify(quotations, never()).saveAndFlush(any());

        UUID promoId = UUID.randomUUID();
        quotation.setPromotionId(promoId);
        quotation.setPromotionCodeSnapshot("PROMO-2026");
        quotation.setPromotionDiscountAmount(new BigDecimal("12.00"));
        quotation.setPromotionAppliedAt(java.time.OffsetDateTime.now(clock));
        quotation.setPromotionSnapshot(objectMapper.createObjectNode().put("promotionId", promoId.toString()));
        quotation.setTotalAmount(new BigDecimal("88.00"));
        quotation.setRequiresManagerApproval(true);
        when(quotations.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        var removed = service.removePromotion(id);
        assertThat(removed.promotionId()).isNull();
        assertThat(removed.promotionCodeSnapshot()).isNull();
        assertThat(removed.promotionDiscountAmount()).isEqualTo(new BigDecimal("0.00"));
        assertThat(removed.promotionAppliedAt()).isNull();
        assertThat(removed.promotionSnapshot()).isNull();
        assertThat(removed.discountAmount()).isEqualTo(new BigDecimal("0.00"));
        assertThat(removed.totalAmount()).isEqualTo(new BigDecimal("100.00"));
        assertThat(removed.requiresManagerApproval()).isFalse();
    }

    @Test void removePromotionClearsZeroDiscountSnapshotAndDetachedNullFkSnapshot() {
        UUID promoId = UUID.randomUUID();
        quotation.setDiscountAmount(new BigDecimal("0.00"));
        quotation.setPromotionId(promoId);
        quotation.setPromotionCodeSnapshot("PROMO-ZERO");
        quotation.setPromotionDiscountAmount(new BigDecimal("0.00"));
        quotation.setPromotionAppliedAt(java.time.OffsetDateTime.now(clock));
        quotation.setPromotionSnapshot(objectMapper.createObjectNode().put("promotionId", promoId.toString()));
        when(quotations.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(quotation));
        when(quotations.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        var zeroRemoved = service.removePromotion(id);
        assertThat(zeroRemoved.promotionId()).isNull();
        assertThat(zeroRemoved.promotionSnapshot()).isNull();
        assertThat(zeroRemoved.promotionDiscountAmount()).isEqualTo(new BigDecimal("0.00"));

        quotation.setPromotionId(null);
        quotation.setPromotionCodeSnapshot("PROMO-DETACHED");
        quotation.setPromotionDiscountAmount(new BigDecimal("15.00"));
        quotation.setDiscountAmount(new BigDecimal("15.00"));
        quotation.setPromotionAppliedAt(java.time.OffsetDateTime.now(clock));
        quotation.setPromotionSnapshot(objectMapper.createObjectNode().put("promotionId", promoId.toString()));
        var detachedRemoved = service.removePromotion(id);
        assertThat(detachedRemoved.promotionId()).isNull();
        assertThat(detachedRemoved.promotionCodeSnapshot()).isNull();
        assertThat(detachedRemoved.promotionDiscountAmount()).isEqualTo(new BigDecimal("0.00"));
        assertThat(detachedRemoved.promotionAppliedAt()).isNull();
        assertThat(detachedRemoved.promotionSnapshot()).isNull();
        assertThat(detachedRemoved.discountAmount()).isEqualTo(new BigDecimal("0.00"));
        assertThat(detachedRemoved.totalAmount()).isEqualTo(new BigDecimal("100.00"));
    }

    @Test void patchRejectsLockedPriceOrVariantWhenSnapshotPresentWithoutCallingVehicle() throws Exception {
        UUID promoId = UUID.randomUUID();
        quotation.setPromotionId(promoId);
        quotation.setPromotionCodeSnapshot("PROMO-2026");
        quotation.setPromotionDiscountAmount(new BigDecimal("10.00"));
        quotation.setDiscountAmount(new BigDecimal("10.00"));
        quotation.setPromotionAppliedAt(java.time.OffsetDateTime.now(clock));
        quotation.setPromotionSnapshot(objectMapper.createObjectNode().put("promotionId", promoId.toString()));
        when(quotations.findByIdAndSalesStaffId(id, owner)).thenReturn(Optional.of(quotation));
        when(quotations.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(quotation));

        PatchQuotationRequest changeVariant = new com.fasterxml.jackson.databind.ObjectMapper()
                .readValue("{\"variantId\":2}", PatchQuotationRequest.class);
        assertThatThrownBy(() -> service.patch(id, changeVariant))
                .isInstanceOfSatisfying(QuotationException.class, e -> assertThat(e.getCode()).isEqualTo("QUOTATION_PROMOTION_LOCKED"));
        verifyNoInteractions(vehicle);

        PatchQuotationRequest sameValues = new com.fasterxml.jackson.databind.ObjectMapper()
                .readValue("{\"variantId\":1,\"basePrice\":100.00,\"discountAmount\":10.00}", PatchQuotationRequest.class);
        service.patch(id, sameValues);
        verify(quotations, never()).saveAndFlush(any());
    }

    @Test void submitRejectsNonDraftWithSnapshotBeforeCallingVehicleOrPromotion() {
        UUID promoId = UUID.randomUUID();
        quotation.setPromotionId(promoId);
        quotation.setPromotionCodeSnapshot("PROMO-EXPIRED");
        quotation.setPromotionDiscountAmount(new BigDecimal("10.00"));
        quotation.setDiscountAmount(new BigDecimal("10.00"));
        quotation.setPromotionAppliedAt(java.time.OffsetDateTime.now(clock));
        quotation.setPromotionSnapshot(objectMapper.createObjectNode().put("promotionId", promoId.toString()));
        when(quotations.findByIdAndSalesStaffId(id, owner)).thenReturn(Optional.of(quotation));
        when(vehicle.findVariantById(1)).thenThrow(new IllegalStateException("vehicle down"));

        for (QuotationApprovalStatus nonDraft : List.of(
                QuotationApprovalStatus.PENDING,
                QuotationApprovalStatus.APPROVED,
                QuotationApprovalStatus.REJECTED)) {
            quotation.setApprovalStatus(nonDraft);
            assertThatThrownBy(() -> service.submit(id))
                    .isInstanceOf(QuotationTransitionException.class);
        }
        verifyNoInteractions(vehicle, promotions);
    }

    @Test void submitRejectsWhenStatusChangedBetweenPrecheckAndLockBeforeLockingPromotion() {
        UUID promoId = UUID.randomUUID();
        quotation.setApprovalStatus(QuotationApprovalStatus.DRAFT);
        quotation.setPromotionId(promoId);
        quotation.setPromotionCodeSnapshot("PROMO-2026");
        quotation.setPromotionDiscountAmount(new BigDecimal("10.00"));
        quotation.setDiscountAmount(new BigDecimal("10.00"));
        quotation.setPromotionAppliedAt(java.time.OffsetDateTime.now(clock));
        quotation.setPromotionSnapshot(objectMapper.createObjectNode().put("promotionId", promoId.toString()));

        SalesQuotation lockedApproved = new SalesQuotation();
        org.springframework.test.util.ReflectionTestUtils.setField(lockedApproved, "id", id);
        lockedApproved.setLeadId(leadId);
        lockedApproved.setSalesStaffId(owner);
        lockedApproved.setVariantId(1);
        lockedApproved.setBasePrice(new BigDecimal("100.00"));
        lockedApproved.setDiscountAmount(new BigDecimal("10.00"));
        lockedApproved.setRegistrationFeeEstimated(new BigDecimal("0.00"));
        lockedApproved.setInsuranceEstimated(new BigDecimal("0.00"));
        lockedApproved.setAccessoriesAmount(new BigDecimal("0.00"));
        lockedApproved.setTotalAmount(new BigDecimal("90.00"));
        lockedApproved.setApprovalStatus(QuotationApprovalStatus.APPROVED);
        lockedApproved.setPromotionId(promoId);
        lockedApproved.setPromotionSnapshot(objectMapper.createObjectNode().put("promotionId", promoId.toString()));

        when(quotations.findByIdAndSalesStaffId(id, owner)).thenReturn(Optional.of(quotation));
        when(quotations.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(lockedApproved));

        assertThatThrownBy(() -> service.submit(id))
                .isInstanceOf(QuotationTransitionException.class);
        verify(vehicle, times(1)).findVariantById(1);
        verifyNoInteractions(promotions);
    }

    @Test void pricingPolicyAndQuotationFieldsRejectExtremeExponentsAndKeepMoneyContract() throws Exception {
        for (String bad : List.of("1e1000000", "-1e1000000", "1e-1000000", "1.001")) {
            BigDecimal bd = new BigDecimal(bad);
            assertThatThrownBy(() -> pricing.calculate(bd, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO))
                    .isInstanceOf(QuotationException.class);
        }
        var ok = pricing.calculate(new BigDecimal("100.000"), new BigDecimal("0E+1000000"), BigDecimal.ZERO, BigDecimal.ZERO);
        assertThat(ok.basePrice()).isEqualTo(new BigDecimal("100.00"));
        assertThat(ok.discountAmount()).isEqualTo(new BigDecimal("0.00"));

        var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        assertThatThrownBy(() -> mapper.readValue("{\"basePrice\":1e1000000}", PatchQuotationRequest.class))
                .isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
        var validPatch = mapper.readValue("{\"basePrice\":100.000,\"discountAmount\":0E+1000000}", PatchQuotationRequest.class);
        assertThat(validPatch.getBasePrice()).isEqualByComparingTo("100");
        assertThat(validPatch.getDiscountAmount()).isEqualByComparingTo("0");
    }

    @Test void createRejectsUnassignedLeadBeforeSideEffectsAndAllowsAssignedLeadWithoutCustomer() {
        Lead unassigned = new Lead();
        org.springframework.test.util.ReflectionTestUtils.setField(unassigned, "leadId", leadId);
        unassigned.setStatus(LeadStatus.NEW);
        unassigned.setAssignedSalesStaffId(null);
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("SALES_MANAGER")));
        when(leads.findById(leadId)).thenReturn(Optional.of(unassigned));

        var req = new CreateQuotationRequest();
        req.setLeadId(leadId.toString());
        req.setVariantId(com.fasterxml.jackson.databind.node.IntNode.valueOf(1));
        req.setBasePrice(new BigDecimal("100.00"));
        req.setDiscountAmount(new BigDecimal("0.00"));
        req.setRegistrationFeeEstimated(new BigDecimal("0.00"));
        req.setInsuranceEstimated(new BigDecimal("0.00"));
        req.setAccessoriesAmount(new BigDecimal("0.00"));

        assertThatThrownBy(() -> service.create(req))
                .isInstanceOfSatisfying(QuotationException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(422);
                    assertThat(e.getCode()).isEqualTo("LEAD_UNASSIGNED");
                });
        verifyNoInteractions(vehicle, quotations);

        // Once assigned, quotation creation succeeds even when customerId is null
        Lead assignedNoCustomer = new Lead();
        org.springframework.test.util.ReflectionTestUtils.setField(assignedNoCustomer, "leadId", leadId);
        assignedNoCustomer.setStatus(LeadStatus.NEW);
        assignedNoCustomer.setCustomerId(null);
        assignedNoCustomer.setAssignedSalesStaffId(owner);
        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        when(leads.findByLeadIdAndAssignedSalesStaffId(leadId, owner)).thenReturn(Optional.of(assignedNoCustomer));
        when(leads.lockByIdAndOwner(leadId, owner)).thenReturn(Optional.of(assignedNoCustomer));
        when(quotations.saveAndFlush(any(SalesQuotation.class))).thenAnswer(inv -> {
            SalesQuotation q = inv.getArgument(0);
            org.springframework.test.util.ReflectionTestUtils.setField(q, "id", UUID.randomUUID());
            return q;
        });

        var created = service.create(req);
        assertThat(created.leadId()).isEqualTo(leadId);
        assertThat(created.salesStaffId()).isEqualTo(owner);
    }

    private Promotion activePromotion(UUID promoId, String code, BigDecimal value) {
        Promotion p = new Promotion();
        org.springframework.test.util.ReflectionTestUtils.setField(p, "id", promoId);
        p.setPromotionCode(code);
        p.setPromotionName("Promo");
        p.setDiscountType(PromotionDiscountType.AMOUNT);
        p.setDiscountValue(value);
        p.setStartAt(java.time.OffsetDateTime.parse("2026-11-01T00:00:00Z"));
        p.setEndAt(java.time.OffsetDateTime.parse("2026-12-01T00:00:00Z"));
        var terms = objectMapper.createObjectNode();
        terms.put("schema_version", 1);
        terms.putArray("applicable_variants").add(1);
        terms.putArray("applicable_models").add("COROLLA-CROSS");
        p.setTerms(terms);
        p.setStatus(PromotionStatus.ACTIVE);
        p.setCreatedBy(owner);
        return p;
    }
}
