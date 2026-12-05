package com.mekong.identity.controller;

import com.mekong.identity.dto.SalesStaffDirectoryItem;
import com.mekong.identity.entity.UserEntity;
import com.mekong.identity.repository.UserRepository;
import com.mekong.identity.service.JwtTokenService;
import com.nimbusds.jwt.JWTClaimsSet;
import java.text.ParseException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class SalesStaffDirectoryController {
    private static final Set<String> ALLOWED_ROLES =
            Set.of("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER");

    private final UserRepository users;
    private final JwtTokenService tokens;

    public SalesStaffDirectoryController(UserRepository users, JwtTokenService tokens) {
        this.users = users;
        this.tokens = tokens;
    }

    @GetMapping("/api/v1/auth/internal/sales-staff")
    public Map<String, Object> listActiveSalesStaff(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        JWTClaimsSet claims = tokens.parseAndValidate(bearerToken(authorization));
        authorizeSalesActor(claims);
        List<SalesStaffDirectoryItem> data = users.findActiveInternalUsersWithRole("ROLE_CAR_SALES_STAFF")
                .stream()
                .map(user -> new SalesStaffDirectoryItem(user.getUserId(), user.getFullName()))
                .toList();
        return Map.of("data", data);
    }

    private static String bearerToken(String authorization) {
        if (authorization == null || !authorization.startsWith("Bearer ")
                || authorization.substring(7).isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "A valid bearer token is required");
        }
        return authorization.substring(7).trim();
    }

    private static void authorizeSalesActor(JWTClaimsSet claims) {
        try {
            List<String> roles = claims.getStringListClaim("roles");
            if (!"INTERNAL".equals(claims.getStringClaim("userType"))
                    || roles == null || roles.stream().noneMatch(ALLOWED_ROLES::contains)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "A sales role is required to access the staff directory");
            }
        } catch (ParseException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid access token claims", exception);
        }
    }
}
