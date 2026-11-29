package com.youtube.automation.exception;

/**
 * Thrown when a pipeline step fails. Carries the original
 * {@link ErrorCode} so callers can tell which step blew up.
 */
public class PipelineException extends BusinessException {

    public PipelineException(ErrorCode errorCode, String message) {
        super(errorCode, message);
    }

    public PipelineException(ErrorCode errorCode, String message, Throwable cause) {
        super(errorCode, message, cause);
    }
}
