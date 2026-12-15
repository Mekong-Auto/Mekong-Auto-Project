package com.mekong.finance.service;

import com.mekong.finance.dto.RecordPaymentRequest;
import com.mekong.finance.source.FinanceSourceItemSnapshot;
import com.mekong.finance.source.FinanceSourceSnapshot;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class CanonicalHashService {

    public String hashInvoiceSnapshot(FinanceSourceSnapshot snapshot) {
        List<String> itemParts = snapshot.items().stream()
                .map(this::formatItem)
                .sorted(Comparator.naturalOrder())
                .toList();

        String canonical = String.join("|",
                String.valueOf(snapshot.sourceType()),
                String.valueOf(snapshot.sourceId()),
                Objects.toString(snapshot.sourceRevisionId(), "NULL"),
                Objects.toString(snapshot.sourceVersion(), "NULL"),
                Objects.toString(snapshot.sourceReferenceNumber(), "NULL"),
                Objects.toString(snapshot.customerId(), "NULL"),
                Objects.toString(snapshot.currency(), "NULL"),
                MoneyUtils.requireNonNegativeScale2(snapshot.subtotal(), "subtotal").toPlainString(),
                MoneyUtils.requireTaxRate(snapshot.taxRate(), "taxRate").toPlainString(),
                MoneyUtils.requireNonNegativeScale2(snapshot.taxAmount(), "taxAmount").toPlainString(),
                MoneyUtils.requireNonNegativeScale2(snapshot.finalAmount(), "finalAmount").toPlainString(),
                Objects.toString(snapshot.sourceFingerprint(), "NULL"),
                itemParts.stream().collect(Collectors.joining(";"))
        );
        return sha256Hex(canonical);
    }

    public String hashPaymentRequest(UUID invoiceId, RecordPaymentRequest request, BigDecimal normalizedAmount) {
        String canonical = String.join("|",
                invoiceId.toString(),
                request.paymentPurpose().name(),
                normalizedAmount.toPlainString(),
                request.currency(),
                request.paymentMethod().name()
        );
        return sha256Hex(canonical);
    }

    private String formatItem(FinanceSourceItemSnapshot item) {
        return String.join(":",
                String.valueOf(item.itemType()),
                Objects.toString(item.description(), ""),
                String.valueOf(item.quantity()),
                MoneyUtils.requireNonNegativeScale2(item.unitPrice(), "item.unitPrice").toPlainString(),
                MoneyUtils.requireTaxRate(item.taxRate(), "item.taxRate").toPlainString(),
                MoneyUtils.requireNonNegativeScale2(item.taxAmount(), "item.taxAmount").toPlainString(),
                MoneyUtils.requireNonNegativeScale2(item.lineTotal(), "item.lineTotal").toPlainString()
        );
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }
}
