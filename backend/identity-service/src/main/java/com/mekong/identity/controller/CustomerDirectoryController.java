package com.mekong.identity.controller;

import com.mekong.identity.dto.CounterCustomerRequest;
import com.mekong.identity.dto.CustomerCounterResponse;
import com.mekong.identity.dto.CustomerDirectoryPage;
import com.mekong.identity.service.CustomerDirectoryService;
import com.mekong.identity.service.JwtTokenService;
import com.nimbusds.jwt.JWTClaimsSet;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.text.ParseException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
public class CustomerDirectoryController {
    private static final Set<String> ALLOWED_ROLES = Set.of("SERVICE_ADVISOR", "FOREMAN_QC");

    private final CustomerDirectoryService customers;
    private final JwtTokenService tokens;

    public CustomerDirectoryController(CustomerDirectoryService customers, JwtTokenService tokens) {
        this.customers = customers;
        this.tokens = tokens;
    }

    @PostMapping("/api/v1/internal/customers/counter")
    public ResponseEntity<CustomerCounterResponse> createAtCounter(
            @Valid @RequestBody CounterCustomerRequest request,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        authorize(authorization);
        CustomerCounterResponse response = customers.createAtCounter(request);
        return ResponseEntity.status(response.created() ? HttpStatus.CREATED : HttpStatus.OK).body(response);
    }

    @GetMapping("/api/v1/internal/customers")
    public CustomerDirectoryPage search(
            @RequestParam(name = "phone", required = false) String phone,
            @RequestParam(name = "name", required = false) String name,
            @RequestParam(name = "page", defaultValue = "1") int page,
            @RequestParam(name = "size", defaultValue = "20") int size,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        authorize(authorization);
        return customers.search(phone, name, page, size);
    }

    @GetMapping("/api/v1/internal/customers/{customerId}/portal-status")
    public Map<String, Object> portalStatus(
            @PathVariable(name = "customerId") UUID customerId,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        authorize(authorization);
        return Map.of("customerId", customerId, "hasPortalAccount", customers.hasPortalAccount(customerId));
    }

    private void authorize(String authorization) {
        if (authorization == null || !authorization.startsWith("Bearer ")
                || authorization.substring(7).isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "A valid bearer token is required");
        }
        JWTClaimsSet claims = tokens.parseAndValidate(authorization.substring(7).trim());
        try {
            List<String> roles = claims.getStringListClaim("roles");
            if (!"INTERNAL".equals(claims.getStringClaim("userType"))
                    || roles == null || roles.stream().noneMatch(ALLOWED_ROLES::contains)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "A workshop staff role is required to access the customer directory");
            }
        } catch (ParseException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid access token claims", exception);
        }
    }
}
