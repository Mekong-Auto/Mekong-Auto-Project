package com.mekong.finance.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import java.util.Set;
import java.util.UUID;

/**
 * Adapter đọc snapshot read-only từ Workshop qua GET /job-cards/{id} và GET /job-cards/{id}/quotations.
 * Fail-closed khi nguồn chưa cung cấp taxRate tường minh hoặc tổng net/tax/gross các dòng không khớp hóa đơn.
 */
@Component
public class WorkshopFinanceSourceReader implements FinanceSourceReader {

    private static final String SOURCE_LABEL = "Workshop";
    private static final Set<String> CHECKOUT_READY_STATUSES = Set.of("QC_PASSED", "PAYMENT_PENDING");

    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public WorkshopFinanceSourceReader(
            @Qualifier("workshopSourceRestClient") RestClient restClient,
            ObjectMapper objectMapper) {
        this.restClient = restClient;
        this.objectMapper = objectMapper;
    }

    @Override
    public boolean supports(InvoiceSourceType sourceType) {
        return sourceType == InvoiceSourceType.SERVICE_REPAIR;
    }

    @Override
    public FinanceSourceSnapshot readSnapshot(
            InvoiceSourceType sourceType,
            UUID sourceId,
            UUID requestedRevisionId) {
        if (!supports(sourceType) || sourceId == null) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_SOURCE_REQUEST",
                    "Yêu cầu đọc nguồn Workshop không hợp lệ.");
        }

        WorkshopJobCardDto jobCard = SourceHttpSupport.getJson(
                restClient,
                SOURCE_LABEL,
                "/api/v1/services/job-cards/{id}",
                WorkshopJobCardDto.class,
                sourceId);

        validateJobCard(jobCard, sourceId, requestedRevisionId);

        WorkshopQuotationDto[] quotations = SourceHttpSupport.getJson(
                restClient,
                SOURCE_LABEL,
                "/api/v1/services/job-cards/{id}/quotations",
                WorkshopQuotationDto[].class,
                sourceId);

        WorkshopQuotationDto currentQuotation = selectAndValidateCurrentApprovedQuotation(
                jobCard, quotations);

        // Nguồn Workshop hiện tại (ServiceQuotation) chưa trả taxRate tường minh -> fail-closed
        if (currentQuotation.taxRate() == null) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "SOURCE_TAX_UNSPECIFIED",
                    "Nguồn Workshop chưa cung cấp trường taxRate xác nhận; Finance không tự suy luận hoặc mặc định VAT.");
        }

        BigDecimal laborCost = MoneyUtils.requireNonNegativeScale2(
                currentQuotation.totalLaborCost(), "totalLaborCost");
        BigDecimal partsCost = MoneyUtils.requireNonNegativeScale2(
                currentQuotation.totalPartsCost(), "totalPartsCost");
        BigDecimal inspectionFee = currentQuotation.totalInspectionFee() == null
                ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
                : MoneyUtils.requireNonNegativeScale2(
                        currentQuotation.totalInspectionFee(), "totalInspectionFee");
        BigDecimal subtotal = laborCost.add(partsCost).add(inspectionFee).setScale(2, RoundingMode.HALF_UP);
        BigDecimal taxRate = MoneyUtils.requireTaxRate(currentQuotation.taxRate(), "taxRate");
        BigDecimal taxAmount = MoneyUtils.requireNonNegativeScale2(
                currentQuotation.taxAmount(), "taxAmount");
        BigDecimal grandTotal = MoneyUtils.requireNonNegativeScale2(
                currentQuotation.grandTotal(), "grandTotal");

        if (subtotal.add(taxAmount).compareTo(grandTotal) != 0) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Tổng tiền báo giá Workshop không khớp (subtotal + taxAmount != grandTotal).");
        }

        List<FinanceSourceItemSnapshot> items = buildAndVerifyItems(
                currentQuotation, laborCost, partsCost, inspectionFee, subtotal, taxRate, taxAmount, grandTotal);

        String fingerprint = buildFingerprint(
                jobCard, currentQuotation, subtotal, taxRate, taxAmount, grandTotal, items);

        return new FinanceSourceSnapshot(
                InvoiceSourceType.SERVICE_REPAIR,
                jobCard.id(),
                currentQuotation.id(),
                currentQuotation.quotationVersion(),
                "SRV-" + jobCard.jobCardNumber().trim(),
                jobCard.customerId(),
                "VND",
                subtotal,
                taxRate,
                taxAmount,
                grandTotal,
                items,
                fingerprint);
    }

    private void validateJobCard(
            WorkshopJobCardDto jobCard,
            UUID expectedJobCardId,
            UUID requestedRevisionId) {
        if (!expectedJobCardId.equals(jobCard.id())) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Job Card trả về từ Workshop không khớp ID yêu cầu.");
        }
        if (jobCard.jobCardNumber() == null || jobCard.jobCardNumber().isBlank()) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Job Card thiếu mã số chứng từ.");
        }
        if (jobCard.customerId() == null) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Job Card thiếu thông tin khách hàng.");
        }
        if (jobCard.status() == null || !CHECKOUT_READY_STATUSES.contains(jobCard.status())) {
            throw new FinanceException(HttpStatus.CONFLICT, "SOURCE_INVALID_STATE",
                    "Job Card phải ở trạng thái QC_PASSED hoặc PAYMENT_PENDING để lập hóa đơn.");
        }
        if (jobCard.currentQuotationId() == null) {
            throw new FinanceException(HttpStatus.CONFLICT, "SOURCE_QUOTATION_MISSING",
                    "Job Card chưa có báo giá hiện hành.");
        }
        if (requestedRevisionId != null && !requestedRevisionId.equals(jobCard.currentQuotationId())) {
            throw new FinanceException(HttpStatus.CONFLICT, "SOURCE_REVISION_MISMATCH",
                    "Báo giá yêu cầu không khớp currentQuotationId của Job Card.");
        }
    }

    private WorkshopQuotationDto selectAndValidateCurrentApprovedQuotation(
            WorkshopJobCardDto jobCard,
            WorkshopQuotationDto[] quotations) {
        int currentCount = 0;
        for (WorkshopQuotationDto q : quotations) {
            if (q == null) {
                throw new FinanceException(HttpStatus.BAD_GATEWAY, "INVALID_SOURCE_RESPONSE",
                        "Danh sách báo giá Workshop chứa phần tử null.");
            }
            if (Boolean.TRUE.equals(q.current())) {
                currentCount++;
            }
        }
        if (currentCount > 1) {
            throw new FinanceException(HttpStatus.CONFLICT, "INVALID_SOURCE_SNAPSHOT",
                    "Workshop trả về nhiều báo giá cùng đánh dấu current.");
        }

        UUID currentQuotationId = jobCard.currentQuotationId();
        WorkshopQuotationDto matched = null;
        for (WorkshopQuotationDto q : quotations) {
            if (currentQuotationId.equals(q.id())) {
                matched = q;
                break;
            }
        }
        if (matched == null) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "SOURCE_QUOTATION_MISSING",
                    "Không tìm thấy báo giá hiện hành khớp currentQuotationId trên Workshop.");
        }
        if (!jobCard.id().equals(matched.jobCardId())) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Báo giá hiện hành không thuộc Job Card yêu cầu.");
        }
        if (!Boolean.TRUE.equals(matched.current())) {
            throw new FinanceException(HttpStatus.CONFLICT, "SOURCE_REVISION_MISMATCH",
                    "Báo giá được trỏ không còn là bản current trên Workshop.");
        }
        if (!"APPROVED".equalsIgnoreCase(matched.status())) {
            throw new FinanceException(HttpStatus.CONFLICT, "SOURCE_QUOTATION_NOT_APPROVED",
                    "Báo giá hiện hành chưa ở trạng thái APPROVED.");
        }
        if (matched.quotationVersion() == null || matched.quotationVersion() < 1) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Báo giá hiện hành thiếu quotationVersion hợp lệ.");
        }
        return matched;
    }

    private List<FinanceSourceItemSnapshot> buildAndVerifyItems(
            WorkshopQuotationDto quotation,
            BigDecimal laborCost,
            BigDecimal partsCost,
            BigDecimal inspectionFee,
            BigDecimal invoiceSubtotal,
            BigDecimal invoiceTaxRate,
            BigDecimal invoiceTaxAmount,
            BigDecimal invoiceGrandTotal) {
        List<FinanceSourceItemSnapshot> result = new ArrayList<>();
        if (laborCost.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal laborTax = laborCost.multiply(invoiceTaxRate).setScale(2, RoundingMode.HALF_UP);
            result.add(new FinanceSourceItemSnapshot(
                    InvoiceItemType.LABOR,
                    "Chi phí nhân công dịch vụ",
                    1,
                    laborCost,
                    invoiceTaxRate,
                    laborTax,
                    laborCost.add(laborTax).setScale(2, RoundingMode.HALF_UP)));
        }
        if (inspectionFee.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal inspectionTax = inspectionFee.multiply(invoiceTaxRate).setScale(2, RoundingMode.HALF_UP);
            result.add(new FinanceSourceItemSnapshot(
                    InvoiceItemType.SERVICE_FEE,
                    "Phí kiểm tra",
                    1,
                    inspectionFee,
                    invoiceTaxRate,
                    inspectionTax,
                    inspectionFee.add(inspectionTax).setScale(2, RoundingMode.HALF_UP)));
        }

        List<WorkshopQuotationPartDto> parsedParts = parsePartsItems(quotation.partsItems());
        if (!parsedParts.isEmpty()) {
            BigDecimal parsedPartsSum = BigDecimal.ZERO;
            for (WorkshopQuotationPartDto part : parsedParts) {
                if (part == null || part.quantity() == null || part.quantity() <= 0 || part.unitPrice() == null) {
                    throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                            "Chi tiết phụ tùng trong báo giá Workshop không hợp lệ.");
                }
                BigDecimal unitPrice = MoneyUtils.requireNonNegativeScale2(part.unitPrice(), "part.unitPrice");
                BigDecimal netLine = unitPrice.multiply(BigDecimal.valueOf(part.quantity()))
                        .setScale(2, RoundingMode.HALF_UP);
                parsedPartsSum = parsedPartsSum.add(netLine);
                BigDecimal lineTax = netLine.multiply(invoiceTaxRate).setScale(2, RoundingMode.HALF_UP);
                String desc = part.partName() != null && !part.partName().isBlank()
                        ? part.partName().trim()
                        : Objects.toString(part.partNumber(), "Phụ tùng sửa chữa");
                result.add(new FinanceSourceItemSnapshot(
                        InvoiceItemType.PART,
                        desc,
                        part.quantity(),
                        unitPrice,
                        invoiceTaxRate,
                        lineTax,
                        netLine.add(lineTax).setScale(2, RoundingMode.HALF_UP)));
            }
            if (parsedPartsSum.compareTo(partsCost) != 0) {
                throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                        "Tổng tiền chi tiết phụ tùng không khớp totalPartsCost của báo giá.");
            }
        } else if (partsCost.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal partsTax = partsCost.multiply(invoiceTaxRate).setScale(2, RoundingMode.HALF_UP);
            result.add(new FinanceSourceItemSnapshot(
                    InvoiceItemType.PART,
                    "Phụ tùng theo báo giá",
                    1,
                    partsCost,
                    invoiceTaxRate,
                    partsTax,
                    partsCost.add(partsTax).setScale(2, RoundingMode.HALF_UP)));
        }

        if (result.isEmpty() && invoiceGrandTotal.compareTo(BigDecimal.ZERO) == 0) {
            result.add(new FinanceSourceItemSnapshot(
                    InvoiceItemType.SERVICE_FEE,
                    "Dịch vụ bảo dưỡng / sửa chữa (0đ)",
                    1,
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                    invoiceTaxRate,
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)));
        }

        verifyItemTotalsInvariant(result, invoiceSubtotal, invoiceTaxAmount, invoiceGrandTotal);
        return result;
    }

    private void verifyItemTotalsInvariant(
            List<FinanceSourceItemSnapshot> items,
            BigDecimal invoiceSubtotal,
            BigDecimal invoiceTaxAmount,
            BigDecimal invoiceGrandTotal) {
        BigDecimal sumNet = BigDecimal.ZERO;
        BigDecimal sumTax = BigDecimal.ZERO;
        BigDecimal sumGross = BigDecimal.ZERO;
        for (FinanceSourceItemSnapshot item : items) {
            BigDecimal net = item.unitPrice().multiply(BigDecimal.valueOf(item.quantity()))
                    .setScale(2, RoundingMode.HALF_UP);
            sumNet = sumNet.add(net);
            sumTax = sumTax.add(item.taxAmount());
            sumGross = sumGross.add(item.lineTotal());
        }
        if (sumNet.compareTo(invoiceSubtotal) != 0
                || sumTax.compareTo(invoiceTaxAmount) != 0
                || sumGross.compareTo(invoiceGrandTotal) != 0) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    "Tổng net/tax/gross các dòng không khớp tổng hóa đơn (không tự phân bổ chênh lệch làm tròn).");
        }
    }

    private List<WorkshopQuotationPartDto> parsePartsItems(String rawJson) {
        if (rawJson == null || rawJson.isBlank() || "[]".equals(rawJson.trim())) {
            return List.of();
        }
        if ("null".equals(rawJson.trim())) {
            throw new FinanceException(HttpStatus.BAD_GATEWAY, "INVALID_SOURCE_RESPONSE",
                    "Trường partsItems từ Workshop không được là JSON null.");
        }
        try {
            List<WorkshopQuotationPartDto> parsed = objectMapper.readValue(rawJson, new TypeReference<>() {});
            if (parsed == null) {
                throw new FinanceException(HttpStatus.BAD_GATEWAY, "INVALID_SOURCE_RESPONSE",
                        "Danh sách phụ tùng Workshop không hợp lệ.");
            }
            return parsed;
        } catch (JsonProcessingException ex) {
            throw new FinanceException(HttpStatus.BAD_GATEWAY, "INVALID_SOURCE_RESPONSE",
                    "Danh sách phụ tùng trong báo giá Workshop không đúng định dạng JSON.");
        }
    }

    private String buildFingerprint(
            WorkshopJobCardDto jobCard,
            WorkshopQuotationDto quotation,
            BigDecimal subtotal,
            BigDecimal taxRate,
            BigDecimal taxAmount,
            BigDecimal grandTotal,
            List<FinanceSourceItemSnapshot> items) {
        List<String> canonicalItems = items.stream()
                .map(i -> i.itemType() + ":" + i.description() + ":" + i.quantity() + ":"
                        + i.unitPrice().toPlainString() + ":" + i.taxRate().toPlainString() + ":"
                        + i.taxAmount().toPlainString() + ":" + i.lineTotal().toPlainString())
                .sorted(Comparator.naturalOrder())
                .toList();
        String raw = String.join("|",
                InvoiceSourceType.SERVICE_REPAIR.name(),
                jobCard.id().toString(),
                quotation.id().toString(),
                String.valueOf(quotation.quotationVersion()),
                quotation.status(),
                subtotal.toPlainString(),
                taxRate.toPlainString(),
                taxAmount.toPlainString(),
                grandTotal.toPlainString(),
                String.join(";", canonicalItems));
        return SourceHttpSupport.sha256Hex(raw);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record WorkshopJobCardDto(
            UUID id,
            String jobCardNumber,
            UUID customerId,
            String status,
            UUID currentQuotationId
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record WorkshopQuotationDto(
            UUID id,
            UUID jobCardId,
            BigDecimal totalLaborCost,
            BigDecimal totalPartsCost,
            BigDecimal totalInspectionFee,
            BigDecimal taxRate,
            BigDecimal taxAmount,
            BigDecimal grandTotal,
            Boolean current,
            String partsItems,
            Integer quotationVersion,
            String status
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record WorkshopQuotationPartDto(
            String partNumber,
            String partName,
            Integer quantity,
            BigDecimal unitPrice
    ) {
    }
}
