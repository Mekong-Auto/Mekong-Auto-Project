package com.mekong.finance.sales;

import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.repository.FinanceLockRepository;
import com.mekong.finance.security.FinancePrincipal;
import com.mekong.finance.service.MoneyUtils;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

@Service
@PreAuthorize("hasRole('FINANCE_CASHIER')")
public class SalesReceiptService {
    private static final BigDecimal MAX = new BigDecimal("9999999999999.99");
    private final SalesReceiptStore store;
    private final FinanceLockRepository locks;
    private final SalesGateway sales;
    private final TransactionTemplate writes;
    private final boolean enabled;
    public SalesReceiptService(SalesReceiptStore store, FinanceLockRepository locks, SalesGateway sales,
            PlatformTransactionManager manager, @Value("${finance.sales.enabled:false}") boolean enabled) {
        this.store=store; this.locks=locks; this.sales=sales; this.enabled=enabled;
        this.writes=new TransactionTemplate(manager);
        writes.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        writes.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }
    public record Result(SalesReceipt receipt, boolean replayed) { }

    public Result deposit(UUID id, String key, SalesReceiptRequest request, Authentication actor) {
        return receive("DEPOSIT", id, key, request, actor);
    }
    public Result payment(UUID id, String key, SalesReceiptRequest request, Authentication actor) {
        return receive("CONTRACT_PAYMENT", id, key, request, actor);
    }
    public SalesReceipt get(UUID id, Authentication actor) { authorize(actor); return find(id); }
    public SalesReceipt sync(UUID id, Authentication actor) { authorize(actor); return synchronize(find(id)); }
    public record Balance(UUID contractId, BigDecimal financeConfirmedPaidAmount, BigDecimal salesConfirmedPaidAmount,
                          String syncStatus) { }
    public record ReceiptSnapshot(UUID contractId, BigDecimal financeConfirmedPaidAmount,
                                  BigDecimal salesConfirmedPaidAmount, long receiptCount,
                                  long pendingCount, String syncStatus) {}

    public ReceiptSnapshot receiptSnapshot(UUID id, Authentication actor) {
        authorize(actor);
        var contract = sales.contract(id);
        if (!id.equals(contract.id()) || contract.reservationId() == null || contract.paidAmount() == null) {
            throw error(502, "INVALID_SALES_RESPONSE");
        }
        if (store.otherContract(contract.reservationId(), id)) {
            throw error(409, "SALES_RESERVATION_CONTRACT_CONFLICT");
        }
        var summary = store.summary(contract.reservationId(), id);
        String status = summary.count() == 0
                ? (contract.paidAmount().signum() == 0 ? "NO_RECEIPT" : "MISMATCH")
                : summary.pending() > 0 ? "PENDING"
                : summary.received().compareTo(contract.paidAmount()) == 0 ? "APPLIED" : "MISMATCH";
        return new ReceiptSnapshot(id, summary.received(), contract.paidAmount(),
                summary.count(), summary.pending(), status);
    }

    public Balance syncBalance(UUID id, Authentication actor) {
        authorize(actor);
        var contract=sales.contract(id);
        if (contract.reservationId()==null) throw error(502,"INVALID_SALES_RESPONSE");
        var deposit=store.deposit(contract.reservationId()).orElseThrow(() -> error(409,"SALES_RECONCILIATION_REQUIRED"));
        BigDecimal confirmed=confirmBalance(id,deposit);
        BigDecimal total=store.total(deposit.reservationId(),id);
        return new Balance(id,total,confirmed,confirmed.compareTo(total)==0?"APPLIED":"PENDING");
    }

