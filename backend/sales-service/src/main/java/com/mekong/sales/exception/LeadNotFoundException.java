package com.mekong.sales.exception;

public class LeadNotFoundException extends RuntimeException {
    public LeadNotFoundException() { super("Lead not found"); }
}
