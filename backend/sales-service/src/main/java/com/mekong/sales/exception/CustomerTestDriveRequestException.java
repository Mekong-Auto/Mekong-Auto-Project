package com.mekong.sales.exception;

import java.util.Map;

public class CustomerTestDriveRequestException extends TestDriveException {
    public CustomerTestDriveRequestException(int status, String code, Map<String, String> details) {
        super(status, code, details);
    }

    public CustomerTestDriveRequestException(int status, String code) {
        super(status, code);
    }
}
