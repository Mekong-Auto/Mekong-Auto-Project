package com.mekong.finance.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.mekong.finance.domain.InvoiceItemType;
import com.mekong.finance.domain.InvoiceSourceType;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.service.MoneyUtils;
import com.mekong.finance.source.FinanceSourceItemSnapshot;
import com.mekong.finance.source.FinanceSourceReader;
import com.mekong.finance.source.FinanceSourceSnapshot;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Adapter đọc snapshot read-only từ Parts qua GET /api/v1/parts/counter-sales/{saleId}.
 * Không tự tính VAT khi nguồn chưa có chính sách/dữ liệu thuế xác nhận.
 * Không cộng VAT hai lần và không tự phân bổ chênh lệch làm tròn.
 * Không trừ, giữ hay xuất kho từ Finance.
 */
@Component
public class PartsFinanceSourceReader implements FinanceSourceReader {

    private static final String SOURCE_LABEL = "Parts";

    private final RestClient restClient;

    public PartsFinanceSourceReader(@Qualifier("partsSourceRestClient") RestClient restClient) {
        this.restClient = restClient;
    }

    @Override
    public boolean supports(InvoiceSourceType sourceType) {
        return sourceType == InvoiceSourceType.PARTS_RETAIL;
    }

    @Override
    public FinanceSourceSnapshot readSnapshot(
            InvoiceSourceType sourceType,
            UUID sourceId,
            UUID requestedRevisionId) {
        if (!supports(sourceType) || sourceId == null) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_SOURCE_REQUEST",
                    "Yêu cầu đọc nguồn Parts không hợp lệ.");
        }

        PartsApiEnvelopeDto envelope = SourceHttpSupport.getJson(
                restClient,
                SOURCE_LABEL,
                "/api/v1/parts/counter-sales/{saleId}",
                PartsApiEnvelopeDto.class,
                sourceId);

        if (!Boolean.TRUE.equals(envelope.success()) || envelope.data() == null) {
            throw new FinanceException(HttpStatus.BAD_GATEWAY, "INVALID_SOURCE_RESPONSE",
                    "Envelope trả về từ Parts không hợp lệ hoặc thiếu dữ liệu.");
        }

        PartsCounterSaleDto sale = envelope.data();
        validateCounterSale(sale, sourceId);

        // Không tự tính VAT khi Parts chưa cung cấp chính sách/dữ liệu thuế xác nhận
        if (sale.subtotal() == null || sale.taxRate() == null || sale.taxAmount() == null) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "SOURCE_TAX_UNSPECIFIED",
                    "Nguồn Parts POS chưa cung cấp thuế suất và tiền thuế xác nhận; Finance không tự tính VAT.");
        }

        BigDecimal subtotal = MoneyUtils.requireNonNegativeScale2(sale.subtotal(), "subtotal");
        BigDecimal taxRate = MoneyUtils.requireTaxRate(sale.taxRate(), "taxRate");
        BigDecimal taxAmount = MoneyUtils.requireNonNegativeScale2(sale.taxAmount(), "taxAmount");
        BigDecimal finalAmount = MoneyUtils.requireNonNegativeScale2(sale.totalAmount(), "totalAmount");
        if (subtotal.add(taxAmount).compareTo(finalAmount) != 0) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Tổng tiền nguồn Parts không khớp (subtotal + taxAmount != totalAmount).");
        }

        List<FinanceSourceItemSnapshot> items = buildAndVerifyItems(
                sale, subtotal, taxRate, taxAmount, finalAmount);

        String fingerprint = buildFingerprint(sale, subtotal, taxRate, taxAmount, finalAmount, items);

        return new FinanceSourceSnapshot(
                InvoiceSourceType.PARTS_RETAIL,
                sale.saleId(),
                null,
                null,
                sale.saleNumber().trim(),
                sale.customerId(),
                "VND",
                subtotal,
                taxRate,
                taxAmount,
                finalAmount,
                items,
                fingerprint);
    }

    private void validateCounterSale(PartsCounterSaleDto sale, UUID expectedSaleId) {
        if (!expectedSaleId.equals(sale.saleId())) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Phiếu bán lẻ trả về từ Parts không khớp saleId yêu cầu.");
        }
        if (sale.saleNumber() == null || sale.saleNumber().isBlank()) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Phiếu bán lẻ Parts thiếu saleNumber.");
        }
        if (sale.items() == null || sale.items().isEmpty()) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Phiếu bán lẻ Parts không có dòng phụ tùng nào.");
        }
        MoneyUtils.requireNonNegativeScale2(sale.totalAmount(), "totalAmount");
        for (PartsCounterSaleItemDto item : sale.items()) {
            if (item == null || item.quantity() == null || item.quantity() <= 0
                    || item.unitPrice() == null || item.totalPrice() == null) {
                throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                        "Dòng phụ tùng trong phiếu bán lẻ Parts không hợp lệ.");
            }
            BigDecimal unitPrice = MoneyUtils.requireNonNegativeScale2(item.unitPrice(), "item.unitPrice");
            BigDecimal lineTotal = MoneyUtils.requireNonNegativeScale2(item.totalPrice(), "item.totalPrice");
            BigDecimal expectedNet = unitPrice.multiply(BigDecimal.valueOf(item.quantity()))
                    .setScale(2, RoundingMode.HALF_UP);
            if (expectedNet.compareTo(lineTotal) != 0) {
                throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                        "Thành tiền dòng phụ tùng Parts không khớp (quantity * unitPrice != totalPrice).");
            }
        }
    }

    private List<FinanceSourceItemSnapshot> buildAndVerifyItems(
            PartsCounterSaleDto sale,
            BigDecimal invoiceSubtotal,
            BigDecimal invoiceTaxRate,
            BigDecimal invoiceTaxAmount,
            BigDecimal invoiceFinalAmount) {
        List<FinanceSourceItemSnapshot> items = new ArrayList<>();
        BigDecimal sumNet = BigDecimal.ZERO;
        BigDecimal sumTax = BigDecimal.ZERO;
        BigDecimal sumGross = BigDecimal.ZERO;

        for (PartsCounterSaleItemDto item : sale.items()) {
            BigDecimal unitPrice = MoneyUtils.requireNonNegativeScale2(item.unitPrice(), "item.unitPrice");
            BigDecimal netLine = MoneyUtils.requireNonNegativeScale2(item.totalPrice(), "item.totalPrice");
            BigDecimal lineTax = item.taxAmount() != null
                    ? MoneyUtils.requireNonNegativeScale2(item.taxAmount(), "item.taxAmount")
                    : netLine.multiply(invoiceTaxRate).setScale(2, RoundingMode.HALF_UP);
            BigDecimal grossLine = netLine.add(lineTax).setScale(2, RoundingMode.HALF_UP);

            sumNet = sumNet.add(netLine);
            sumTax = sumTax.add(lineTax);
            sumGross = sumGross.add(grossLine);

            String desc = item.partName() != null && !item.partName().isBlank()
                    ? item.partName().trim()
                    : Objects.toString(item.partNumber(), "Phụ tùng bán lẻ");
            items.add(new FinanceSourceItemSnapshot(
                    InvoiceItemType.PART,
                    desc,
                    item.quantity(),
                    unitPrice,
                    invoiceTaxRate,
                    lineTax,
                    grossLine));
        }

        // Không cộng VAT lần hai vào dòng đã gồm VAT và không tự phân bổ chênh lệch làm tròn
        if (sumNet.compareTo(invoiceSubtotal) != 0
                || sumTax.compareTo(invoiceTaxAmount) != 0
                || sumGross.compareTo(invoiceFinalAmount) != 0) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Tổng net/tax/gross các dòng Parts không khớp hóa đơn (không cộng VAT hai lần hoặc tự phân bổ làm tròn).");
        }
        return items;
    }

    private String buildFingerprint(
            PartsCounterSaleDto sale,
            BigDecimal subtotal,
            BigDecimal taxRate,
            BigDecimal taxAmount,
            BigDecimal finalAmount,
            List<FinanceSourceItemSnapshot> items) {
        List<String> canonicalItems = items.stream()
                .map(i -> i.itemType() + ":" + i.description() + ":" + i.quantity() + ":"
                        + i.unitPrice().toPlainString() + ":" + i.taxRate().toPlainString() + ":"
                        + i.taxAmount().toPlainString() + ":" + i.lineTotal().toPlainString())
                .sorted(Comparator.naturalOrder())
                .toList();
        String raw = String.join("|",
                InvoiceSourceType.PARTS_RETAIL.name(),
                sale.saleId().toString(),
                sale.saleNumber().trim(),
                Objects.toString(sale.customerId(), "WALK_IN"),
                subtotal.toPlainString(),
                taxRate.toPlainString(),
                taxAmount.toPlainString(),
                finalAmount.toPlainString(),
                String.join(";", canonicalItems));
        return SourceHttpSupport.sha256Hex(raw);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record PartsApiEnvelopeDto(
            Boolean success,
            String message,
            PartsCounterSaleDto data
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record PartsCounterSaleDto(
            UUID saleId,
            String saleNumber,
            String requestId,
            UUID customerId,
            UUID warehouseStaffId,
            BigDecimal subtotal,
            BigDecimal taxRate,
            BigDecimal taxAmount,
            BigDecimal totalAmount,
            List<PartsCounterSaleItemDto> items
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record PartsCounterSaleItemDto(
            UUID itemId,
            UUID partId,
            String partNumber,
            String partName,
            Integer quantity,
            BigDecimal unitPrice,
            BigDecimal taxAmount,
            BigDecimal totalPrice
    ) {
    }
}
