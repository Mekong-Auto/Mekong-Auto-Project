package com.mekong.finance.service;

import com.mekong.finance.domain.InvoiceSourceType;
import com.mekong.finance.domain.InvoiceStatus;
import com.mekong.finance.dto.CreateInvoiceRequest;
import com.mekong.finance.dto.InvoiceResponse;
import com.mekong.finance.dto.PaymentStatusResponse;
import com.mekong.finance.entity.FinanceTransaction;
import com.mekong.finance.entity.Invoice;
import com.mekong.finance.entity.InvoiceItem;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.repository.FinanceLockRepository;
import com.mekong.finance.repository.FinanceTransactionRepository;
import com.mekong.finance.repository.InvoiceItemRepository;
import com.mekong.finance.repository.InvoiceRepository;
import com.mekong.finance.security.FinancePrincipal;
import com.mekong.finance.source.FinanceSourceItemSnapshot;
import com.mekong.finance.source.FinanceSourceReader;
import com.mekong.finance.source.FinanceSourceSnapshot;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Service
public class InvoiceService {

    private static final DateTimeFormatter INVOICE_DATE_FMT = DateTimeFormatter.BASIC_ISO_DATE;

    private final InvoiceRepository invoiceRepository;
    private final InvoiceItemRepository invoiceItemRepository;
    private final FinanceTransactionRepository transactionRepository;
    private final FinanceLockRepository lockRepository;
    private final CanonicalHashService hashService;
    private final InvoiceResponseMapper responseMapper;
    private final List<FinanceSourceReader> sourceReaders;
    private final TransactionTemplate writeTransactionTemplate;

    @PersistenceContext
    private EntityManager entityManager;

    public InvoiceService(
            InvoiceRepository invoiceRepository,
            InvoiceItemRepository invoiceItemRepository,
            FinanceTransactionRepository transactionRepository,
            FinanceLockRepository lockRepository,
            CanonicalHashService hashService,
            InvoiceResponseMapper responseMapper,
            List<FinanceSourceReader> sourceReaders,
            PlatformTransactionManager transactionManager
    ) {
        this.invoiceRepository = invoiceRepository;
        this.invoiceItemRepository = invoiceItemRepository;
        this.transactionRepository = transactionRepository;
        this.lockRepository = lockRepository;
        this.hashService = hashService;
        this.responseMapper = responseMapper;
        this.sourceReaders = sourceReaders == null ? List.of() : sourceReaders;
        this.writeTransactionTemplate = new TransactionTemplate(transactionManager);
    }

    public record InvoiceCreationResult(InvoiceResponse response, boolean created) {
    }

