package com.mekong.sales;

import com.mekong.sales.dto.request.CreateCustomerRequest;
import com.mekong.sales.dto.request.PatchCustomerRequest;
import com.mekong.sales.entity.Customer;
import com.mekong.sales.exception.CustomerConflictException;
import com.mekong.sales.exception.CustomerNotFoundException;
import com.mekong.sales.mapper.CustomerMapper;
import com.mekong.sales.repository.CustomerRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.CustomerService;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class CustomerServiceTest {
    private final CustomerRepository repository = mock(CustomerRepository.class);
    private final jakarta.persistence.EntityManager entityManager = mock(jakarta.persistence.EntityManager.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final CustomerService service = new CustomerService(repository, new CustomerMapper(), entityManager, actors);

    @BeforeEach
    void setUp() {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("GENERAL_MANAGER")));
    }

    @Test
    void createNormalizesOptionalValuesAndLowercasesEmail() {
        var request = new CreateCustomerRequest();
        request.setFullName(" TEST-P2 Customer ");
        request.setPhone("0900000001");
        request.setEmail(" TEST-P2@Example.COM ");
        request.setIdentityNumber("   ");
        request.setAddress("  ");
        when(repository.existsByPhone("0900000001")).thenReturn(false);
        when(repository.saveAndFlush(any(Customer.class))).thenAnswer(invocation -> invocation.getArgument(0));
        service.create(request);
        var saved = ArgumentCaptor.forClass(Customer.class);
        var order = inOrder(repository, entityManager);
        order.verify(repository).saveAndFlush(saved.capture());
        order.verify(entityManager).refresh(saved.getValue());
        assertThat(saved.getValue().getFullName()).isEqualTo("TEST-P2 Customer");
        assertThat(saved.getValue().getEmail()).isEqualTo("test-p2@example.com");
        assertThat(saved.getValue().getIdentityNumber()).isNull();
        assertThat(saved.getValue().getAddress()).isNull();
    }

    @Test
    void directCustomerCreatedByStaffIsOwnedByThatStaff() {
        UUID staffId = UUID.randomUUID();
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));
        var request = new CreateCustomerRequest();
        request.setFullName("TEST-P2 Staff customer");
        request.setPhone("0900000012");
        when(repository.existsByPhone("0900000012")).thenReturn(false);
        when(repository.saveAndFlush(any(Customer.class))).thenAnswer(invocation -> invocation.getArgument(0));

        service.create(request);

        var saved = ArgumentCaptor.forClass(Customer.class);
        verify(repository).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getSalesStaffId()).isEqualTo(staffId);
    }

    @Test
    void duplicatePhoneOrIdentityIsConflict() {
        var request = new CreateCustomerRequest();
        request.setFullName("TEST-P2 Duplicate"); request.setPhone("0900000002"); request.setIdentityNumber("TEST-P2-ID-02");
        when(repository.existsByPhone("0900000002")).thenReturn(true);
        assertThatThrownBy(() -> service.create(request)).isInstanceOf(CustomerConflictException.class);
        when(repository.existsByPhone("0900000002")).thenReturn(false);
        when(repository.existsByIdentityNumber("TEST-P2-ID-02")).thenReturn(true);
        assertThatThrownBy(() -> service.create(request)).isInstanceOf(CustomerConflictException.class);
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void patchOnlyChangesProvidedFieldsAndAllowsClearingOptionalValues() {
        UUID id = UUID.randomUUID();
        Customer customer = new Customer(); customer.setFullName("TEST-P2 Existing"); customer.setPhone("0900000003");
        customer.setEmail("old@example.com"); customer.setAddress("old");
        when(repository.lockById(id)).thenReturn(Optional.of(customer));
        when(repository.existsByPhoneAndCustomerIdNot("0900000003", id)).thenReturn(false);
        when(repository.saveAndFlush(customer)).thenReturn(customer);
        var request = new PatchCustomerRequest(); request.setAddress("  ");
        service.patch(id, request);
        assertThat(customer.getFullName()).isEqualTo("TEST-P2 Existing");
        assertThat(customer.getAddress()).isNull();
        assertThat(customer.getEmail()).isEqualTo("old@example.com");
    }

    @Test
    void patchDoesNotConflictWithItselfAndMissingCustomerIs404() {
        UUID id = UUID.randomUUID();
        Customer customer = new Customer(); customer.setFullName("TEST-P2 Existing"); customer.setPhone("0900000004");
        when(repository.lockById(id)).thenReturn(Optional.of(customer));
        when(repository.existsByPhoneAndCustomerIdNot("0900000004", id)).thenReturn(false);
        when(repository.saveAndFlush(customer)).thenReturn(customer);
        var request = new PatchCustomerRequest(); request.setPhone("0900000004");
        service.patch(id, request);
        verify(repository, never()).saveAndFlush(any());
        verifyNoInteractions(entityManager);
        UUID missing = UUID.randomUUID(); when(repository.findById(missing)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get(missing)).isInstanceOf(CustomerNotFoundException.class);
    }

    @Test
    void staffCanOnlyReadAndUpdateCustomersLinkedToTheirAssignedLeads() {
        UUID staffId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));
        Customer customer = new Customer();
        customer.setFullName("TEST-P2 Assigned");
        customer.setPhone("0900000008");
        when(repository.findByIdAndAssignedStaff(customerId, staffId)).thenReturn(Optional.of(customer));
        when(repository.lockByIdAndAssignedStaff(customerId, staffId)).thenReturn(Optional.of(customer));
        when(repository.saveAndFlush(customer)).thenReturn(customer);

        assertThat(service.get(customerId).getFullName()).isEqualTo("TEST-P2 Assigned");
        service.patch(customerId, new PatchCustomerRequest());

        verify(repository).findByIdAndAssignedStaff(customerId, staffId);
        verify(repository).lockByIdAndAssignedStaff(customerId, staffId);
        verify(repository, never()).findById(customerId);
        verify(repository, never()).lockById(customerId);
    }

    @Test
    void salesManagerCanReadAndUpdateStandaloneCustomers() {
        UUID customerId = UUID.randomUUID();
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("SALES_MANAGER")));
        Customer customer = new Customer();
        customer.setFullName("TEST-P2 Standalone Customer");
        customer.setPhone("0900000010");
        when(repository.findById(customerId)).thenReturn(Optional.of(customer));
        when(repository.lockById(customerId)).thenReturn(Optional.of(customer));
        when(repository.saveAndFlush(customer)).thenReturn(customer);

        assertThat(service.get(customerId).getFullName()).isEqualTo("TEST-P2 Standalone Customer");
        service.patch(customerId, new PatchCustomerRequest());

        verify(repository).findById(customerId);
        verify(repository).lockById(customerId);
    }

    @Test
    void staffCanReadCustomerCreatedByThemWithoutALead() {
        UUID staffId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));
        Customer customer = new Customer();
        customer.setSalesStaffId(staffId);
        when(repository.findByIdAndAssignedStaff(customerId, staffId)).thenReturn(Optional.of(customer));

        assertThat(service.findForLead(customerId)).isSameAs(customer);
        assertThat(service.get(customerId)).isNotNull();
        verify(repository, times(2)).findByIdAndAssignedStaff(customerId, staffId);
    }

    @Test
    void resolveReturnsOnlyTheMatchingCustomerIdForNormalizedPhone() {
        UUID customerId = UUID.randomUUID();
        Customer customer = mock(Customer.class);
        when(customer.getCustomerId()).thenReturn(customerId);
        when(repository.findByNormalizedPhone("0900000009")).thenReturn(Optional.of(customer));
        when(repository.findByPhone("0900000009")).thenReturn(Optional.empty());

        assertThat(service.resolve("0900 000 009").customerId()).isEqualTo(customerId);
    }

    @Test
    void staffCannotResolveCustomerIdsOutsideTheirAssignedLeadScope() {
        UUID staffId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        Customer customer = mock(Customer.class);
        when(customer.getCustomerId()).thenReturn(customerId);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));
        when(repository.findByPhone("0900000011")).thenReturn(Optional.of(customer));
        when(repository.existsAssignedLead(customerId, staffId)).thenReturn(false, true);

        assertThat(service.resolve("0900 000 011").customerId()).isNull();
        assertThat(service.resolve("0900 000 011").customerId()).isEqualTo(customerId);
        verify(repository, times(2)).existsAssignedLead(customerId, staffId);
    }

    @Test
    void flushUniqueRaceIsConflictButOtherIntegrityErrorsAreNotMisclassified() {
        var request = new CreateCustomerRequest();
        request.setFullName("TEST-P2 Race"); request.setPhone("0900000005");
        when(repository.saveAndFlush(any(Customer.class))).thenThrow(new org.springframework.dao.DataIntegrityViolationException(
                "private", new org.hibernate.exception.ConstraintViolationException("sensitive value",
                        new java.sql.SQLException("sensitive value", "23505"), "customers_phone_key")));
        assertThatThrownBy(() -> service.create(request)).isInstanceOf(CustomerConflictException.class)
                .hasMessageNotContaining("sensitive");
        when(repository.saveAndFlush(any(Customer.class))).thenThrow(new org.springframework.dao.DataIntegrityViolationException(
                "private", new java.sql.SQLException("sensitive value", "23502")));
        assertThatThrownBy(() -> service.create(request)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test
    void emptyPatchPreservesAllValuesAndDuplicatePatchDoesNotMutateEntity() {
        UUID id = UUID.randomUUID();
        Customer customer = new Customer(); customer.setFullName("TEST-P2 Noop"); customer.setPhone("0900000006");
        customer.setIdentityNumber("TEST-P2-NOOP");
        when(repository.lockById(id)).thenReturn(Optional.of(customer));
        when(repository.saveAndFlush(customer)).thenReturn(customer);
        service.patch(id, new PatchCustomerRequest());
        assertThat(customer.getIdentityNumber()).isEqualTo("TEST-P2-NOOP");
        var patch = new PatchCustomerRequest(); patch.setPhone("0900000007");
        when(repository.existsByPhoneAndCustomerIdNot("0900000007", id)).thenReturn(true);
        assertThatThrownBy(() -> service.patch(id, patch)).isInstanceOf(CustomerConflictException.class);
        assertThat(customer.getPhone()).isEqualTo("0900000006");
        UUID missing = UUID.randomUUID();
        assertThatThrownBy(() -> service.patch(missing, patch)).isInstanceOf(CustomerNotFoundException.class);
    }
}
