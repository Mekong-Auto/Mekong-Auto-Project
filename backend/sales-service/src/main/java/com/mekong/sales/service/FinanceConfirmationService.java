package com.mekong.sales.service;

import com.mekong.sales.dto.response.ContractResponse;
import com.mekong.sales.dto.response.VinReservationResponse;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.HandoverStatus;
import com.mekong.sales.entity.VinReservationStatus;
import com.mekong.sales.exception.FinanceConfirmationException;
import com.mekong.sales.exception.VinReservationException;
import com.mekong.sales.mapper.ContractMapper;
import com.mekong.sales.mapper.VinReservationMapper;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.FinanceConfirmationLockRepository;
import com.mekong.sales.repository.VehicleHandoverRepository;
import com.mekong.sales.repository.VinReservationLockRepository;
import com.mekong.sales.repository.VinReservationRepository;
import com.mekong.sales.security.CurrentActor;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class FinanceConfirmationService {
    private static final BigDecimal MAX_AMOUNT = new BigDecimal("9999999999999.99");
    private final VinReservationRepository reservations;
    private final ContractRepository contracts;
    private final VehicleHandoverRepository handovers;
    private final FinanceConfirmationLockRepository financeLocks;
    private final VinReservationLockRepository locks;
    private final EntityManager entityManager;
    private final VinReservationMapper reservationMapper;
    private final ContractMapper contractMapper;
    private final TransactionTemplate writes;

    public FinanceConfirmationService(VinReservationRepository reservations, ContractRepository contracts,
            VehicleHandoverRepository handovers, FinanceConfirmationLockRepository financeLocks,
            VinReservationLockRepository locks, EntityManager entityManager, VinReservationMapper reservationMapper,
            ContractMapper contractMapper, PlatformTransactionManager transactions) {
        this.reservations = reservations;
        this.contracts = contracts;
        this.handovers = handovers;
        this.financeLocks = financeLocks;
        this.locks = locks;
        this.entityManager = entityManager;
        this.reservationMapper = reservationMapper;
        this.contractMapper = contractMapper;
        writes = new TransactionTemplate(transactions);
        writes.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public VinReservationResponse confirmDeposit(DepositCommand command, ConfirmationContext context) {
        requireFinance(context);
        if (command == null || command.reservationId() == null || command.depositId() == null) throw invalid();
        return write(() -> {
            locks.configureTimeout();
            // Serialize this reference across reservations, including concurrent requests on different rows.
            financeLocks.acquireDeposit(command.depositId());
            var reservation = reservations.lockById(command.reservationId())
                    .orElseThrow(() -> error(404, "RESERVATION_NOT_FOUND"));
            switch (reservation.getStatus()) {
                case EXPIRED -> throw error(422, "RESERVATION_EXPIRED");
                case CANCELLED -> throw error(422, "RESERVATION_CANCELLED");
                case CONVERTED_CONTRACT -> throw error(422, "RESERVATION_CONVERTED_CONTRACT");
                case PENDING_DEPOSIT, LOCKED -> { }
            }
            if (reservation.getDepositId() != null && !command.depositId().equals(reservation.getDepositId())) {
                throw error(409, "RESERVATION_DEPOSIT_CONFLICT");
            }
            if (reservations.existsByDepositIdAndIdNot(command.depositId(), command.reservationId())) {
                throw error(409, "DEPOSIT_ALREADY_USED");
            }
            if (reservation.getStatus() == VinReservationStatus.LOCKED
                    && command.depositId().equals(reservation.getDepositId())) {
                return reservationMapper.response(reservation);
            }
            if (!reservation.getExpiresAt().isAfter(financeLocks.currentTime())) {
                throw error(422, "RESERVATION_EXPIRED");
            }
            reservation.confirmDeposit(command.depositId());
            var saved = reservations.saveAndFlush(reservation);
            entityManager.refresh(saved);
            return reservationMapper.response(saved);
        });
    }

    public ContractResponse confirmPayment(PaymentCommand command, ConfirmationContext context) {
        requireFinance(context);
        if (command == null || command.contractId() == null) throw invalid();
        BigDecimal amount = money(command.confirmedPaidAmount());
        return write(() -> {
            locks.configureTimeout();
            var contract = contracts.lockById(command.contractId())
                    .orElseThrow(() -> error(404, "CONTRACT_NOT_FOUND"));
            if (contract.getContractStatus() == ContractStatus.CANCELLED) {
                throw error(422, "CONTRACT_CANCELLED");
            }
            // All payment/handover writers acquire the contract first, even when no child row exists yet.
            var handover = handovers.lockByContractId(contract.getId());
            if (handover.filter(row -> row.getStatus() == HandoverStatus.COMPLETED).isPresent()) {
                throw error(422, "HANDOVER_ALREADY_COMPLETED");
            }
            if (contract.getReservationId() == null) throw error(422, "DEPOSIT_NOT_CONFIRMED");
            var reservation = reservations.lockById(contract.getReservationId())
                    .orElseThrow(() -> error(422, "DEPOSIT_NOT_CONFIRMED"));
            if (reservation.getStatus() != VinReservationStatus.LOCKED || reservation.getDepositId() == null) {
                throw error(422, "DEPOSIT_NOT_CONFIRMED");
            }
            if (!contract.getVin().equals(reservation.getVin())
                    || !contract.getLeadId().equals(reservation.getLeadId())) {
                throw error(422, "CONTRACT_RESERVATION_MISMATCH");
            }
            if (amount.compareTo(contract.getTotalPrice()) > 0) throw error(422, "PAYMENT_EXCEEDS_TOTAL_PRICE");
            int comparison = amount.compareTo(contract.getPaidAmount());
            if (comparison < 0) throw error(409, "PAYMENT_AMOUNT_DECREASE_NOT_ALLOWED");
            if (comparison == 0) return contractMapper.response(contract, null, null);
            contract.confirmPaidAmount(amount);
            var saved = contracts.saveAndFlush(contract);
            entityManager.refresh(saved);
            return contractMapper.response(saved, null, null);
        });
    }

    private <T> T write(Supplier<T> operation) {
        try {
            return writes.execute(transaction -> operation.get());
        } catch (RuntimeException failure) {
            throw VinReservationException.translate(failure);
        }
    }

    private static BigDecimal money(BigDecimal amount) {
        if (amount == null || amount.stripTrailingZeros().scale() > 2 || amount.signum() <= 0) throw invalid();
        if (amount.compareTo(MAX_AMOUNT) > 0) throw error(422, "PAYMENT_AMOUNT_OUT_OF_RANGE");
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    private static void requireFinance(ConfirmationContext context) {
        if (context == null || context.actor() == null || context.actor().userId() == null || context.source() == null
                || !context.actor().roles().contains("FINANCE_CASHIER")) {
            throw new AccessDeniedException("Finance confirmation permission required");
        }
    }

    private static FinanceConfirmationException invalid() { return error(400, "INVALID_REQUEST"); }
    private static FinanceConfirmationException error(int status, String code) {
        return new FinanceConfirmationException(status, code);
    }

    public record DepositCommand(UUID reservationId, UUID depositId) { }
    public record PaymentCommand(UUID contractId, BigDecimal confirmedPaidAmount) { }
    // The HTTP adapter supplies this from authentication; a future trusted Finance adapter uses the same service.
    public record ConfirmationContext(CurrentActor actor, Source source) { }
    public enum Source { CASHIER, FINANCE_SERVICE }
}
