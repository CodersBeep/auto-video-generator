package com.youtube.automation.exception;

import lombok.Getter;

/**
 * Base class for expected, domain-level failures.
 *
 * <p>Subclass for specific scenarios that need dedicated handling. The
 * {@link ErrorCode} drives the HTTP status and the client-visible error
 * code via {@link GlobalExceptionHandler}.</p>
 */
@Getter
public class BusinessException extends RuntimeException {

    private final ErrorCode errorCode;

    public BusinessException(ErrorCode errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    public BusinessException(ErrorCode errorCode, String message, Throwable cause) {
        super(message, cause);
        this.errorCode = errorCode;
    }
}
