package com.mekong.sales.client;

import com.mekong.sales.config.SalesSecurityProperties;
import com.mekong.sales.dto.response.LeadAssigneeResponse;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.BearerTokenAuthentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

@Component
public class IdentitySalesStaffDirectoryClient implements SalesStaffDirectory {
    private static final ParameterizedTypeReference<SalesStaffDirectoryResponse> RESPONSE_TYPE =
            new ParameterizedTypeReference<>() {};

    private final RestClient restClient;
    private final SalesSecurityProperties securityProperties;

    public IdentitySalesStaffDirectoryClient(@Qualifier("identityDirectoryRestClient") RestClient restClient,
            SalesSecurityProperties securityProperties) {
        this.restClient = restClient;
        this.securityProperties = securityProperties;
    }

    @Override
    public List<LeadAssigneeResponse> findActiveSalesStaff() {
        try {
            String token = accessToken();
            SalesStaffDirectoryResponse response = restClient.get()
                    .uri("/api/v1/auth/internal/sales-staff")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                    .retrieve()
                    .body(RESPONSE_TYPE);
            if (response == null || response.data() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                        "Identity service returned an invalid sales staff directory response");
            }
            return response.data();
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == HttpStatus.UNAUTHORIZED.value()) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "Identity service rejected the current access token", exception);
            }
            if (exception.getStatusCode().value() == HttpStatus.FORBIDDEN.value()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Identity service denied access to the sales staff directory", exception);
            }
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Identity service returned HTTP " + exception.getStatusCode().value(), exception);
        } catch (ResourceAccessException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Identity service is unavailable", exception);
        }
    }

    @Override
    public boolean isActiveSalesStaff(UUID userId) {
        if (securityProperties.devAuthEnabled()) return userId != null;
        return findActiveSalesStaff().stream().anyMatch(staff -> staff.id().equals(userId));
    }

    private static String accessToken() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof JwtAuthenticationToken jwt) {
            return jwt.getToken().getTokenValue();
        }
        if (authentication instanceof BearerTokenAuthentication bearer) {
            return bearer.getToken().getTokenValue();
        }
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "A bearer access token is required to query the Identity service");
    }

}
