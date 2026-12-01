package com.mekong.sales.exception;

public class LeadCodeGenerationException extends RuntimeException {
    public LeadCodeGenerationException() {
        super("Lead code generation failed");
    }
}
