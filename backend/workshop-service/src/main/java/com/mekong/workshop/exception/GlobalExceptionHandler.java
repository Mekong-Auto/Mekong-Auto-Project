package com.mekong.workshop.exception;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.OffsetDateTime;
import java.time.ZoneId;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger logger = LoggerFactory.getLogger(GlobalExceptionHandler.class);
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ApiError> handle(BusinessException exception) {
        HttpStatus status = exception.getStatus();
        return ResponseEntity.status(status)
                .body(error(status.value(), exception.getCode(),
                        exception.getReason() == null ? exception.getMessage() : exception.getReason(),
                        exception.getDetails()));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ApiError> handle(ResponseStatusException exception) {
        HttpStatus status = HttpStatus.resolve(exception.getStatusCode().value());
        int statusValue = status == null ? 500 : status.value();
        return ResponseEntity.status(exception.getStatusCode())
                .body(error(statusValue, defaultCode(statusValue),
                        exception.getReason() == null ? exception.getMessage() : exception.getReason()));
    }

    @ExceptionHandler(org.springframework.web.HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiError> handleMethodNotAllowed(
            org.springframework.web.HttpRequestMethodNotSupportedException exception) {
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
                .body(error(405, "METHOD_NOT_ALLOWED", "Phương thức HTTP không được hỗ trợ."));
    }

    @ExceptionHandler(org.springframework.web.HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ApiError> handleUnsupportedMediaType(
            org.springframework.web.HttpMediaTypeNotSupportedException exception) {
        return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
                .body(error(415, "UNSUPPORTED_MEDIA_TYPE", "Kiểu nội dung của request không được hỗ trợ."));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiError> handlePayloadTooLarge(MaxUploadSizeExceededException exception) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                .body(error(413, "PAYLOAD_TOO_LARGE", "Tệp tải lên vượt quá dung lượng cho phép."));
    }

    @ExceptionHandler({
            MethodArgumentNotValidException.class,
            IllegalArgumentException.class,
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class,
            MissingRequestHeaderException.class,
            MissingServletRequestPartException.class,
            MultipartException.class
    })
    public ResponseEntity<ApiError> handleBadRequest(Exception exception) {
        return ResponseEntity.badRequest().body(error(400, "INVALID_REQUEST", resolveBadRequestMessage(exception)));
    }

    private String resolveBadRequestMessage(Exception exception) {
        if (exception instanceof MethodArgumentNotValidException validation) {
            var allErrors = validation.getBindingResult().getAllErrors();
            return allErrors.isEmpty()
                    ? "Dữ liệu yêu cầu không hợp lệ."
                    : allErrors.get(0).getDefaultMessage();
        }
        if (exception instanceof HttpMessageNotReadableException) {
            return "Request body is missing or malformed";
        }
        if (exception instanceof MethodArgumentTypeMismatchException mismatch) {
            String paramName = mismatch.getName();
            return paramName == null || paramName.isBlank()
                    ? "Tham số yêu cầu không đúng định dạng."
                    : "Tham số '" + paramName + "' không đúng định dạng.";
        }
        if (exception instanceof MissingServletRequestPartException missingPart) {
            String partName = missingPart.getRequestPartName();
            return partName == null || partName.isBlank()
                    ? "Thiếu phần tệp bắt buộc trong yêu cầu tải lên."
                    : "Thiếu phần dữ liệu '" + partName + "' trong yêu cầu tải lên.";
        }
        if (exception instanceof MultipartException) {
            return "Yêu cầu tải lên multipart không hợp lệ.";
        }
        return exception.getMessage();
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiError> handleConflict(DataIntegrityViolationException exception) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(error(409, "DATA_CONFLICT", "Xảy ra xung đột dữ liệu. Vui lòng thử lại."));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ApiError> handleNotFound(NoResourceFoundException exception) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(error(404, "RESOURCE_NOT_FOUND", "Không tìm thấy tài nguyên."));
    }

    @ExceptionHandler({AccessDeniedException.class, AuthorizationDeniedException.class})
    public ResponseEntity<ApiError> handleAccessDenied(AccessDeniedException exception) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(error(403, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này."));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiError> handleUnexpected(Exception exception) {
        logger.error("Unhandled workshop API exception", exception);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(error(500, "INTERNAL_SERVER_ERROR", "Hệ thống đang gặp sự cố. Vui lòng thử lại sau."));
    }

    private ApiError error(int status, String code, String message) {
        return error(status, code, message, null);
    }

    private ApiError error(int status, String code, String message, java.util.Map<String, Object> details) {
        return new ApiError(status, code, message,
                OffsetDateTime.now(VIETNAM_ZONE), details);
    }

    private String defaultCode(int status) {
        return switch (status) {
            case 400 -> "INVALID_REQUEST";
            case 401 -> "UNAUTHORIZED";
            case 403 -> "FORBIDDEN";
            case 404 -> "RESOURCE_NOT_FOUND";
            case 405 -> "METHOD_NOT_ALLOWED";
            case 409 -> "DATA_CONFLICT";
            case 413 -> "PAYLOAD_TOO_LARGE";
            case 415 -> "UNSUPPORTED_MEDIA_TYPE";
            case 422 -> "VALIDATION_FAILED";
            case 429 -> "TOO_MANY_REQUESTS";
            case 500 -> "INTERNAL_SERVER_ERROR";
            case 502 -> "BAD_GATEWAY";
            case 503 -> "SERVICE_UNAVAILABLE";
            default -> status >= 400 && status < 500 ? "REQUEST_REJECTED" : null;
        };
    }

}
