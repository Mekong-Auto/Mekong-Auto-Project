package com.mekong.identity.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;
import java.util.Set;

/**
 * Kiểm tra độ mạnh mật khẩu theo chuẩn §7 (tối thiểu 12 ký tự, chống mật khẩu phổ biến).
 */
@Service
public class PasswordPolicyService {

    private static final int MIN_LENGTH = 12;
    private static final int MAX_LENGTH = 128;

    private static final Set<String> COMMON_PASSWORDS = Set.of(
            "123456789012",
            "password1234",
            "password123456",
            "qwertyuiop12",
            "qwerty123456",
            "admin1234567",
            "letmein12345",
            "welcome12345",
            "mekong123456",
            "mekongauto12"
    );

    public void validate(String password) {
        if (password == null || password.length() < MIN_LENGTH || password.length() > MAX_LENGTH) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Mật khẩu phải có độ dài từ " + MIN_LENGTH + " đến " + MAX_LENGTH + " ký tự"
            );
        }

        String lower = password.toLowerCase(Locale.ROOT);
        if (COMMON_PASSWORDS.contains(lower)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Mật khẩu quá phổ biến hoặc dễ đoán, vui lòng chọn mật khẩu mạnh hơn"
            );
        }

        int categories = 0;
        if (password.chars().anyMatch(Character::isUpperCase)) categories++;
        if (password.chars().anyMatch(Character::isLowerCase)) categories++;
        if (password.chars().anyMatch(Character::isDigit)) categories++;
        if (password.chars().anyMatch(ch -> !Character.isLetterOrDigit(ch))) categories++;

        if (categories < 3) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Mật khẩu cần kết hợp ít nhất 3 trong 4 nhóm: chữ hoa, chữ thường, chữ số và ký tự đặc biệt"
            );
        }
    }
}
