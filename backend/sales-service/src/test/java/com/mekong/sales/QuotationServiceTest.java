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
    private final QuotationService service=new QuotationService(quotations,leads,actors,new QuotationMapper(),pricing,clock,entityManager,vehicles,codes,transactions);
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
                1, 1, "Variant", "Model", new BigDecimal("999.00"))));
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
                new QuotationPricingPolicy(new QuotationProperties(BigDecimal.ZERO)),clock,entityManager,vehicles,codes,transactions);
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
}
