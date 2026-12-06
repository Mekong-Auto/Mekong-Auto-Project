package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.entity.ContractItemType;
import com.mekong.sales.entity.SalesContractItem;
import com.mekong.sales.entity.SalesQuotation;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.service.ContractItemSnapshotPolicy;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ContractItemSnapshotPolicyTest {

    private static SalesQuotation quotation(
            String code,
            Integer variantId,
            String basePrice,
            String discount,
            String accessories,
            String insurance,
            String registrationFee) {
        SalesQuotation q = new SalesQuotation();
        q.setQuotationCode(code);
        q.setVariantId(variantId);
        q.setBasePrice(basePrice == null ? null : new BigDecimal(basePrice));
        q.setDiscountAmount(discount == null ? null : new BigDecimal(discount));
        q.setAccessoriesAmount(accessories == null ? null : new BigDecimal(accessories));
        q.setInsuranceEstimated(insurance == null ? null : new BigDecimal(insurance));
        q.setRegistrationFeeEstimated(registrationFee == null ? null : new BigDecimal(registrationFee));
        return q;
    }

    @Test
    void createsThreeItemsExcludingRegistrationFeeAndSatisfiesInvariants() {
        UUID contractId = UUID.randomUUID();
        SalesQuotation q = quotation(
                "  QT-2026-0001  ",
                42,
                "850000000.00",
                "25000000.00",
                "15000000.00",
                "12000000.00",
                "90000000.00");
        BigDecimal contractTotal = new BigDecimal("852000000.00");

        List<SalesContractItem> items = ContractItemSnapshotPolicy.createSnapshot(contractId, q, contractTotal);

        assertThat(items).hasSize(3);
        assertThatThrownBy(() -> items.add(items.get(0)))
                .isInstanceOf(UnsupportedOperationException.class);

        SalesContractItem vehicle = items.get(0);
        assertThat(vehicle.getId()).isNull();
        assertThat(vehicle.getContractId()).isEqualTo(contractId);
        assertThat(vehicle.getItemType()).isEqualTo(ContractItemType.VEHICLE);
        assertThat(vehicle.getItemName()).isEqualTo("Xe theo báo giá QT-2026-0001");
        assertThat(vehicle.getQuantity()).isEqualTo(1);
        assertThat(vehicle.getUnitPrice()).isEqualTo(new BigDecimal("850000000.00"));
        assertThat(vehicle.getDiscountAmount()).isEqualTo(new BigDecimal("25000000.00"));
        assertThat(vehicle.getLineTotal()).isEqualTo(new BigDecimal("825000000.00"));
        assertThat(vehicle.getPromotionId()).isNull();

        SalesContractItem accessory = items.get(1);
        assertThat(accessory.getItemType()).isEqualTo(ContractItemType.ACCESSORY);
        assertThat(accessory.getItemName()).isEqualTo("Tổng phụ kiện theo báo giá");
        assertThat(accessory.getQuantity()).isEqualTo(1);
        assertThat(accessory.getUnitPrice()).isEqualTo(new BigDecimal("15000000.00"));
        assertThat(accessory.getDiscountAmount()).isEqualTo(new BigDecimal("0.00"));
        assertThat(accessory.getLineTotal()).isEqualTo(new BigDecimal("15000000.00"));
        assertThat(accessory.getPromotionId()).isNull();

        SalesContractItem insurance = items.get(2);
        assertThat(insurance.getItemType()).isEqualTo(ContractItemType.INSURANCE);
        assertThat(insurance.getItemName()).isEqualTo("Tổng bảo hiểm ước tính theo báo giá");
        assertThat(insurance.getQuantity()).isEqualTo(1);
        assertThat(insurance.getUnitPrice()).isEqualTo(new BigDecimal("12000000.00"));
        assertThat(insurance.getDiscountAmount()).isEqualTo(new BigDecimal("0.00"));
        assertThat(insurance.getLineTotal()).isEqualTo(new BigDecimal("12000000.00"));
        assertThat(insurance.getPromotionId()).isNull();

        BigDecimal sum = BigDecimal.ZERO;
        for (SalesContractItem item : items) {
            assertThat(item.getQuantity()).isEqualTo(1);
            assertThat(item.getPromotionId()).isNull();
            assertThat(item.getUnitPrice().scale()).isEqualTo(2);
            assertThat(item.getDiscountAmount().scale()).isEqualTo(2);
            assertThat(item.getLineTotal().scale()).isEqualTo(2);
            assertThat(item.getLineTotal()).isEqualByComparingTo(
                    item.getUnitPrice().subtract(item.getDiscountAmount()));
            sum = sum.add(item.getLineTotal());
        }
        assertThat(sum).isEqualByComparingTo(contractTotal);
    }

    @Test
    void createsOneOrTwoItemsWhenOptionalChargesAreZero() {
        UUID contractId = UUID.randomUUID();

        SalesQuotation oneItem = quotation(
                "QT-2026-0002", 7, "500000000.00", "0.00", "0.00", "0.00", "50000000.00");
        List<SalesContractItem> items1 = ContractItemSnapshotPolicy.createSnapshot(
                contractId, oneItem, new BigDecimal("500000000.00"));
        assertThat(items1).extracting(SalesContractItem::getItemType)
                .containsExactly(ContractItemType.VEHICLE);

        SalesQuotation accessoryOnly = quotation(
                "QT-2026-0003", 7, "500000000.00", "0.00", "10000000.00", "0.00", "50000000.00");
        List<SalesContractItem> items2a = ContractItemSnapshotPolicy.createSnapshot(
                contractId, accessoryOnly, new BigDecimal("510000000.00"));
        assertThat(items2a).extracting(SalesContractItem::getItemType)
                .containsExactly(ContractItemType.VEHICLE, ContractItemType.ACCESSORY);

        SalesQuotation insuranceOnly = quotation(
                "QT-2026-0004", 7, "500000000.00", "0.00", "0.00", "8000000.00", "50000000.00");
        List<SalesContractItem> items2b = ContractItemSnapshotPolicy.createSnapshot(
                contractId, insuranceOnly, new BigDecimal("508000000.00"));
        assertThat(items2b).extracting(SalesContractItem::getItemType)
                .containsExactly(ContractItemType.VEHICLE, ContractItemType.INSURANCE);
    }

    @Test
    void allowsDiscountEqualToBasePriceResultingInZeroLineTotal() {
        UUID contractId = UUID.randomUUID();
        SalesQuotation q = quotation(
                "QT-2026-ZERO", 10, "100000.00", "100000.00", "0.00", "0.00", "0.00");

        List<SalesContractItem> items = ContractItemSnapshotPolicy.createSnapshot(
                contractId, q, new BigDecimal("0.00"));

        assertThat(items).hasSize(1);
        SalesContractItem vehicle = items.get(0);
        assertThat(vehicle.getUnitPrice()).isEqualTo(new BigDecimal("100000.00"));
        assertThat(vehicle.getDiscountAmount()).isEqualTo(new BigDecimal("100000.00"));
        assertThat(vehicle.getLineTotal()).isEqualTo(new BigDecimal("0.00"));
        assertThat(vehicle.getPromotionId()).isNull();
    }

    @Test
    void fallsBackToVariantIdWhenQuotationCodeIsNullOrBlankAndRejectsInvalidVariantFallback() {
        UUID contractId = UUID.randomUUID();

        SalesQuotation nullCode = quotation(null, 99, "100.00", "0.00", "0.00", "0.00", "0.00");
        assertThat(ContractItemSnapshotPolicy.createSnapshot(contractId, nullCode, new BigDecimal("100.00"))
                .get(0).getItemName()).isEqualTo("Xe theo phiên bản #99");

        SalesQuotation blankCode = quotation("   \t\n ", 105, "100.00", "0.00", "0.00", "0.00", "0.00");
        assertThat(ContractItemSnapshotPolicy.createSnapshot(contractId, blankCode, new BigDecimal("100.00"))
                .get(0).getItemName()).isEqualTo("Xe theo phiên bản #105");

        String longCode = "A".repeat(220);
        SalesQuotation withLongCode = quotation(longCode, 1, "100.00", "0.00", "0.00", "0.00", "0.00");
        String truncated = ContractItemSnapshotPolicy.createSnapshot(contractId, withLongCode, new BigDecimal("100.00"))
                .get(0).getItemName();
        assertThat(truncated).hasSize(200);
        assertThat(truncated).startsWith("Xe theo báo giá ");

        SalesQuotation missingVariant = quotation("  ", null, "100.00", "0.00", "0.00", "0.00", "0.00");
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId, missingVariant, new BigDecimal("100.00")));
    }

    @Test
    void acceptsTrailingZeroScale3AndRejectsMeaningfulFractionBeyondScale2() {
        UUID contractId = UUID.randomUUID();

        SalesQuotation trailingZeros = quotation(
                "QT-SCALE-OK", 3, "100.000", "10.000", "5.500", "2.250", "50.000");
        List<SalesContractItem> items = ContractItemSnapshotPolicy.createSnapshot(
                contractId, trailingZeros, new BigDecimal("97.750"));

        assertThat(items).hasSize(3);
        assertThat(items.get(0).getUnitPrice()).isEqualTo(new BigDecimal("100.00"));
        assertThat(items.get(0).getUnitPrice().scale()).isEqualTo(2);
        assertThat(items.get(0).getDiscountAmount()).isEqualTo(new BigDecimal("10.00"));
        assertThat(items.get(0).getLineTotal()).isEqualTo(new BigDecimal("90.00"));
        assertThat(items.get(1).getLineTotal()).isEqualTo(new BigDecimal("5.50"));
        assertThat(items.get(2).getLineTotal()).isEqualTo(new BigDecimal("2.25"));

        // 1.001 in any monetary field or contractTotal must fail with 500 CONTRACT_AMOUNT_INCONSISTENT
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId,
                quotation("QT-BAD-1", 3, "1.001", "0.00", "0.00", "0.00", "0.00"),
                new BigDecimal("1.00")));
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId,
                quotation("QT-BAD-2", 3, "10.00", "1.001", "0.00", "0.00", "0.00"),
                new BigDecimal("9.00")));
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId,
                quotation("QT-BAD-3", 3, "10.00", "0.00", "1.001", "0.00", "0.00"),
                new BigDecimal("11.00")));
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId,
                quotation("QT-BAD-4", 3, "10.00", "0.00", "0.00", "1.001", "0.00"),
                new BigDecimal("11.00")));
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId,
                quotation("QT-BAD-5", 3, "10.00", "0.00", "0.00", "0.00", "0.00"),
                new BigDecimal("10.001")));
    }

    @Test
    void enforcesNumeric15Scale2CeilingOnEveryFieldAndContractTotal() {
        UUID contractId = UUID.randomUUID();
        String max = "9999999999999.99";
        String overMax = "10000000000000.00";

        // Exact ceiling on vehicle unitPrice and contractTotal -> valid
        List<SalesContractItem> atMax = ContractItemSnapshotPolicy.createSnapshot(
                contractId,
                quotation("QT-MAX", 1, max, "0.00", "0.00", "0.00", "0.00"),
                new BigDecimal(max));
        assertThat(atMax).hasSize(1);
        assertThat(atMax.get(0).getUnitPrice()).isEqualTo(new BigDecimal(max));

        // Net total within MAX, but basePrice (unitPrice) exceeds MAX -> must fail
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId,
                quotation("QT-OVER-BASE", 1, overMax, "100.00", "0.00", "0.00", "0.00"),
                new BigDecimal("9999999999900.00")));

        // Accessories exceeds MAX -> must fail
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId,
                quotation("QT-OVER-ACC", 1, "100.00", "0.00", overMax, "0.00", "0.00"),
                new BigDecimal("10000000000100.00")));

        // Sum of valid items exceeds MAX -> contractTotal check fails
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId,
                quotation("QT-OVER-SUM", 1, max, "0.00", "0.01", "0.00", "0.00"),
                new BigDecimal(overMax)));
    }

    @Test
    void throwsContractAmountInconsistentOnNullNegativeDiscountOverBaseOrTotalMismatch() {
        UUID contractId = UUID.randomUUID();

        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                null, quotation("QT-0", 1, "100.00", "0.00", "0.00", "0.00", "0.00"), new BigDecimal("100.00")));
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId, null, new BigDecimal("100.00")));
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId, quotation("QT-0B", 1, "100.00", "0.00", "0.00", "0.00", "0.00"), null));

        List<SalesQuotation> invalidQuotations = List.of(
                quotation("QT-1", 1, "0.00", "0.00", "0.00", "0.00", "0.00"),
                quotation("QT-2", 1, "-1.00", "0.00", "0.00", "0.00", "0.00"),
                quotation("QT-3", 1, "100.00", "-0.01", "0.00", "0.00", "0.00"),
                quotation("QT-4", 1, "100.00", "100.01", "0.00", "0.00", "0.00"),
                quotation("QT-5", 1, "100.00", "0.00", "-1.00", "0.00", "0.00"),
                quotation("QT-6", 1, "100.00", "0.00", "0.00", "-1.00", "0.00"),
                quotation("QT-7", 1, null, "0.00", "0.00", "0.00", "0.00"),
                quotation("QT-8", 1, "100.00", null, "0.00", "0.00", "0.00"),
                quotation("QT-9", 1, "100.00", "0.00", null, "0.00", "0.00"),
                quotation("QT-10", 1, "100.00", "0.00", "0.00", null, "0.00")
        );

        for (SalesQuotation invalid : invalidQuotations) {
            assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                    contractId, invalid, new BigDecimal("100.00")));
        }

        SalesQuotation mismatch = quotation("QT-MISMATCH", 1, "100.00", "10.00", "20.00", "5.00", "30.00");
        assertInconsistent(() -> ContractItemSnapshotPolicy.createSnapshot(
                contractId, mismatch, new BigDecimal("145.00")));
    }

    @Test
    void attachesPromotionIdToVehicleItemWithoutDoubleDiscountAndHandlesZeroAndSetNull() throws Exception {
        UUID contractId = UUID.randomUUID();
        UUID promoId = UUID.randomUUID();
        var mapper = new ObjectMapper();

        SalesQuotation withPromo = quotation("QT-PROMO", 1, "873000000.00", "15000000.00", "0.00", "0.00", "0.00");
        withPromo.setPromotionId(promoId);
        withPromo.setPromotionDiscountAmount(new BigDecimal("15000000.00"));
        withPromo.setPromotionSnapshot(mapper.readTree("{\"schemaVersion\":1}"));

        List<SalesContractItem> promoItems = ContractItemSnapshotPolicy.createSnapshot(
                contractId, withPromo, new BigDecimal("858000000.00"));
        assertThat(promoItems).hasSize(1);
        assertThat(promoItems.get(0).getItemType()).isEqualTo(ContractItemType.VEHICLE);
        assertThat(promoItems.get(0).getPromotionId()).isEqualTo(promoId);
        assertThat(promoItems.get(0).getDiscountAmount()).isEqualTo(new BigDecimal("15000000.00"));
        assertThat(promoItems.get(0).getLineTotal()).isEqualTo(new BigDecimal("858000000.00"));

        SalesQuotation zeroPromo = quotation("QT-PROMO-0", 1, "873000000.00", "0.00", "0.00", "0.00", "0.00");
        zeroPromo.setPromotionId(promoId);
        zeroPromo.setPromotionDiscountAmount(new BigDecimal("0.00"));
        zeroPromo.setPromotionSnapshot(mapper.readTree("{\"schemaVersion\":1}"));
        List<SalesContractItem> zeroItems = ContractItemSnapshotPolicy.createSnapshot(
                contractId, zeroPromo, new BigDecimal("873000000.00"));
        assertThat(zeroItems).hasSize(1);
        assertThat(zeroItems.get(0).getPromotionId()).isEqualTo(promoId);
        assertThat(zeroItems.get(0).getLineTotal()).isEqualTo(new BigDecimal("873000000.00"));

        SalesQuotation setNullPromo = quotation("QT-PROMO-SETNULL", 1, "873000000.00", "15000000.00", "0.00", "0.00", "0.00");
        setNullPromo.setPromotionId(null);
        setNullPromo.setPromotionDiscountAmount(new BigDecimal("15000000.00"));
        setNullPromo.setPromotionSnapshot(mapper.readTree("{\"schemaVersion\":1}"));
        List<SalesContractItem> setNullItems = ContractItemSnapshotPolicy.createSnapshot(
                contractId, setNullPromo, new BigDecimal("858000000.00"));
        assertThat(setNullItems).hasSize(1);
        assertThat(setNullItems.get(0).getPromotionId()).isNull();
        assertThat(setNullItems.get(0).getLineTotal()).isEqualTo(new BigDecimal("858000000.00"));
    }

    private static void assertInconsistent(org.assertj.core.api.ThrowableAssert.ThrowingCallable callable) {
        assertThatThrownBy(callable)
                .isInstanceOfSatisfying(ContractException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(500);
                    assertThat(e.getCode()).isEqualTo("CONTRACT_AMOUNT_INCONSISTENT");
                });
    }
}
