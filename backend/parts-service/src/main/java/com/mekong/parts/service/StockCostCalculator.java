package com.mekong.parts.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Lớp tiện ích thuần túy tính toán giá vốn bình quân gia quyền (Weighted Average Unit Cost)
 * và kiểm tra các ràng buộc nghiệp vụ nhập kho.
 */
public final class StockCostCalculator {

    public static final int COST_SCALE = 2;
    public static final RoundingMode COST_ROUNDING_MODE = RoundingMode.HALF_UP;

    private StockCostCalculator() {
        // Utility class
    }

    /**
     * Tính toán giá vốn bình quân gia quyền theo công thức chuẩn:
     * newCost = ((currentQty * currentCost) + (inboundQty * inboundCost)) / (currentQty + inboundQty)
     *
     * @param currentQty  Số lượng tồn kho hiện tại (>= 0)
     * @param currentCost Đơn giá vốn hiện tại (>= 0)
     * @param inboundQty  Số lượng nhập đợt này (> 0)
     * @param inboundCost Đơn giá vốn đợt nhập này (>= 0)
     * @return Đơn giá vốn bình quân gia quyền mới (scale = 2, RoundingMode.HALF_UP)
     */
    public static BigDecimal calculateWeightedAverageCost(int currentQty, BigDecimal currentCost,
                                                          int inboundQty, BigDecimal inboundCost) {
        validateInputs(currentQty, currentCost, inboundQty, inboundCost);

        // Trường hợp tồn kho hiện tại bằng 0: giá vốn mới hoàn toàn là giá vốn đợt nhập
        if (currentQty == 0) {
            return inboundCost.setScale(COST_SCALE, COST_ROUNDING_MODE);
        }

        long totalQtyLong = (long) currentQty + inboundQty;
        if (totalQtyLong > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("Tổng số lượng tồn kho sau khi nhập vượt quá giới hạn (" + Integer.MAX_VALUE + ")");
        }

        BigDecimal totalCurrentValue = currentCost.multiply(BigDecimal.valueOf(currentQty));
        BigDecimal totalInboundValue = inboundCost.multiply(BigDecimal.valueOf(inboundQty));
        BigDecimal totalNewValue = totalCurrentValue.add(totalInboundValue);

        return totalNewValue.divide(BigDecimal.valueOf(totalQtyLong), COST_SCALE, COST_ROUNDING_MODE);
    }

    /**
     * Xác thực toàn bộ tham số nhập kho bao gồm ràng buộc với giá bán lẻ.
     *
     * @param currentQty  Số lượng tồn hiện tại
     * @param currentCost Đơn giá vốn hiện tại
     * @param inboundQty  Số lượng nhập
     * @param inboundCost Đơn giá vốn đợt nhập
     * @param retailPrice Giá bán lẻ niêm yết
     * @return Giá vốn bình quân mới hợp lệ
     */
    public static BigDecimal validateAndCalculateNewCost(int currentQty, BigDecimal currentCost,
                                                        int inboundQty, BigDecimal inboundCost,
                                                        BigDecimal retailPrice) {
        if (retailPrice == null || retailPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Giá bán lẻ niêm yết không hợp lệ");
        }

        BigDecimal newCost = calculateWeightedAverageCost(currentQty, currentCost, inboundQty, inboundCost);

        if (newCost.compareTo(retailPrice) > 0) {
            throw new IllegalArgumentException(String.format(
                    "Đơn giá vốn bình quân mới (%s) vượt quá giá niêm yết bán lẻ (%s), vi phạm ràng buộc dữ liệu",
                    newCost, retailPrice));
        }

        return newCost;
    }

    private static void validateInputs(int currentQty, BigDecimal currentCost,
                                       int inboundQty, BigDecimal inboundCost) {
        if (currentQty < 0) {
            throw new IllegalArgumentException("Số lượng tồn kho hiện tại không được âm: " + currentQty);
        }
        if (inboundQty <= 0) {
            throw new IllegalArgumentException("Số lượng nhập kho phải lớn hơn 0: " + inboundQty);
        }
        if (currentCost == null || currentCost.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Đơn giá vốn hiện tại không được để trống hoặc âm");
        }
        if (inboundCost == null || inboundCost.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Đơn giá vốn đợt nhập không được để trống hoặc âm");
        }

        long totalQtyLong = (long) currentQty + inboundQty;
        if (totalQtyLong > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("Tổng số lượng tồn kho sau khi nhập vượt quá giới hạn (" + Integer.MAX_VALUE + ")");
        }
    }
}