    public InvoiceCreationResult createOrReplayInvoice(
            CreateInvoiceRequest request,
            String idempotencyKeyHeader,
            Authentication authentication
    ) {
        FinancePrincipal.requireUserId(authentication);
        FinancePrincipal.assertCanCreateSource(authentication, request.sourceType());
        String cleanKey = normalizeOptionalKey(idempotencyKeyHeader);

        // Đọc snapshot nguồn NGOÀI DB transaction và row lock của Finance
        FinanceSourceReader reader = findReader(request.sourceType());
        FinanceSourceSnapshot snapshot = reader.readSnapshot(
                request.sourceType(), request.sourceId(), request.sourceRevisionId());
        validateSnapshot(request, snapshot);

        String payloadHash = hashService.hashInvoiceSnapshot(snapshot);

        return writeTransactionTemplate.execute(status -> {
            lockRepository.acquireAdvisoryLock("FIN_INV_SRC:" + request.sourceType().name() + ":" + request.sourceId());
            if (cleanKey != null) {
                lockRepository.acquireAdvisoryLock("FIN_INV_KEY:" + cleanKey);
                Optional<Invoice> existingByKey = invoiceRepository.findByIdempotencyKey(cleanKey);
                if (existingByKey.isPresent()) {
                    Invoice existing = existingByKey.get();
                    if (existing.getStatus() == InvoiceStatus.VOIDED) {
                        throw new FinanceException(HttpStatus.CONFLICT, "INVOICE_VOIDED",
                                "Hóa đơn gắn với Idempotency-Key này đã bị hủy.");
                    }
                    if (!request.sourceType().name().equals(existing.getInvoiceType())
                            || !request.sourceId().equals(existing.getReferenceId())
                            || !payloadHash.equals(existing.getPayloadHash())) {
                        throw new FinanceException(HttpStatus.CONFLICT, "IDEMPOTENCY_CONFLICT",
                                "Idempotency-Key đã được sử dụng cho hóa đơn khác hoặc nội dung khác.");
                    }
                    return new InvoiceCreationResult(loadFullResponse(existing), false);
                }
            }

            Optional<Invoice> existingBySource = invoiceRepository.findByInvoiceTypeAndReferenceId(
                    request.sourceType().name(), request.sourceId());
            if (existingBySource.isPresent()) {
                Invoice existing = existingBySource.get();
                if (existing.getStatus() == InvoiceStatus.VOIDED) {
                    throw new FinanceException(HttpStatus.CONFLICT, "INVOICE_VOIDED",
                            "Hóa đơn của nguồn này đã bị hủy và chưa hỗ trợ phát hành lại.");
                }
                if (!payloadHash.equals(existing.getPayloadHash())) {
                    throw new FinanceException(HttpStatus.CONFLICT, "SOURCE_INVOICE_CONFLICT",
                            "Nguồn đã có hóa đơn với snapshot khác.");
                }
                return new InvoiceCreationResult(loadFullResponse(existing), false);
            }

            OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
            BigDecimal subtotal = MoneyUtils.requireNonNegativeScale2(snapshot.subtotal(), "subtotal");
            BigDecimal taxRate = MoneyUtils.requireTaxRate(snapshot.taxRate(), "taxRate");
            BigDecimal taxAmount = MoneyUtils.requireNonNegativeScale2(snapshot.taxAmount(), "taxAmount");
            BigDecimal finalAmount = MoneyUtils.requireNonNegativeScale2(snapshot.finalAmount(), "finalAmount");

            Invoice invoice = new Invoice();
            invoice.setInvoiceNumber(generateInvoiceNumber());
            invoice.setInvoiceType(request.sourceType().name());
            invoice.setReferenceId(request.sourceId());
            invoice.setSourceRevisionId(snapshot.sourceRevisionId());
            invoice.setSourceVersion(snapshot.sourceVersion());
            invoice.setSourceReferenceNumber(snapshot.sourceReferenceNumber());
            invoice.setSourceFingerprint(snapshot.sourceFingerprint());
            invoice.setCustomerId(snapshot.customerId());
            invoice.setCurrency(snapshot.currency());
            invoice.setSubtotal(subtotal);
            invoice.setTaxRate(taxRate);
            invoice.setTaxAmount(taxAmount);
            invoice.setFinalAmount(finalAmount);
            invoice.setPaidAmount(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
            if (finalAmount.compareTo(BigDecimal.ZERO) == 0) {
                // Hóa đơn 0đ hợp lệ từ nguồn: tất toán ngay mà không tạo transaction 0đ hoặc giả người thu
                invoice.setStatus(InvoiceStatus.PAID);
                invoice.setCleared(true);
                invoice.setClearedBy(null);
                invoice.setClearedAt(null);
            } else {
                invoice.setStatus(InvoiceStatus.UNPAID);
                invoice.setCleared(false);
            }
            invoice.setIdempotencyKey(cleanKey);
            invoice.setPayloadHash(payloadHash);
            invoice.setCreatedAt(now);
            invoice.setUpdatedAt(now);

            Invoice saved = invoiceRepository.saveAndFlush(invoice);
            entityManager.refresh(saved);

            List<InvoiceItem> items = new ArrayList<>();
            for (FinanceSourceItemSnapshot itemSnap : snapshot.items()) {
                InvoiceItem item = new InvoiceItem();
                item.setInvoiceId(saved.getInvoiceId());
                item.setItemType(itemSnap.itemType());
                item.setDescription(itemSnap.description());
                item.setQuantity(itemSnap.quantity());
                item.setUnitPrice(MoneyUtils.requireNonNegativeScale2(itemSnap.unitPrice(), "item.unitPrice"));
                item.setTaxRate(MoneyUtils.requireTaxRate(itemSnap.taxRate(), "item.taxRate"));
                item.setTaxAmount(MoneyUtils.requireNonNegativeScale2(itemSnap.taxAmount(), "item.taxAmount"));
                item.setLineTotal(MoneyUtils.requireNonNegativeScale2(itemSnap.lineTotal(), "item.lineTotal"));
                items.add(item);
            }
            List<InvoiceItem> savedItems = items.isEmpty() ? List.of() : invoiceItemRepository.saveAllAndFlush(items);

            return new InvoiceCreationResult(responseMapper.toResponse(saved, savedItems, List.of()), true);
        });
    }

    @Transactional(readOnly = true)
    public InvoiceResponse getBySource(InvoiceSourceType sourceType, UUID sourceId, Authentication authentication) {
        FinancePrincipal.requireUserId(authentication);
        FinancePrincipal.assertCanReadSource(authentication, sourceType.name());
        Invoice invoice = invoiceRepository.findByInvoiceTypeAndReferenceId(sourceType.name(), sourceId)
                .orElseThrow(this::invoiceNotFound);
        return loadFullResponse(invoice);
    }

    @Transactional(readOnly = true)
    public InvoiceResponse getById(UUID invoiceId, Authentication authentication) {
        FinancePrincipal.requireUserId(authentication);
        Invoice invoice = invoiceRepository.findById(invoiceId)
                .orElseThrow(this::invoiceNotFound);
        FinancePrincipal.assertCanReadSource(authentication, invoice.getInvoiceType());
        return loadFullResponse(invoice);
    }

    @Transactional(readOnly = true)
    public PaymentStatusResponse getPaymentStatusBySource(
            InvoiceSourceType sourceType,
            UUID sourceId,
            Authentication authentication
    ) {
        FinancePrincipal.requireUserId(authentication);
        FinancePrincipal.assertCanReadSource(authentication, sourceType.name());
        Invoice invoice = invoiceRepository.findByInvoiceTypeAndReferenceId(sourceType.name(), sourceId)
                .orElseThrow(this::invoiceNotFound);
        return responseMapper.toPaymentStatus(invoice);
    }

    private InvoiceResponse loadFullResponse(Invoice invoice) {
        List<InvoiceItem> items = invoiceItemRepository.findByInvoiceIdOrderByItemIdAsc(invoice.getInvoiceId());
        List<FinanceTransaction> transactions = transactionRepository
                .findByInvoiceIdOrderByTransactionDateAscTransactionIdAsc(invoice.getInvoiceId());
        return responseMapper.toResponse(invoice, items, transactions);
    }

    private FinanceSourceReader findReader(InvoiceSourceType sourceType) {
        return sourceReaders.stream()
                .filter(reader -> reader.supports(sourceType))
                .findFirst()
                .orElseThrow(() -> new FinanceException(HttpStatus.SERVICE_UNAVAILABLE, "SOURCE_ADAPTER_UNAVAILABLE",
                        "Chưa cấu hình adapter đọc dữ liệu nguồn cho " + sourceType + "."));
    }

    private void validateSnapshot(CreateInvoiceRequest request, FinanceSourceSnapshot snapshot) {
        if (snapshot == null) {
            throw new FinanceException(HttpStatus.BAD_GATEWAY, "SOURCE_SNAPSHOT_MISSING",
                    "Không nhận được dữ liệu hóa đơn từ hệ thống nguồn.");
        }
        if (snapshot.sourceType() != request.sourceType() || !request.sourceId().equals(snapshot.sourceId())) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Snapshot trả về không khớp định danh nguồn yêu cầu.");
        }
        if (snapshot.sourceReferenceNumber() == null || snapshot.sourceReferenceNumber().isBlank()) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Thiếu số chứng từ tham chiếu từ nguồn.");
        }

