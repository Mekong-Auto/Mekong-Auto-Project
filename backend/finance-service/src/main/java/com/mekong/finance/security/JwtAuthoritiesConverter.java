package com.mekong.finance.security;

import org.springframework.core.convert.converter.Converter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

public class JwtAuthoritiesConverter implements Converter<Jwt, Collection<GrantedAuthority>> {

    private final String rolesClaim;

    public JwtAuthoritiesConverter(String rolesClaim) {
        this.rolesClaim = (rolesClaim == null || rolesClaim.isBlank()) ? "roles" : rolesClaim;
    }

    @Override
    public Collection<GrantedAuthority> convert(Jwt jwt) {
        Object claim = jwt.getClaims().get(rolesClaim);
        if (!(claim instanceof Collection<?> rawRoles)) {
            return Set.of();
        }
        Set<GrantedAuthority> authorities = new LinkedHashSet<>();
        for (Object item : rawRoles) {
            if (item == null) {
                continue;
            }
            String role = item.toString().trim().toUpperCase(Locale.ROOT);
            if (role.isEmpty()) {
                continue;
            }
            String normalized = role.startsWith("ROLE_") ? role : "ROLE_" + role;
            authorities.add(new SimpleGrantedAuthority(normalized));
        }
        return authorities;
    }
}
