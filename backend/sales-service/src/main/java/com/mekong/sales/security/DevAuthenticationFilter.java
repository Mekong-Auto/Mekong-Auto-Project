package com.mekong.sales.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

public class DevAuthenticationFilter extends OncePerRequestFilter {
    private final ApiAuthenticationEntryPoint entryPoint;

    public DevAuthenticationFilter(ApiAuthenticationEntryPoint entryPoint) {
        this.entryPoint = entryPoint;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        // No JWT verifier is configured in dev-header mode. Never rescue a Bearer token using headers.
        if (request.getHeader("Authorization") != null) {
            reject(request, response);
            return;
        }
        String userId = request.getHeader("X-Dev-User-Id");
        String role = request.getHeader("X-Dev-Role");
        if (userId == null && role == null) {
            chain.doFilter(request, response);
            return;
        }
        UUID id;
        try {
            id = CurrentActor.parseUserId(userId);
            if (!CurrentActor.ALLOWED_ROLES.contains(role)
                    || Collections.list(request.getHeaders("X-Dev-Role")).size() != 1
                    || Collections.list(request.getHeaders("X-Dev-User-Id")).size() != 1) {
                reject(request, response);
                return;
            }
        } catch (IllegalArgumentException | NullPointerException ex) {
            reject(request, response);
            return;
        }
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(id.toString(), null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role))));
        SecurityContextHolder.setContext(context);
        chain.doFilter(request, response);
    }

    private void reject(HttpServletRequest request, HttpServletResponse response) throws IOException {
        entryPoint.commence(request, response, new BadCredentialsException("Invalid dev credentials"));
    }
}
