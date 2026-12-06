package com.mekong.sales;

import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@TestConfiguration(proxyBeanMethods = false)
@Import(SecurityTestEndpoints.TestController.class)
public class SecurityTestEndpoints {
    @RestController
    public static class TestController {
        private final CurrentActorProvider actors;

        public TestController(CurrentActorProvider actors) { this.actors = actors; }

        @GetMapping("/api/v1/sales/test-only/actor")
        ApiResponse<CurrentActor> actor() { return ApiResponse.of(actors.current()); }

        @PreAuthorize("hasRole('SALES_MANAGER')")
        @GetMapping("/api/v1/sales/test-only/manager")
        ApiResponse<String> manager() { return ApiResponse.of("allowed"); }

        @PostMapping("/api/v1/sales/test-only/validation")
        ApiResponse<String> validate(@Valid @RequestBody TestRequest request) {
            return ApiResponse.of(request.name());
        }

        @GetMapping("/api/v1/sales/test-only/conflict")
        void conflict() { throw new ResponseStatusException(HttpStatus.CONFLICT, "private reason"); }

        @GetMapping("/api/v1/sales/test-only/unprocessable")
        void unprocessable() { throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY); }

        @GetMapping("/api/v1/sales/test-only/unexpected")
        void unexpected() { throw new IllegalStateException("secret SQL password fixture"); }
    }

    public record TestRequest(@NotBlank String name) { }
}
