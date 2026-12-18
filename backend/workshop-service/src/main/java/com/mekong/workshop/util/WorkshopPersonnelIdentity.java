package com.mekong.workshop.util;

import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public final class WorkshopPersonnelIdentity {
    private WorkshopPersonnelIdentity() {
    }

    public static Optional<WorkshopPersonnel> findActive(
            Authentication authentication, String roleCode, WorkshopPersonnelRepository repository) {
        if (authentication == null || repository == null) {
            return Optional.empty();
        }
        Optional<UUID> principalId = principalId(authentication);
        if (principalId.isPresent()) {
            Optional<WorkshopPersonnel> personnel =
                    repository.findByIdAndRoleCodeAndActiveTrue(principalId.get(), roleCode);
            if (personnel.isPresent()) {
                return personnel;
            }
            if (!(authentication.getPrincipal() instanceof Jwt)) {
                personnel = repository.findById(principalId.get())
                        .filter(WorkshopPersonnel::isActive)
                        .filter(candidate -> roleCode.equalsIgnoreCase(candidate.getRoleCode()));
                if (personnel.isPresent()) {
                    return personnel;
                }
            }
        }
        for (String username : loginUsernames(authentication)) {
            Optional<WorkshopPersonnel> personnel =
                    repository.findByLoginUsernameAndRoleCodeAndActiveTrue(username, roleCode);
            if (personnel.isPresent()) {
                return personnel;
            }
        }
        if (!(authentication.getPrincipal() instanceof Jwt)) {
            for (String username : loginUsernames(authentication)) {
                Optional<WorkshopPersonnel> personnel = repository.findByLoginUsername(username)
                        .filter(WorkshopPersonnel::isActive)
                        .filter(candidate -> roleCode.equalsIgnoreCase(candidate.getRoleCode()));
                if (personnel.isPresent()) {
                    return personnel;
                }
            }
        }
        return Optional.empty();
    }

    public static String loginIdentity(Authentication authentication) {
        if (authentication == null) {
            return null;
        }
        if (authentication.getPrincipal() instanceof Jwt jwt) {
            String username = jwt.getClaimAsString("username");
            if (username != null && !username.isBlank()) {
                return username.trim();
            }
            String preferredUsername = jwt.getClaimAsString("preferred_username");
            if (preferredUsername != null && !preferredUsername.isBlank()) {
                return preferredUsername.trim();
            }
        }
        return authentication.getName();
    }

    public static Optional<WorkshopPersonnel> findActive(
            Authentication authentication, WorkshopPersonnelRepository repository) {
        if (authentication == null || repository == null) {
            return Optional.empty();
        }
        Optional<UUID> principalId = principalId(authentication);
        if (principalId.isPresent()) {
            Optional<WorkshopPersonnel> personnel = repository.findById(principalId.get())
                    .filter(WorkshopPersonnel::isActive);
            if (personnel.isPresent()) {
                return personnel;
            }
        }
        for (String username : loginUsernames(authentication)) {
            Optional<WorkshopPersonnel> personnel = repository.findByLoginUsernameAndActiveTrue(username);
            if (personnel.isPresent()) {
                return personnel;
            }
        }
        return Optional.empty();
    }

    private static Optional<UUID> principalId(Authentication authentication) {
        try {
            return Optional.of(UUID.fromString(authentication.getName()));
        } catch (IllegalArgumentException | NullPointerException exception) {
            return Optional.empty();
        }
    }

    private static List<String> loginUsernames(Authentication authentication) {
        LinkedHashSet<String> usernames = new LinkedHashSet<>();
        if (authentication.getPrincipal() instanceof Jwt jwt) {
            addUsername(usernames, jwt.getClaimAsString("username"));
            addUsername(usernames, jwt.getClaimAsString("preferred_username"));
        }
        addUsername(usernames, authentication.getName());
        return new ArrayList<>(usernames);
    }

    private static void addUsername(LinkedHashSet<String> usernames, String username) {
        if (username == null || username.isBlank()) {
            return;
        }
        String normalized = username.trim();
        usernames.add(normalized);
        if ("advisor".equalsIgnoreCase(normalized)) {
            usernames.add("service.advisor");
        }
    }
}