    private Result receive(String kind, UUID id, String rawKey, SalesReceiptRequest request, Authentication actor) {
        UUID cashier = authorize(actor);
        if (id == null || rawKey == null || rawKey.isBlank() || rawKey.strip().length()>128) throw error(400,"IDEMPOTENCY_KEY_REQUIRED");
        if (request == null || request.paymentMethod()==null || !"VND".equals(request.currency())) throw error(400,"INVALID_REQUEST");
        BigDecimal amount = MoneyUtils.requirePositiveScale2(request.amount(),"amount");
        if (amount.compareTo(MAX)>0) throw error(422,"PAYMENT_AMOUNT_OUT_OF_RANGE");
        String key=rawKey.strip();
        SalesReceipt replay=store.byKey(key).orElse(null);
        if (replay!=null) { checkReplay(replay,kind,id,request,amount); return new Result(synchronize(replay),true); }
        if (store.keyExists(key)) throw error(409,"IDEMPOTENCY_CONFLICT");

        SalesGateway.Contract contract = kind.equals("DEPOSIT") ? null : sales.contract(id);
        if (contract!=null && contract.reservationId()==null) throw error(502,"INVALID_SALES_RESPONSE");
        SalesGateway.Reservation reservation = sales.reservation(contract==null ? id : contract.reservationId());
        validateReservation(reservation);
        if (contract==null) validateNewDeposit(reservation);
        else validateContract(contract,reservation,id);
        Result recorded = writes.execute(tx -> {
            locks.acquireAdvisoryLock("FIN_PAY_KEY:"+key);
            SalesReceipt concurrent=store.byKey(key).orElse(null);
            if (concurrent!=null) { checkReplay(concurrent,kind,id,request,amount); return new Result(concurrent,true); }
            if (store.keyExists(key)) throw error(409,"IDEMPOTENCY_CONFLICT");
            locks.acquireAdvisoryLock("FIN_SALES_RESERVATION:"+reservation.id());
            if (contract==null) {
                validateNewDeposit(reservation);
                if (store.deposit(reservation.id()).isPresent()) throw error(409,"SALES_DEPOSIT_ALREADY_RECORDED");
            } else {
                validateKnownDeposit(reservation);
                if (store.otherContract(reservation.id(),id)) throw error(409,"SALES_RESERVATION_CONTRACT_CONFLICT");
                BigDecimal previous=store.total(reservation.id(),id);
                if (contract.paidAmount().compareTo(previous)>0) throw error(409,"SALES_RECONCILIATION_REQUIRED");
                if (previous.add(amount).compareTo(contract.totalPrice())>0) throw error(409,"OVERPAYMENT_NOT_ALLOWED");
                if (store.summary(reservation.id(), id).pending() > 0) throw error(409,"SALES_RECEIPT_PENDING_SYNC");
                if (contract.paidAmount().compareTo(previous)<0
                        && (store.hasContractPayment(id) || contract.paidAmount().signum()>0)) {
                    throw error(409,"SALES_RECONCILIATION_REQUIRED");
                }
            }
            String hash=hash(kind+"|"+id+"|"+amount.toPlainString()+"|VND|"+request.paymentMethod());
            SalesReceipt created=store.insert(key,hash,kind,id,reservation,contract==null?null:id,amount,request.paymentMethod(),cashier);
            return new Result(created,false);
        });
        return new Result(synchronize(recorded.receipt()),recorded.replayed());
    }

    private SalesReceipt synchronize(SalesReceipt row) {
        if ("APPLIED".equals(row.syncStatus())) return row;
        try {
            if (row.contractId()==null) {
                var reservation=sales.reservation(row.reservationId());
                match(row,reservation);
                if (!row.transactionId().equals(reservation.depositId())
                        || !Set.of("LOCKED","CONVERTED_CONTRACT").contains(Objects.toString(reservation.status(),""))) {
                    sales.confirmDeposit(row.reservationId(),row.transactionId());
                    reservation=sales.reservation(row.reservationId());
                    match(row,reservation);
                    if (!row.transactionId().equals(reservation.depositId()) || !"LOCKED".equals(reservation.status())) throw error(502,"INVALID_SALES_RESPONSE");
                }
                writes.executeWithoutResult(tx -> store.applied(row.transactionId(),null));
            } else {
                synchronizeContract(row);
            }
        } catch (FinanceException ex) {
            // Money was committed before HTTP. Keep the receipt and expose a retryable/reconcilable status.
            writes.executeWithoutResult(tx -> store.pending(row.transactionId(),ex.getCode()));
        }
        return find(row.transactionId());
    }

    private void synchronizeContract(SalesReceipt row) {
        BigDecimal confirmed=confirmBalance(row.contractId(),row);
        writes.executeWithoutResult(tx -> store.applied(row.transactionId(),confirmed));
    }

    private BigDecimal confirmBalance(UUID contractId,SalesReceipt row) {
        var contract=sales.contract(contractId);
        var reservation=sales.reservation(row.reservationId());
        match(row,reservation);
        validateContractIdentity(contract,reservation,contractId);
        validateKnownDeposit(reservation);
        if ("CANCELLED".equals(contract.contractStatus())) throw error(422,"CONTRACT_CANCELLED");
        if (store.otherContract(row.reservationId(),contractId)) throw error(409,"SALES_RESERVATION_CONTRACT_CONFLICT");
        BigDecimal total=store.total(row.reservationId(),contractId);
        if (total.compareTo(contract.totalPrice())>0 || contract.paidAmount().compareTo(total)>0) throw error(409,"SALES_RECONCILIATION_REQUIRED");
        if (contract.paidAmount().compareTo(total)<0) {
            if (!"LOCKED".equals(reservation.status())) throw error(422,"DEPOSIT_NOT_CONFIRMED");
            try { sales.confirmPayment(contractId,total); }
            catch (FinanceException ex) {
                if (!"PAYMENT_AMOUNT_DECREASE_NOT_ALLOWED".equals(ex.getCode())) throw ex;
                // A newer cumulative confirmation may have arrived first. Verify before treating it as applied.
            }
            contract=sales.contract(contractId);
            validateContractIdentity(contract,reservation,contractId);
            BigDecimal current=store.total(row.reservationId(),contractId);
            if (contract.paidAmount().compareTo(total)<0 || contract.paidAmount().compareTo(current)>0) throw error(409,"SALES_RECONCILIATION_REQUIRED");
        }
        return contract.paidAmount();
    }

