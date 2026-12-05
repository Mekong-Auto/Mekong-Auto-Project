package com.mekong.parts.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Unit Test: Thuật toán Tính Giá vốn Bình quân Gia quyền (StockCostCalculator)")
class StockCostCalculatorUnitTest {

    @Test
    @DisplayName("Tính toán chuẩn xác giá vốn bình quân cho trường hợp thông thường")
    void testStandardCalculation() {
        // Tồn kho cũ: 10 cái @ 100,000.00đ = 1,000,000đ
        // Nhập mới: 10 cái @ 120,000.00đ = 1,200,000đ
        // Tổng: 20 cái, tổng giá trị = 2,200,000đ -> Giá bình quân = 110,000.00đ
        int currentQty = 10;
        BigDecimal currentCost = new BigDecimal("100000.00");
        int inboundQty = 10;
        BigDecimal inboundCost = new BigDecimal("120000.00");

        BigDecimal result = StockCostCalculator.calculateWeightedAverageCost(currentQty, currentCost, inboundQty, inboundCost);
        assertEquals(new BigDecimal("110000.00"), result);
    }

    @Test
    @DisplayName("Trường hợp tồn kho hiện tại bằng 0: Giá vốn mới chính là giá vốn đợt nhập")
    void testZeroCurrentStock() {
        int currentQty = 0;
        BigDecimal currentCost = new BigDecimal("50000.00"); // Giá vốn danh mục ban đầu
        int inboundQty = 15;
        BigDecimal inboundCost = new BigDecimal("75000.00");

        BigDecimal result = StockCostCalculator.calculateWeightedAverageCost(currentQty, currentCost, inboundQty, inboundCost);
        assertEquals(new BigDecimal("75000.00"), result);
    }

    @Test
    @DisplayName("Làm tròn chuẩn quy cách 2 chữ số thập phân (HALF_UP)")
    void testRoundingHalfUp() {
        // 1 cái @ 10.00 = 10.00
        // 2 cái @ 20.00 = 40.00
        // Tổng: 50.00 / 3 = 16.6666... -> làm tròn HALF_UP scale 2 là 16.67
        BigDecimal result = StockCostCalculator.calculateWeightedAverageCost(
                1, new BigDecimal("10.00"),
                2, new BigDecimal("20.00")
        );
        assertEquals(new BigDecimal("16.67"), result);
    }

    @Test
    @DisplayName("Trường hợp giá vốn đợt nhập bằng 0 (hàng tặng / bảo hành hãng)")
    void testZeroInboundCost() {
        // 10 cái @ 100,000.00 = 1,000,000
        // 10 cái @ 0 = 0
        // Tổng 20 cái -> 50,000.00
        BigDecimal result = StockCostCalculator.calculateWeightedAverageCost(
                10, new BigDecimal("100000.00"),
                10, BigDecimal.ZERO
        );
        assertEquals(new BigDecimal("50000.00"), result);
    }

    @Test
    @DisplayName("Ném ngoại lệ khi số lượng nhập kho <= 0 (bằng 0 hoặc số âm)")
    void testInvalidInboundQuantity() {
        assertThrows(IllegalArgumentException.class, () ->
                StockCostCalculator.calculateWeightedAverageCost(10, new BigDecimal("100.00"), 0, new BigDecimal("100.00")));

        assertThrows(IllegalArgumentException.class, () ->
                StockCostCalculator.calculateWeightedAverageCost(10, new BigDecimal("100.00"), -5, new BigDecimal("100.00")));
    }

    @Test
    @DisplayName("Ném ngoại lệ khi số lượng tồn kho hiện tại âm")
    void testNegativeCurrentQuantity() {
        assertThrows(IllegalArgumentException.class, () ->
                StockCostCalculator.calculateWeightedAverageCost(-1, new BigDecimal("100.00"), 5, new BigDecimal("100.00")));
    }

    @Test
    @DisplayName("Ném ngoại lệ khi đơn giá vốn là null hoặc âm")
    void testInvalidCosts() {
        assertThrows(IllegalArgumentException.class, () ->
                StockCostCalculator.calculateWeightedAverageCost(10, null, 5, new BigDecimal("100.00")));

        assertThrows(IllegalArgumentException.class, () ->
                StockCostCalculator.calculateWeightedAverageCost(10, new BigDecimal("-1.00"), 5, new BigDecimal("100.00")));

        assertThrows(IllegalArgumentException.class, () ->
                StockCostCalculator.calculateWeightedAverageCost(10, new BigDecimal("100.00"), 5, null));

        assertThrows(IllegalArgumentException.class, () ->
                StockCostCalculator.calculateWeightedAverageCost(10, new BigDecimal("100.00"), 5, new BigDecimal("-1.00")));
    }

    @Test
    @DisplayName("Phát hiện và ném ngoại lệ khi tổng tồn kho vượt ngưỡng tràn số Integer.MAX_VALUE")
    void testIntegerOverflowProtection() {
        int currentQty = Integer.MAX_VALUE - 5;
        int inboundQty = 10;

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                StockCostCalculator.calculateWeightedAverageCost(
                        currentQty, new BigDecimal("100.00"),
                        inboundQty, new BigDecimal("100.00")
                ));

        assertTrue(ex.getMessage().contains("vượt quá giới hạn"));
    }

    @Test
    @DisplayName("Xác thực ràng buộc: Ném ngoại lệ khi giá vốn bình quân mới vượt quá giá bán lẻ niêm yết")
    void testRetailPriceConstraintViolation() {
        // Tồn kho: 5 cái @ 80,000.00
        // Nhập mới: 5 cái @ 150,000.00
        // Giá vốn mới: 115,000.00
        // Giá bán lẻ niêm yết: 100,000.00 -> Vi phạm ràng buộc retail_price >= unit_cost
        int currentQty = 5;
        BigDecimal currentCost = new BigDecimal("80000.00");
        int inboundQty = 5;
        BigDecimal inboundCost = new BigDecimal("150000.00");
        BigDecimal retailPrice = new BigDecimal("100000.00");

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                StockCostCalculator.validateAndCalculateNewCost(
                        currentQty, currentCost,
                        inboundQty, inboundCost,
                        retailPrice
                ));

        assertTrue(ex.getMessage().contains("vượt quá giá niêm yết bán lẻ"));
    }

    @Test
    @DisplayName("Xác thực hợp lệ khi giá vốn bình quân mới nhỏ hơn hoặc bằng giá bán lẻ")
    void testRetailPriceConstraintValid() {
        int currentQty = 10;
        BigDecimal currentCost = new BigDecimal("100000.00");
        int inboundQty = 10;
        BigDecimal inboundCost = new BigDecimal("120000.00");
        BigDecimal retailPrice = new BigDecimal("150000.00");

        BigDecimal newCost = StockCostCalculator.validateAndCalculateNewCost(
                currentQty, currentCost,
                inboundQty, inboundCost,
                retailPrice
        );

        assertEquals(new BigDecimal("110000.00"), newCost);
        assertTrue(newCost.compareTo(retailPrice) <= 0);
    }
}
