package com.youtube.automation.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;
import java.util.Map;

/**
 * Structured error payload. Carries a stable error code, a human-readable
 * message, and (optionally) field-level validation details.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ErrorResponse(
        String code,
        String message,
        String path,
        List<FieldError> fieldErrors,
        Map<String, Object> details
) {

    public record FieldError(String field, String message, Object rejectedValue) { }
}
