package com.mekong.workshop.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CounterCustomerRequest(
        @NotBlank @Size(max = 100) String fullName,
        @NotBlank @Size(max = 32) String phone,
        @Email @Size(max = 128) String email) {
}
