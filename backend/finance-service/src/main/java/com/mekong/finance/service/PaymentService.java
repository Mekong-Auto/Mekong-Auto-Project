package com.mekong.finance.service;

import com.mekong.finance.domain.InvoiceSourceType;
import com.mekong.finance.domain.InvoiceStatus;
import com.mekong.finance.domain.PaymentPurpose;
import com.mekong.finance.domain.TransactionStatus;
import com.mekong.finance.dto.InvoiceResponse;
import com.mekong.finance.dto.RecordPaymentRequest;
import com.mekong.finance.entity.FinanceTransaction;
import com.mekong.finance.entity.Invoice;
import com.mekong.finance.entity.InvoiceItem;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.repository.FinanceLockRepository;
import com.mekong.finance.repository.FinanceTransactionRepository;
import com.mekong.finance.repository.InvoiceItemRepository;
import com.mekong.finance.repository.InvoiceRepository;
import com.mekong.finance.security.FinancePrincipal;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class PaymentService {

    private final InvoiceRepository invoiceRepository;
    private final InvoiceItemRepository invoiceItemRepository;
    private final FinanceTransactionRepository transactionRepository;
    private final FinanceLockRepository lockRepository;
    private final CanonicalHashService hashService;
    private final InvoiceResponseMapper responseMapper;

    @PersistenceContext
    private EntityManager entityManager;

    public PaymentService(
            InvoiceRepository invoiceRepository,
            InvoiceItemRepository invoiceItemRepository,
            FinanceTransactionRepository transactionRepository,
            FinanceLockRepository lockRepository,
            CanonicalHashService hashService,
            InvoiceResponseMapper responseMapper
    ) {
        this.invoiceRepository = invoiceRepository;
        this.invoiceItemRepository = invoiceItemRepository;
        this.transactionRepository = transactionRepository;
        this.lockRepository = lockRepository;
        this.hashService = hashService;
        this.responseMapper = responseMapper;
    }

    public record PaymentResult(InvoiceResponse response, boolean replayed) {
    }

    @Transactional(rollbackFor = Exception.class)
    @PreAuthorize("hasRole('FINANCE_CASHIER')")
    public PaymentResult recordPayment(
            UUID invoiceId,
            String idempotencyKeyHeader,
            RecordPaymentRequest request,
            Authentication authentication
    ) {
        UUID cashierId = FinancePrincipal.requireUserId(authentication);
        String cleanKey = requireIdempotencyKey(idempotencyKeyHeader);

        if (!"VND".equals(request.currency())) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_CURRENCY",
                    "Hệ thống chỉ hỗ trợ đơn vị tiền tệ VND.");
        }
        BigDecimal amount = MoneyUtils.requirePositiveScale2(request.amount(), "amount");
        String payloadHash = hashService.hashPaymentRequest(invoiceId, request, amount);

        // Bảo vệ Idempotency-Key global trước mọi race condition kể cả trên 2 hóa đơn khác nhau
        lockRepository.acquireAdvisoryLock("FIN_PAY_KEY:" + cleanKey);

        // Nhận diện replay TRƯỚC khi kiểm tra hóa đơn đã PAID
        Optional<FinanceTransaction> existingTxOpt = transactionRepository.findByIdempotencyKey(cleanKey);
        if (existingTxOpt.isPresent()) {
            FinanceTransaction existingTx = existingTxOpt.get();
            if (!invoiceId.equals(existingTx.getInvoiceId()) || !payloadHash.equals(existingTx.getPayloadHash())) {
                throw new FinanceException(HttpStatus.CONFLICT, "IDEMPOTENCY_CONFLICT",
                        "Idempotency-Key đã được sử dụng cho giao dịch khác hoặc nội dung khác.");
            }
            Invoice invoice = invoiceRepository.findById(invoiceId)
                    .orElseThrow(() -> new FinanceException(HttpStatus.NOT_FOUND, "INVOICE_NOT_FOUND",
                            "Không tìm thấy hóa đơn."));
            return new PaymentResult(loadFullResponse(invoice), true);
        }

        // Khóa bi quan dòng hóa đơn trước khi kiểm tra trạng thái và cộng tiền
        Invoice invoice = invoiceRepository.findByIdForUpdate(invoiceId)
                .orElseThrow(() -> new FinanceException(HttpStatus.NOT_FOUND, "INVOICE_NOT_FOUND",
                        "Không tìm thấy hóa đơn."));

        if (invoice.getStatus() == InvoiceStatus.VOIDED) {
            throw new FinanceException(HttpStatus.CONFLICT, "INVOICE_VOIDED",
                    "Không thể thu tiền cho hóa đơn đã hủy.");
        }
        if (invoice.getStatus() == InvoiceStatus.PAID || invoice.isCleared()) {
            throw new FinanceException(HttpStatus.CONFLICT, "INVOICE_ALREADY_PAID",
                    "Hóa đơn đã được thanh toán đủ.");
        }

        validatePurposeMatchesSource(invoice.getInvoiceType(), request.paymentPurpose());

        BigDecimal currentPaid = invoice.getPaidAmount() == null
                ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
                : invoice.getPaidAmount().setScale(2, RoundingMode.HALF_UP);
        BigDecimal finalAmount = invoice.getFinalAmount().setScale(2, RoundingMode.HALF_UP);
        BigDecimal updatedPaid = currentPaid.add(amount).setScale(2, RoundingMode.HALF_UP);

        if (updatedPaid.compareTo(finalAmount) > 0) {
            throw new FinanceException(HttpStatus.CONFLICT, "OVERPAYMENT_NOT_ALLOWED",
                    "Số tiền thu vượt quá số tiền còn phải thanh toán.");
        }

        LocalDateTime txTimeUtc = LocalDateTime.now(ZoneOffset.UTC);
        OffsetDateTime nowUtc = OffsetDateTime.now(ZoneOffset.UTC);

        FinanceTransaction tx = new FinanceTransaction();
        tx.setInvoiceId(invoice.getInvoiceId());
        tx.setReferenceType("INVOICE");
        tx.setReferenceId(invoice.getInvoiceId());
        tx.setPaymentPurpose(request.paymentPurpose());
        tx.setAmount(amount);
        tx.setCurrency(request.currency());
        tx.setPaymentMethod(request.paymentMethod());
        tx.setCashierId(cashierId);
        tx.setTransactionDate(txTimeUtc);
        tx.setStatus(TransactionStatus.CONFIRMED);
        tx.setIdempotencyKey(cleanKey);
        tx.setPayloadHash(payloadHash);
        tx.setCreatedAt(nowUtc);

        transactionRepository.saveAndFlush(tx);

        invoice.setPaidAmount(updatedPaid);
        if (updatedPaid.compareTo(finalAmount) == 0) {
            invoice.setStatus(InvoiceStatus.PAID);
            invoice.setCleared(true);
            invoice.setClearedBy(cashierId);
            invoice.setClearedAt(txTimeUtc);
        } else {
            invoice.setStatus(InvoiceStatus.PARTIALLY_PAID);
            invoice.setCleared(false);
        }
        invoice.setUpdatedAt(nowUtc);

        Invoice savedInvoice = invoiceRepository.saveAndFlush(invoice);
        entityManager.refresh(savedInvoice);

        return new PaymentResult(loadFullResponse(savedInvoice), false);
    }

    private void validatePurposeMatchesSource(String invoiceType, PaymentPurpose purpose) {
        boolean valid = (InvoiceSourceType.SERVICE_REPAIR.name().equals(invoiceType) && purpose == PaymentPurpose.SERVICE_PAYMENT)
                || (InvoiceSourceType.PARTS_RETAIL.name().equals(invoiceType) && purpose == PaymentPurpose.PARTS_RETAIL);
        if (!valid) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "PURPOSE_SOURCE_MISMATCH",
                    "Mục đích thu tiền " + purpose + " không hợp lệ với loại hóa đơn " + invoiceType + ".");
        }
    }

    private String requireIdempotencyKey(String key) {
        if (key == null || key.trim().isEmpty()) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "IDEMPOTENCY_KEY_REQUIRED",
                    "Header Idempotency-Key là bắt buộc khi ghi nhận thu tiền.");
        }
        String trimmed = key.trim();
        if (trimmed.length() > 128) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_IDEMPOTENCY_KEY",
                    "Idempotency-Key không được vượt quá 128 ký tự.");
        }
        return trimmed;
    }

    private InvoiceResponse loadFullResponse(Invoice invoice) {
        List<InvoiceItem> items = invoiceItemRepository.findByInvoiceIdOrderByItemIdAsc(invoice.getInvoiceId());
        List<FinanceTransaction> transactions = transactionRepository
                .findByInvoiceIdOrderByTransactionDateAscTransactionIdAsc(invoice.getInvoiceId());
        return responseMapper.toResponse(invoice, items, transactions);
    }
}