    private UUID authorize(Authentication actor) {
        UUID user=FinancePrincipal.requireUserId(actor);
        if (!FinancePrincipal.extractRoles(actor).contains("ROLE_FINANCE_CASHIER")) throw new AccessDeniedException("Cashier required");
        if (!enabled) throw error(503,"SALES_INTEGRATION_DISABLED");
        if (TransactionSynchronizationManager.isActualTransactionActive()) throw new IllegalStateException("Receipt API must start outside a database transaction");
        return user;
    }
    private SalesReceipt find(UUID id) { return store.byId(id).orElseThrow(() -> error(404,"SALES_RECEIPT_NOT_FOUND")); }
    private void checkReplay(SalesReceipt row,String kind,UUID id,SalesReceiptRequest request,BigDecimal amount) {
        UUID source=row.contractId()==null?row.reservationId():row.contractId();
        if (!kind.equals(row.kind()) || !id.equals(source) || row.amount().compareTo(amount)!=0
                || row.paymentMethod()!=request.paymentMethod() || !row.currency().equals(request.currency())) throw error(409,"IDEMPOTENCY_CONFLICT");
    }
    private void validateReservation(SalesGateway.Reservation r) {
        if (r==null || r.id()==null || r.leadId()==null || r.vin()==null || !r.vin().matches("[A-HJ-NPR-Z0-9]{17}")) throw error(502,"INVALID_SALES_RESPONSE");
    }
    private void validateNewDeposit(SalesGateway.Reservation r) {
        if (!"PENDING_DEPOSIT".equals(r.status()) || r.depositId()!=null) throw error(409,"SALES_DEPOSIT_NOT_PENDING");
        if (r.expiresAt()==null || !r.expiresAt().isAfter(OffsetDateTime.now())) throw error(422,"RESERVATION_EXPIRED");
    }
    private void validateContract(SalesGateway.Contract c,SalesGateway.Reservation r,UUID id) {
        validateContractIdentity(c,r,id);
        if ("CANCELLED".equals(c.contractStatus())) throw error(422,"CONTRACT_CANCELLED");
        if (!"LOCKED".equals(r.status()) || r.depositId()==null) throw error(422,"DEPOSIT_NOT_CONFIRMED");
    }
    private void validateContractIdentity(SalesGateway.Contract c,SalesGateway.Reservation r,UUID id) {
        if (c==null || !id.equals(c.id()) || !r.id().equals(c.reservationId())
                || !r.leadId().equals(c.leadId()) || !r.vin().equals(c.vin()) || c.contractStatus()==null
                || c.totalPrice()==null || c.totalPrice().signum()<=0 || c.totalPrice().compareTo(MAX)>0
                || c.paidAmount()==null || c.paidAmount().signum()<0) throw error(502,"INVALID_SALES_RESPONSE");
        if (!Set.of("DRAFT","DEPOSITED","DISBURSED","FULLY_PAID","CANCELLED").contains(c.contractStatus())
                || c.paidAmount().compareTo(c.totalPrice())>0 || c.totalPrice().stripTrailingZeros().scale()>2
                || c.paidAmount().stripTrailingZeros().scale()>2) throw error(502,"INVALID_SALES_RESPONSE");
    }
    private void validateKnownDeposit(SalesGateway.Reservation r) {
        var deposit=store.deposit(r.id()).orElseThrow(() -> error(409,"SALES_RECONCILIATION_REQUIRED"));
        match(deposit,r);
        if (!deposit.transactionId().equals(r.depositId())) throw error(409,"SALES_DEPOSIT_REFERENCE_MISMATCH");
    }
    private void match(SalesReceipt row,SalesGateway.Reservation r) {
        validateReservation(r);
        if (!row.reservationId().equals(r.id()) || !row.leadId().equals(r.leadId()) || !row.vin().equals(r.vin())) throw error(409,"SALES_SOURCE_CHANGED");
    }
    private FinanceException error(int status,String code) {
        return new FinanceException(HttpStatus.valueOf(status),code,"Finance–Sales chưa hoàn tất; đối chiếu mã lỗi và trạng thái phiếu thu.");
    }
    private String hash(String input) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException ex) { throw new IllegalStateException(ex); }
    }
}
