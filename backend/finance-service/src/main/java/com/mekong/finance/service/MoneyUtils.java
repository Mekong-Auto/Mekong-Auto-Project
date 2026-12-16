package com.mekong.finance.service;

import com.mekong.finance.exception.FinanceException;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class MoneyUtils {

    private MoneyUtils() {
    }

    public static BigDecimal requireScale2(BigDecimal value, String fieldName) {
        if (value == null) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_AMOUNT",
                    fieldName + " không được để trống.");
        }
        if (value.stripTrailingZeros().scale() > 2) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_AMOUNT_SCALE",
                    fieldName + " không được có phần lẻ có nghĩa quá 2 chữ số thập phân.");
        }
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    public static BigDecimal requirePositiveScale2(BigDecimal value, String fieldName) {
        BigDecimal scaled = requireScale2(value, fieldName);
        if (scaled.compareTo(BigDecimal.ZERO) <= 0) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_AMOUNT",
                    fieldName + " phải lớn hơn 0.");
        }
        return scaled;
    }

    public static BigDecimal requireNonNegativeScale2(BigDecimal value, String fieldName) {
        BigDecimal scaled = requireScale2(value, fieldName);
        if (scaled.compareTo(BigDecimal.ZERO) < 0) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_AMOUNT",
                    fieldName + " không được âm.");
        }
        return scaled;
    }

    public static BigDecimal requireTaxRate(BigDecimal value, String fieldName) {
        if (value == null) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "SOURCE_TAX_UNSPECIFIED",
                    fieldName + " từ nguồn không xác định.");
        }
        if (value.stripTrailingZeros().scale() > 2 || value.compareTo(BigDecimal.ZERO) < 0) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_SOURCE_SNAPSHOT",
                    fieldName + " từ nguồn không hợp lệ.");
        }
        return value.setScale(2, RoundingMode.HALF_UP);
    }
}
