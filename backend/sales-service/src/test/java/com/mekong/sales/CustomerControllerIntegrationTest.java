package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.entity.Customer;
import com.mekong.sales.entity.BankLoanDossierStatus;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.repository.CustomerRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "debug=false",
        "sales.security.dev-auth-enabled=true",
        "sales.vehicle.dev-jdbc-enabled=false",
        "sales.features.vin-reservations-enabled=false",
        "sales.features.quotations-enabled=false",
        "sales.features.test-drives-enabled=false",
        "sales.features.contracts-enabled=true",
        "sales.features.bank-loan-dossiers-enabled=false",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,"
                + "org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class CustomerControllerIntegrationTest {
    private static final String USER = "11111111-1111-4111-8111-111111111104";
    private final UUID id = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @MockitoBean com.mekong.sales.repository.RegistrationExpenseRepository registrationExpenses;
    @MockitoBean com.mekong.sales.repository.BankLoanDossierRepository bankLoanDossiers;
    @MockitoBean com.mekong.sales.repository.VehicleHandoverRepository handovers;
    @MockitoBean com.mekong.sales.repository.PreDeliveryAccessoryRequestRepository preDeliveryAccessoryRequests;
    @MockitoBean com.mekong.sales.repository.CustomerTestDriveRequestRepository customerTestDriveRequests;
    @MockitoBean com.mekong.sales.repository.PreDeliveryAccessoryItemRepository preDeliveryAccessoryItems;
    @MockitoBean com.mekong.sales.repository.PreDeliveryAccessoryOperationRepository preDeliveryAccessoryOperations;
    @MockitoBean com.mekong.sales.repository.LeadActivityRepository leadActivities;
    @MockitoBean JdbcTemplate jdbc;
    @MockitoBean com.mekong.sales.repository.PromotionRepository promotions;
    @MockitoBean com.mekong.sales.repository.VinReservationRepository vinReservations;
    @MockitoBean jakarta.persistence.EntityManager entityManager;
    @MockitoBean com.mekong.sales.repository.LeadAssignmentRepository leadAssignments;
    @MockitoBean com.mekong.sales.repository.ContractRepository contracts;
    @MockitoBean com.mekong.sales.repository.ContractItemRepository contractItems;

    @MockitoBean org.springframework.transaction.PlatformTransactionManager transactionManager;
    @MockitoBean CustomerRepository repository;
    @MockitoBean com.mekong.sales.repository.LeadRepository leads;
    @MockitoBean com.mekong.sales.repository.TestDriveRepository testDrives;
    @MockitoBean com.mekong.sales.repository.TestDriveLockRepository testDriveLocks;
    @MockitoBean com.mekong.sales.repository.QuotationRepository quotations;

    @BeforeEach
    void setup() {
        when(jdbc.queryForObject("SELECT 1", Integer.class)).thenReturn(1);
        when(repository.findById(id)).thenReturn(Optional.of(customer()));
        when(repository.findByIdAndAssignedStaff(id, UUID.fromString(USER))).thenReturn(Optional.of(customer()));
        when(repository.lockById(id)).thenAnswer(invocation -> Optional.of(customer()));
        when(repository.lockByIdAndAssignedStaff(id, UUID.fromString(USER))).thenAnswer(invocation -> Optional.of(customer()));
        when(repository.findAll(org.mockito.ArgumentMatchers.<org.springframework.data.jpa.domain.Specification<Customer>>any(),
                any(org.springframework.data.domain.Pageable.class)))
                .thenAnswer(invocation -> new org.springframework.data.domain.PageImpl<>(List.of(customer()), invocation.getArgument(1), 1));
        when(repository.saveAndFlush(any(Customer.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    private Customer customer() {
        Customer customer = new Customer(); customer.setFullName("TEST-P2 Customer"); customer.setPhone("0900000010");
        customer.setEmail("test-p2@example.com"); return customer;
    }
    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder auth(
            org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request, String role) {
        return request.header("X-Dev-User-Id", USER).header("X-Dev-Role", role);
    }

    @Test
    void contractPatchChecksActiveDossierWhenDossierEndpointsAreDisabled() throws Exception {
        var contract = mock(SalesContract.class);
        when(contract.getContractStatus()).thenReturn(ContractStatus.DRAFT);
        when(contract.getWorkflowStatus()).thenReturn(com.mekong.sales.entity.ContractWorkflowStatus.DRAFT);
        when(contract.getPaymentMethodExpected()).thenReturn(ContractPaymentMethod.FINANCING);
        when(contracts.lockById(id)).thenReturn(Optional.of(contract));
        var closed = List.of(BankLoanDossierStatus.REJECTED, BankLoanDossierStatus.CANCELLED);
        when(bankLoanDossiers.existsByContractIdAndStatusNotIn(id, closed)).thenReturn(true);

        mvc.perform(auth(patch("/api/v1/sales/contracts/" + id), "SALES_MANAGER").contentType("application/json")
                        .content("{\"paymentMethodExpected\":\"CASH\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("LOAN_DOSSIER_EXISTS"));

        var order = inOrder(contracts, bankLoanDossiers);
        order.verify(contracts).lockById(id);
        order.verify(bankLoanDossiers).existsByContractIdAndStatusNotIn(id, closed);
        verifyNoMoreInteractions(contracts, bankLoanDossiers);
        org.mockito.Mockito.verify(contract, org.mockito.Mockito.never()).changePaymentMethodExpected(any());
    }

    @Test
    void rolesAndValidationFollowP2Matrix() throws Exception {
        mvc.perform(post("/api/v1/sales/customers").contentType("application/json")
                .content("{\"fullName\":\"TEST-P2 Customer\",\"phone\":\"0900000011\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(auth(post("/api/v1/sales/customers"), "GENERAL_MANAGER").contentType("application/json")
                .content("{\"fullName\":\"TEST-P2 Customer\",\"phone\":\"0900000011\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(auth(get("/api/v1/sales/customers/" + id), "GENERAL_MANAGER"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.fullName").value("TEST-P2 Customer"));
        mvc.perform(auth(get("/api/v1/sales/customers/" + id), "SYSTEM_ADMIN"))
                .andExpect(status().isForbidden());
        mvc.perform(auth(get("/api/v1/sales/customers/not-a-uuid"), "CAR_SALES_STAFF"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void listAndPatchUseEnvelopeAndPaging() throws Exception {
        mvc.perform(auth(get("/api/v1/sales/customers?page=1&pageSize=20&q=TEST-P2&sort=createdAt,desc"), "FINANCE_CASHIER"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].fullName").value("TEST-P2 Customer"))
                .andExpect(jsonPath("$.meta.page").value(1));
        mvc.perform(auth(patch("/api/v1/sales/customers/" + id), "CAR_SALES_STAFF")
                .contentType("application/json").content("{\"address\":\"TEST-P2 Address\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.fullName").value("TEST-P2 Customer"));
    }

    @Test
    void completeRoleMatrixForAllCustomerEndpoints() throws Exception {
        for (String role : com.mekong.sales.security.CurrentActor.ALLOWED_ROLES) {
            boolean read = !List.of("SYSTEM_ADMIN", "CUSTOMER").contains(role);
            boolean write = List.of("CAR_SALES_STAFF", "SALES_MANAGER").contains(role);
            mvc.perform(auth(get("/api/v1/sales/customers"), role)).andExpect(status().is(read ? 200 : 403));
            mvc.perform(auth(get("/api/v1/sales/customers/" + id), role)).andExpect(status().is(read ? 200 : 403));
            mvc.perform(auth(post("/api/v1/sales/customers"), role).contentType("application/json")
                    .content("{\"fullName\":\"TEST-P2 Matrix\",\"phone\":\"0900000012\"}"))
                    .andExpect(status().is(write ? 201 : 403));
            mvc.perform(auth(patch("/api/v1/sales/customers/" + id), role).contentType("application/json").content("{}"))
                    .andExpect(status().is(write ? 200 : 403));
            mvc.perform(auth(get("/api/v1/sales/customers/resolve?phone=0900000010"), role))
                    .andExpect(status().is(write ? 200 : 403));
        }
        mvc.perform(get("/api/v1/sales/customers")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/sales/customers/" + id)).andExpect(status().isUnauthorized());
        mvc.perform(patch("/api/v1/sales/customers/" + id).contentType("application/json").content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void validationRejectsBadBodiesAndReadOnlyFields() throws Exception {
        for (String body : List.of("{}", "{\"fullName\":\"TEST-P2 Bad\",\"phone\":\"123\"}",
                "{\"fullName\":\"TEST-P2 Bad\",\"phone\":\"0900000013\",\"email\":\"invalid\"}",
                "{\"fullName\":\"TEST-P2 Bad\",\"phone\":\"0900000013\",\"userId\":null}",
                "{\"fullName\":\"TEST-P2 Bad\",\"phone\":\"0900000013\",\"id\":null}",
                "{\"fullName\":\"TEST-P2 Bad\",\"phone\":\"0900000013\",\"acquisitionSource\":\"mock\"}")) {
            mvc.perform(auth(post("/api/v1/sales/customers"), "CAR_SALES_STAFF").contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400))
                    .andExpect(jsonPath("$.details").exists()).andExpect(jsonPath("$.timestamp").exists())
                    .andExpect(jsonPath("$.path").value("/api/v1/sales/customers"));
        }
        for (String body : List.of("{\"phone\":null}", "{\"fullName\":\"  \"}", "{\"customerId\":null}", "{\"createdAt\":null}")) {
            mvc.perform(auth(patch("/api/v1/sales/customers/" + id), "CAR_SALES_STAFF")
                    .contentType("application/json").content(body)).andExpect(status().isBadRequest());
        }
    }

    @Test
    void queryValidationAndNotFoundAndDuplicateErrors() throws Exception {
        for (String query : List.of("page=0", "pageSize=101", "pageSize=0", "page=bad", "sort=phone,asc", "sort=createdAt,invalid")) {
            mvc.perform(auth(get("/api/v1/sales/customers?" + query), "CAR_SALES_STAFF")).andExpect(status().isBadRequest());
        }
        mvc.perform(auth(get("/api/v1/sales/customers/" + UUID.randomUUID()), "CAR_SALES_STAFF"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("CUSTOMER_NOT_FOUND"));
        when(repository.existsByPhone("0900000014")).thenReturn(true);
        mvc.perform(auth(post("/api/v1/sales/customers"), "CAR_SALES_STAFF").contentType("application/json")
                .content("{\"fullName\":\"TEST-P2 Dup\",\"phone\":\"0900000014\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CUSTOMER_CONFLICT"));
        when(repository.saveAndFlush(any(Customer.class))).thenThrow(new org.springframework.dao.DataIntegrityViolationException(
                "private SQL", new org.hibernate.exception.ConstraintViolationException("private constraint",
                        new java.sql.SQLException("personal value", "23505"), "customers_phone_key")));
        mvc.perform(auth(patch("/api/v1/sales/customers/" + id), "CAR_SALES_STAFF").contentType("application/json").content("{\"phone\":\"0900000099\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CUSTOMER_CONFLICT"));
    }
}
