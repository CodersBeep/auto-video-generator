package com.youtube.automation.exception;

import com.youtube.automation.dto.response.ApiResponse;
import com.youtube.automation.dto.response.ErrorResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.NoHandlerFoundException;

import java.util.List;

/**
 * Translates exceptions thrown anywhere in the controller layer (and below)
 * into the uniform {@link ApiResponse} envelope.
 *
 * <p>Always log at the appropriate level here so individual services don't
 * need to. {@link BusinessException}s are expected and logged at WARN;
 * anything else is logged at ERROR with the stack trace.</p>
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNotFound(ResourceNotFoundException ex, HttpServletRequest req) {
        log.warn("Not found: {} ({})", ex.getMessage(), req.getRequestURI());
        return build(ex.getErrorCode(), ex.getMessage(), req, null);
    }

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ApiResponse<Void>> handleBusiness(BusinessException ex, HttpServletRequest req) {
        log.warn("Business error [{}]: {}", ex.getErrorCode().code(), ex.getMessage());
        return build(ex.getErrorCode(), ex.getMessage(), req, null);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse<Void>> handleValidation(MethodArgumentNotValidException ex, HttpServletRequest req) {
        List<ErrorResponse.FieldError> fieldErrors = ex.getBindingResult().getFieldErrors().stream()
                .map(this::toFieldError)
                .toList();
        ErrorResponse error = new ErrorResponse(
                ErrorCode.VALIDATION_FAILED.code(),
                "Request validation failed",
                req.getRequestURI(),
                fieldErrors,
                null
        );
        return ResponseEntity.status(ErrorCode.VALIDATION_FAILED.httpStatus()).body(ApiResponse.error(error));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiResponse<Void>> handleConstraint(ConstraintViolationException ex, HttpServletRequest req) {
        log.warn("Constraint violation: {}", ex.getMessage());
        return build(ErrorCode.VALIDATION_FAILED, ex.getMessage(), req, null);
    }

    @ExceptionHandler(NoHandlerFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNoHandler(NoHandlerFoundException ex, HttpServletRequest req) {
        return build(ErrorCode.RESOURCE_NOT_FOUND, "No handler for " + req.getRequestURI(), req, null);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<Void>> handleAny(Exception ex, HttpServletRequest req) {
        log.error("Unhandled exception at {}", req.getRequestURI(), ex);
        return build(ErrorCode.INTERNAL_ERROR, "An unexpected error occurred", req, null);
    }

    private ResponseEntity<ApiResponse<Void>> build(ErrorCode code,
                                                    String message,
                                                    HttpServletRequest req,
                                                    List<ErrorResponse.FieldError> fieldErrors) {
        HttpStatus status = code.httpStatus();
        ErrorResponse error = new ErrorResponse(code.code(), message, req.getRequestURI(), fieldErrors, null);
        return ResponseEntity.status(status).body(ApiResponse.error(error));
    }

    private ErrorResponse.FieldError toFieldError(FieldError fe) {
        return new ErrorResponse.FieldError(fe.getField(), fe.getDefaultMessage(), fe.getRejectedValue());
    }
}
