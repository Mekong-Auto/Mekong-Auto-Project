package com.mekong.sales.exception;

import com.mekong.sales.dto.response.ApiErrorResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.server.ResponseStatusException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@RestControllerAdvice
public class GlobalExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);
    @ExceptionHandler(FinanceConfirmationException.class)
    public ResponseEntity<ApiErrorResponse> financeConfirmation(FinanceConfirmationException exception,
            HttpServletRequest request) {
        return response(exception.getStatus(), exception.getCode(), exception.getMessage(), Map.of(), request);
    }
    @ExceptionHandler(FeatureRealigningException.class)
    public ResponseEntity<ApiErrorResponse> featureRealigning(FeatureRealigningException exception, HttpServletRequest request) {
        return response(503, "FEATURE_REALIGNING_IN_PROGRESS", exception.getMessage(),
                Map.of("reenablePhase", exception.getReenablePhase()), request);
    }

    @ExceptionHandler(RegistrationExpenseException.class)
    public ResponseEntity<ApiErrorResponse> registrationExpense(RegistrationExpenseException exception, HttpServletRequest request) {
        return response(exception.getStatus(), exception.getCode(), exception.getMessage(), Map.of(), request);
    }
    @ExceptionHandler(BankLoanDossierException.class)
    public ResponseEntity<ApiErrorResponse> bankLoanDossier(BankLoanDossierException exception, HttpServletRequest request) {
        return response(exception.getStatus(), exception.getCode(), exception.getMessage(), exception.getDetails(), request);
    }
    @ExceptionHandler(VinReservationException.class)
    public ResponseEntity<ApiErrorResponse> vinReservation(VinReservationException exception, HttpServletRequest request) {
        return response(exception.getStatus(), exception.getCode(), exception.getMessage(), exception.getDetails(), request);
    }

    @ExceptionHandler(ContractException.class)
    public ResponseEntity<ApiErrorResponse> contract(ContractException exception, HttpServletRequest request) {
        return response(exception.getStatus(), exception.getCode(), exception.getMessage(), exception.getDetails(), request);
    }

    @ExceptionHandler(HandoverException.class)
    public ResponseEntity<ApiErrorResponse> handover(HandoverException exception, HttpServletRequest request) {
        return response(exception.getStatus(), exception.getCode(), exception.getMessage(), Map.of(), request);
    }
    @ExceptionHandler(PreDeliveryAccessoryException.class)
    public ResponseEntity<ApiErrorResponse> preDeliveryAccessory(PreDeliveryAccessoryException exception,
            HttpServletRequest request) {
        return response(exception.getStatus(), exception.getCode(), exception.getMessage(), exception.getDetails(), request);
    }
    @ExceptionHandler(QuotationException.class)
    public ResponseEntity<ApiErrorResponse> quotation(QuotationException exception, HttpServletRequest request) {
        return response(exception.getStatus(), exception.getCode(), exception.getMessage(), exception.getDetails(), request);
    }
    @ExceptionHandler(PromotionException.class)
    public ResponseEntity<ApiErrorResponse> promotion(PromotionException exception, HttpServletRequest request) {
        return response(exception.getStatus(), exception.getCode(), exception.getMessage(), exception.getDetails(), request);
    }
    @ExceptionHandler(TestDriveException.class)
    public ResponseEntity<ApiErrorResponse> testDrive(TestDriveException exception, HttpServletRequest request) {
        return response(exception.getStatus(), exception.getCode(), exception.getMessage(), exception.getDetails(), request);
    }
    @ExceptionHandler(LeadAssignmentNotAllowedException.class)
    public ResponseEntity<ApiErrorResponse> assignmentNotAllowed(LeadAssignmentNotAllowedException exception,
            HttpServletRequest request) {
        return response(422, "LEAD_ASSIGNMENT_NOT_ALLOWED", "Lead assignment is not allowed",
                Map.of("status", exception.getStatus().name()), request);
    }
    @ExceptionHandler(LeadNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> leadNotFound(LeadNotFoundException exception, HttpServletRequest request) {
        return response(404, "LEAD_NOT_FOUND", "Lead not found", Map.of(), request);
    }

    @ExceptionHandler(LeadCodeGenerationException.class)
    public ResponseEntity<ApiErrorResponse> leadCodeGeneration(LeadCodeGenerationException exception,
            HttpServletRequest request) {
        return response(503, "LEAD_CODE_GENERATION_FAILED", exception.getMessage(), Map.of(), request);
    }

    @ExceptionHandler(LeadActivityException.class)
    public ResponseEntity<ApiErrorResponse> leadActivity(LeadActivityException exception, HttpServletRequest request) {
        return response(422, exception.getCode(), exception.getMessage(), Map.of(), request);
    }

    @ExceptionHandler(LeadConversionException.class)
    public ResponseEntity<ApiErrorResponse> leadConversion(LeadConversionException exception, HttpServletRequest request) {
        return response(422, exception.getCode(), exception.getMessage(), Map.of(), request);
    }

    @ExceptionHandler(LeadStatusException.class)
    public ResponseEntity<ApiErrorResponse> leadStatus(LeadStatusException exception, HttpServletRequest request) {
        return response(422, exception.getCode(), "Lead status change is not allowed",
                Map.of("from", exception.getFrom().name(), "to", exception.getTo().name()), request);
    }

    @ExceptionHandler(CustomerNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> customerNotFound(CustomerNotFoundException exception, HttpServletRequest request) {
        return response(404, "CUSTOMER_NOT_FOUND", "Customer not found", Map.of(), request);
    }

    @ExceptionHandler(CustomerConflictException.class)
    public ResponseEntity<ApiErrorResponse> customerConflict(CustomerConflictException exception, HttpServletRequest request) {
        return response(409, "CUSTOMER_CONFLICT", "Customer phone or identity number already exists", Map.of(), request);
    }

    @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
    public ResponseEntity<ApiErrorResponse> integrity(Exception exception, HttpServletRequest request) {
        return response(500, "INTERNAL_ERROR", "An unexpected error occurred", Map.of(), request);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> validation(MethodArgumentNotValidException exception,
            HttpServletRequest request) {
        Map<String, List<String>> details = new LinkedHashMap<>();
        exception.getBindingResult().getFieldErrors().forEach(error ->
                details.computeIfAbsent(error.getField(), key -> new java.util.ArrayList<>())
                        .add(error.isBindingFailure() || error.getDefaultMessage() == null ? "Invalid value" : error.getDefaultMessage()));
        return response(400, "VALIDATION_ERROR", "Invalid request data", details, request);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, ConstraintViolationException.class,
            org.springframework.beans.TypeMismatchException.class})
    public ResponseEntity<ApiErrorResponse> invalidRequest(Exception exception, HttpServletRequest request) {
        return response(400, "INVALID_REQUEST", "Invalid request data", Map.of(), request);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiErrorResponse> denied(AccessDeniedException exception, HttpServletRequest request) {
        return response(403, "FORBIDDEN", "Access denied", Map.of(), request);
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ApiErrorResponse> unauthenticated(AuthenticationException exception, HttpServletRequest request) {
        return response(401, "UNAUTHORIZED", "Authentication required or invalid credentials", Map.of(), request);
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<ApiErrorResponse> database(DataAccessException exception, HttpServletRequest request) {
        if (isTestDrivePath(request) && TestDriveException.isLockTimeout(exception)) {
            return testDrive(TestDriveException.lockTimeout(), request);
        }
        return response(503, "DATABASE_UNAVAILABLE", "Database is unavailable", Map.of(), request);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiErrorResponse> maxUploadSize(MaxUploadSizeExceededException exception,
            HttpServletRequest request) {
        return response(413, "PAYLOAD_TOO_LARGE", "Uploaded file exceeds maximum allowed size", Map.of(), request);
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ApiErrorResponse> status(ResponseStatusException exception, HttpServletRequest request) {
        int status = exception.getStatusCode().value();
        return response(status, code(status), message(status), Map.of(), request);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> unexpected(Exception exception, HttpServletRequest request) {
        if (isTestDrivePath(request) && TestDriveException.isLockTimeout(exception)) {
            return testDrive(TestDriveException.lockTimeout(), request);
        }
        if (exception instanceof ErrorResponse error) {
            int status = error.getStatusCode().value();
            return response(status, code(status), message(status), Map.of(), request);
        }
        StackTraceElement[] stack = exception.getStackTrace();
        String topFrame = stack.length > 0
                ? stack[0].getClassName() + "." + stack[0].getMethodName() + ":" + stack[0].getLineNumber()
                : "unknown";
        log.error("Unhandled sales-service exception class={} location={} message={}",
                exception.getClass().getName(), topFrame, sanitize(exception.getMessage()));
        return response(500, "INTERNAL_ERROR", "An unexpected error occurred", Map.of(), request);
    }

    private static boolean isTestDrivePath(HttpServletRequest request) {
        String uri = request.getRequestURI();
        return uri.startsWith("/api/v1/sales/test-drives")
                || uri.startsWith("/api/v1/sales/test-drive-requests")
                || uri.startsWith("/api/v1/sales/me/test-drive-requests");
    }

    private static String sanitize(String message) {
        if (message == null) return "";
        return message.replaceAll("(?i)jdbc:[^\\s]+", "[jdbc-redacted]")
                .replaceAll("(?i)password\\s*=\\s*[^\\s]+", "password=[redacted]")
                .replaceAll("(?i)bearer\\s+[^\\s]+", "Bearer [redacted]")
                .replaceAll("(?i)\\b\\d{9,15}\\b", "[number-redacted]")
                .replaceAll("(?i)\\b[0-9a-f]{8}-[0-9a-f-]{27,36}\\b", "[uuid-redacted]");
    }

    private static String code(int status) {
        return switch (status) {
            case 400 -> "INVALID_REQUEST";
            case 401 -> "UNAUTHORIZED";
            case 403 -> "FORBIDDEN";
            case 404 -> "NOT_FOUND";
            case 409 -> "CONFLICT";
            case 422 -> "UNPROCESSABLE_ENTITY";
            default -> "HTTP_" + status;
        };
    }

    private static String message(int status) {
        HttpStatus http = HttpStatus.resolve(status);
        return http == null ? "Request failed" : http.getReasonPhrase();
    }

    private static ResponseEntity<ApiErrorResponse> response(int status, String code, String message,
            Map<String, ?> details, HttpServletRequest request) {
        return ResponseEntity.status(status).body(ApiErrorResponse.of(status, code, message, details, request.getRequestURI()));
    }
}