        // Kiểm source/revision/version theo từng loại nguồn
        if (request.sourceType() == InvoiceSourceType.SERVICE_REPAIR) {
            if (snapshot.sourceRevisionId() == null || snapshot.sourceVersion() == null || snapshot.sourceVersion() <= 0) {
                throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                        "Hóa đơn Workshop bắt buộc có quotationId và quotationVersion hợp lệ.");
            }
            if (snapshot.customerId() == null) {
                throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                        "Hóa đơn Workshop bắt buộc có customerId.");
            }
            if (request.sourceRevisionId() != null && !request.sourceRevisionId().equals(snapshot.sourceRevisionId())) {
                throw new FinanceException(HttpStatus.CONFLICT, "SOURCE_REVISION_MISMATCH",
                        "Phiên bản báo giá Workshop không khớp với dữ liệu hiện hành.");
            }
        } else if (request.sourceType() == InvoiceSourceType.PARTS_RETAIL) {
            if (request.sourceRevisionId() != null) {
                throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_SOURCE_REQUEST",
                        "PARTS_RETAIL không hỗ trợ sourceRevisionId.");
            }
            if (snapshot.sourceRevisionId() != null) {
                throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                        "Snapshot PARTS_RETAIL không được mang sourceRevisionId.");
            }
        }

        if (request.sourceRevisionId() != null && !request.sourceRevisionId().equals(snapshot.sourceRevisionId())) {
            throw new FinanceException(HttpStatus.CONFLICT, "SOURCE_REVISION_MISMATCH",
                    "Phiên bản chứng từ nguồn không khớp với yêu cầu.");
        }
        if (!"VND".equals(snapshot.currency())) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_CURRENCY",
                    "Hệ thống chỉ hỗ trợ đơn vị tiền tệ VND.");
        }
        if (snapshot.sourceFingerprint() == null || snapshot.sourceFingerprint().isBlank()) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Thiếu fingerprint xác thực từ nguồn.");
        }
        if (snapshot.taxRate() == null || snapshot.taxAmount() == null) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "SOURCE_TAX_UNSPECIFIED",
                    "Nguồn chưa xác định rõ thuế suất hoặc tiền thuế.");
        }

        BigDecimal subtotal = MoneyUtils.requireNonNegativeScale2(snapshot.subtotal(), "subtotal");
        MoneyUtils.requireTaxRate(snapshot.taxRate(), "taxRate");
        BigDecimal taxAmount = MoneyUtils.requireNonNegativeScale2(snapshot.taxAmount(), "taxAmount");
        BigDecimal finalAmount = MoneyUtils.requireNonNegativeScale2(snapshot.finalAmount(), "finalAmount");
        if (subtotal.add(taxAmount).compareTo(finalAmount) != 0) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Tổng tiền nguồn không khớp (subtotal + taxAmount != finalAmount).");
        }

        // Items không null/rỗng; đối chiếu thống nhất lineTotal = unitPrice * quantity + taxAmount (đã gồm thuế)
        if (snapshot.items() == null || snapshot.items().isEmpty()) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Snapshot nguồn bắt buộc có ít nhất một dòng chi tiết.");
        }
        BigDecimal sumNet = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal sumTax = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal sumTotal = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        for (FinanceSourceItemSnapshot item : snapshot.items()) {
            if (item == null || item.itemType() == null
                    || item.description() == null || item.description().isBlank()
                    || item.quantity() <= 0) {
                throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                        "Dòng chi tiết hóa đơn nguồn không hợp lệ.");
            }
            BigDecimal unitPrice = MoneyUtils.requireNonNegativeScale2(item.unitPrice(), "item.unitPrice");
            MoneyUtils.requireTaxRate(item.taxRate(), "item.taxRate");
            BigDecimal itemTax = MoneyUtils.requireNonNegativeScale2(item.taxAmount(), "item.taxAmount");
            BigDecimal lineTotal = MoneyUtils.requireNonNegativeScale2(item.lineTotal(), "item.lineTotal");

            BigDecimal lineNet = unitPrice.multiply(BigDecimal.valueOf(item.quantity())).setScale(2, RoundingMode.HALF_UP);
            if (lineNet.add(itemTax).compareTo(lineTotal) != 0) {
                throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                        "Tổng dòng chi tiết không khớp (quantity * unitPrice + taxAmount != lineTotal).");
            }
            sumNet = sumNet.add(lineNet);
            sumTax = sumTax.add(itemTax);
            sumTotal = sumTotal.add(lineTotal);
        }

        if (sumNet.compareTo(subtotal) != 0 || sumTax.compareTo(taxAmount) != 0 || sumTotal.compareTo(finalAmount) != 0) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Tổng các dòng chi tiết không khớp với subtotal, taxAmount hoặc finalAmount của nguồn.");
        }
    }

    private String normalizeOptionalKey(String key) {
        if (key == null) {
            return null;
        }
        String trimmed = key.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > 128) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_IDEMPOTENCY_KEY",
                    "Idempotency-Key không được vượt quá 128 ký tự.");
        }
        return trimmed;
    }

    private String generateInvoiceNumber() {
        String datePart = LocalDate.now(ZoneOffset.UTC).format(INVOICE_DATE_FMT);
        String randomPart = UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
        return "FIN-" + datePart + "-" + randomPart;
    }

    private FinanceException invoiceNotFound() {
        return new FinanceException(HttpStatus.NOT_FOUND, "INVOICE_NOT_FOUND", "Không tìm thấy hóa đơn.");
    }
}
