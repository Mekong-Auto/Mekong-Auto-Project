package com.mekong.sales;

import com.mekong.sales.client.SalesStaffDirectory;
import com.mekong.sales.dto.request.CreateLeadRequest;
import com.mekong.sales.dto.request.LeadCustomerConversionRequest;
import com.mekong.sales.dto.response.LeadCustomerMatchResponse;
import com.mekong.sales.dto.response.LeadCustomerConversionPreview;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.LeadNotFoundException;
import com.mekong.sales.mapper.LeadMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import com.mekong.sales.service.*;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class LeadServiceTest {
    private final LeadRepository leads = mock(LeadRepository.class);
    private final CustomerRepository customers = mock(CustomerRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-21T10:00:00.123456Z"), ZoneOffset.UTC);
    private final jakarta.persistence.EntityManager entityManager = mock(jakarta.persistence.EntityManager.class);
    private final LeadAssignmentRepository assignments = mock(LeadAssignmentRepository.class);
    private final SalesStaffDirectory salesStaff = mock(SalesStaffDirectory.class);
    private final CustomerService customerService = mock(CustomerService.class);
    private final jakarta.persistence.Query lockQuery = mock(jakarta.persistence.Query.class);
    private final LeadCodeGenerator codes = new LeadCodeGenerator(leads, entityManager);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    private final LeadService service = new LeadService(leads, customers, actors, new LeadMapper(), clock,
            entityManager, assignments, codes, transactions, salesStaff, customerService);
    private final UUID owner = UUID.randomUUID();
    private final UUID id = UUID.randomUUID();
    private final UUID customerId = UUID.randomUUID();
    private Lead lead;

    @BeforeEach
    void setup() {
        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        when(salesStaff.isActiveSalesStaff(owner)).thenReturn(true);
        lead = new Lead();
        org.springframework.test.util.ReflectionTestUtils.setField(lead, "leadId", id);
        lead.setAssignedSalesStaffId(owner);
        lead.setContactFullName("TEST-P3 Customer");
        lead.setContactPhone("0999300001");
        lead.setContactEmail("customer@example.com");
        lead.setContactAddress("Test address");
        lead.setSource(LeadSource.WEB_PORTAL);
        lead.setInterestedModelId(1);
        lead.setStatus(LeadStatus.NEW);
        lead.setAiScore(new BigDecimal("0.00"));
        lead.setAiClassification(AiClassification.COLD);
        lead.setLeadCode("LEAD-2026-0001");
        when(entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")).thenReturn(lockQuery);
        when(lockQuery.setParameter(eq("key"), anyLong())).thenReturn(lockQuery);
        when(lockQuery.getSingleResult()).thenReturn(null);
        when(leads.maxLeadCodeSuffix("^LEAD-2026-[0-9]{4}$")).thenReturn(1000);
        when(transactions.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        when(leads.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(lead));
        when(leads.findByLeadIdAndAssignedSalesStaffId(id, owner)).thenReturn(Optional.of(lead));
        when(leads.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doAnswer(invocation -> {
            org.springframework.test.util.ReflectionTestUtils.setField(invocation.getArgument(0, Lead.class), "updatedAt",
                    OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));
            return null;
        }).when(entityManager).refresh(any(Lead.class));
    }

    private CreateLeadRequest createRequest() {
        var request = new CreateLeadRequest();
        request.setInterestedModelId(1);
        request.setSource(LeadSource.WEB_PORTAL);
        request.setContactFullName("New customer");
        request.setContactPhone("0912345678");
        request.setContactEmail("new@example.com");
        request.setContactAddress("New address");
        return request;
    }

    @Test
    void createsSelfAssignedLeadWithGeneratedCodeAndTemporaryAiDefaults() {
        var response = service.create(createRequest());
        assertThat(response.assignedSalesStaffId()).isEqualTo(owner);
        assertThat(response.score()).isEqualByComparingTo("0");
        assertThat(response.temperature()).isEqualTo(AiClassification.COLD);
        assertThat(response.status()).isEqualTo(LeadStatus.NEW);
        assertThat(response.leadCode()).isEqualTo("LEAD-2026-1001");
        assertThat(response.customerId()).isNull();
        verify(customers, never()).save(any());
    }

    @Test
    void createsLegacyCustomerLinkedLeadUsingCustomerProfileContact() {
        var customer = new Customer();
        org.springframework.test.util.ReflectionTestUtils.setField(customer, "customerId", customerId);
        customer.setFullName("Existing customer");
        customer.setPhone("0987654321");
        customer.setEmail("existing@example.com");
        customer.setAddress("Existing address");
        when(customerService.findForLead(customerId)).thenReturn(customer);
        var request = createRequest();
        request.setCustomerId(customerId.toString());

        var response = service.create(request);

        assertThat(response.customerId()).isEqualTo(customerId);
        var saved = org.mockito.ArgumentCaptor.forClass(Lead.class);
        verify(leads).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getContactFullName()).isEqualTo("Existing customer");
        assertThat(saved.getValue().getContactPhone()).isEqualTo("0987654321");
        assertThat(saved.getValue().getContactEmail()).isEqualTo("existing@example.com");
        assertThat(saved.getValue().getContactAddress()).isEqualTo("Existing address");
    }

    @Test
    void managerMustProvideAnActiveSalesStaffAssignee() {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("SALES_MANAGER")));
        var request = createRequest();
        assertThatThrownBy(() -> service.create(request))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        request.setAssignedSalesStaffId(owner.toString());
        assertThat(service.create(request).assignedSalesStaffId()).isEqualTo(owner);
        verify(salesStaff).isActiveSalesStaff(owner);
    }

    @Test
    void convertsLeadToSelectedCustomerAndRecordsConversionOnce() {
        lead.setStatus(LeadStatus.WON);
        lead.setCustomerId(null);
        var customer = new Customer();
        org.springframework.test.util.ReflectionTestUtils.setField(customer, "customerId", customerId);
        customer.setFullName("TEST-P3 Customer");
        customer.setPhone("0999300001");
        customer.setEmail("customer@example.com");
        var candidate = new LeadCustomerMatchResponse(customerId, customer.getFullName(), customer.getPhone(),
                customer.getEmail(), List.of("PHONE"));
        when(customerService.findLeadCustomerMatches(lead.getContactPhone(), lead.getContactEmail(), null))
                .thenReturn(new LeadCustomerConversionPreview(List.of(candidate), false));
        when(customers.findById(customerId)).thenReturn(Optional.of(customer));

        var request = new LeadCustomerConversionRequest(customerId, false);
        var converted = service.convertToCustomer(id, request);
        assertThat(converted.customerId()).isEqualTo(customerId);
        assertThat(converted.customerConvertedAt()).isEqualTo(OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));
        assertThat(converted.customerConvertedBy()).isEqualTo(owner);
        service.convertToCustomer(id, request);
        verify(leads, times(1)).saveAndFlush(lead);
    }

    @Test
    void staffCannotReadOrUpdateAnotherUsersLead() {
        UUID otherId = UUID.randomUUID();
        when(leads.findByLeadIdAndAssignedSalesStaffId(otherId, owner)).thenReturn(Optional.empty());
        when(leads.lockByIdAndOwner(otherId, owner)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get(otherId)).isInstanceOf(LeadNotFoundException.class);
        assertThatThrownBy(() -> service.patch(otherId, new com.mekong.sales.dto.request.PatchLeadRequest()))
                .isInstanceOf(LeadNotFoundException.class);
    }
}
