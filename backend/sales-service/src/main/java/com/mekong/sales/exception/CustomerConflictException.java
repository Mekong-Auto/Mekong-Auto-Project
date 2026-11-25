package com.mekong.sales.exception;

public class CustomerConflictException extends RuntimeException {
    public CustomerConflictException() { super("Customer phone or identity number already exists"); }
}
