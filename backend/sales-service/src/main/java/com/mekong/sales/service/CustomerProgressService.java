package com.mekong.sales.service;

import com.mekong.sales.dto.request.CustomerContractListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.CustomerContractProgressDto;
import com.mekong.sales.dto.response.CustomerContractSummaryDto;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.HandoverStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.repository.BankLoanDossierRepository;
import com.mekong.sales.repository.ContractItemRepository;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.CustomerRepository;
import com.mekong.sales.repository.RegistrationExpenseRepository;
import com.mekong.sales.repository.VehicleHandoverRepository;
import com.mekong.sales.repository.VinReservationRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CustomerProgressService {
    private final CustomerRepository customers;
    private final ContractRepository contracts;
    private final ContractItemRepository contractItems;
    private final VinReservationRepository reservations;
    private final RegistrationExpenseRepository registrationExpenses;
    private final BankLoanDossierRepository bankLoanDossiers;
    private final VehicleHandoverRepository handovers;
    private final CurrentActorProvider actors;

    public CustomerProgressService(
            CustomerRepository customers,
            ContractRepository contracts,
            ContractItemRepository contractItems,
            VinReservationRepository reservations,
            RegistrationExpenseRepository registrationExpenses,
            BankLoanDossierRepository bankLoanDossiers,
            VehicleHandoverRepository handovers,
            CurrentActorProvider actors) {
        this.customers = customers;
        this.contracts = contracts;
        this.contractItems = contractItems;
        this.reservations = reservations;
        this.registrationExpenses = registrationExpenses;
        this.bankLoanDossiers = bankLoanDossiers;
        this.handovers = handovers;
        this.actors = actors;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ApiResponse<List<CustomerContractSummaryDto>> listContracts(CustomerContractListRequest request) {
        CurrentActor actor = requireCustomerActor();
        UUID customerId = customers.findCustomerIdByUserId(actor.userId()).orElse(null);
        if (customerId == null) {
            return emptyPage(request, 0);
        }

        ContractStatus status = request.getContractStatus();
        long total = status == null
                ? contracts.countByCustomerId(customerId)
                : contracts.countByCustomerIdAndContractStatus(customerId, status);
        long offset = (long) (request.getPage() - 1) * request.getPageSize();
        if (total == 0 || offset >= total) {
            return emptyPage(request, total);
        }

        Page<SalesContract> page = status == null
                ? contracts.findByCustomerId(customerId, request.pageable())
                : contracts.findByCustomerIdAndContractStatus(customerId, status, request.pageable());
        List<CustomerContractSummaryDto> items = page.stream().map(CustomerContractSummaryDto::from).toList();
        return new ApiResponse<>(items, null, new PaginationMeta(
                request.getPage(),
                request.getPageSize(),
                total,
                Math.ceilDiv(total, (long) request.getPageSize())));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public CustomerContractProgressDto getContractProgress(UUID contractId) {
        CurrentActor actor = requireCustomerActor();
        UUID customerId = customers.findCustomerIdByUserId(actor.userId())
                .orElseThrow(CustomerProgressService::contractNotFound);
        SalesContract contract = contracts.findByIdAndCustomerId(contractId, customerId)
                .orElseThrow(CustomerProgressService::contractNotFound);

        var items = contractItems.findByContractIdOrderByIdAsc(contractId).stream()
                .map(CustomerContractProgressDto.ItemDto::from)
                .toList();
        var reservation = contract.getReservationId() == null
                ? null
                : reservations.findById(contract.getReservationId())
                        .map(CustomerContractProgressDto.ReservationDto::from)
                        .orElse(null);
        var expenses = registrationExpenses.findByContractIdOrderByCreatedAtDescIdAsc(contractId).stream()
                .map(CustomerContractProgressDto.RegistrationExpenseDto::from)
                .toList();
        var dossiers = bankLoanDossiers.findByContractIdOrderByCreatedAtDescIdAsc(contractId).stream()
                .map(CustomerContractProgressDto.BankLoanDossierDto::from)
                .toList();
        var handover = handovers.findByContractId(contractId)
                .filter(row -> row.getStatus() == HandoverStatus.COMPLETED)
                .map(CustomerContractProgressDto.HandoverDto::from)
                .orElse(null);

        return CustomerContractProgressDto.of(contract, items, reservation, expenses, dossiers, handover);
    }

    private CurrentActor requireCustomerActor() {
        CurrentActor actor = actors.current();
        if (!actor.roles().contains("CUSTOMER")) {
            throw new AccessDeniedException("Customer role required");
        }
        return actor;
    }

    private static ApiResponse<List<CustomerContractSummaryDto>> emptyPage(
            CustomerContractListRequest request, long total) {
        return new ApiResponse<>(
                List.of(),
                null,
                new PaginationMeta(
                        request.getPage(),
                        request.getPageSize(),
                        total,
                        Math.ceilDiv(total, (long) request.getPageSize())));
    }

    private static ContractException contractNotFound() {
        return new ContractException(404, "CONTRACT_NOT_FOUND");
    }
}
