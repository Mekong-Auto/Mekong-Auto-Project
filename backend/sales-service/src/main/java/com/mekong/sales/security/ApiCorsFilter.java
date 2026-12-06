package com.mekong.sales.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.dto.response.ApiErrorResponse;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.CorsUtils;
import org.springframework.web.cors.DefaultCorsProcessor;
import org.springframework.web.filter.OncePerRequestFilter;

final class ApiCorsFilter extends OncePerRequestFilter {
    private final CorsConfigurationSource source;
    private final ObjectMapper mapper;

    ApiCorsFilter(CorsConfigurationSource source, ObjectMapper mapper) {
        this.source = source;
        this.mapper = mapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        var processor = new DefaultCorsProcessor() {
            @Override
            protected void rejectRequest(ServerHttpResponse rejected) throws IOException {
                rejected.setStatusCode(HttpStatus.FORBIDDEN);
                rejected.getHeaders().setContentType(MediaType.APPLICATION_JSON);
                mapper.writeValue(rejected.getBody(), ApiErrorResponse.of(403, "CORS_REJECTED",
                        "Origin, method or headers are not allowed", Map.of(), request.getRequestURI()));
                rejected.flush();
            }
        };
        if (processor.processRequest(source.getCorsConfiguration(request), request, response)
                && !CorsUtils.isPreFlightRequest(request)) {
            chain.doFilter(request, response);
        }
    }
}
