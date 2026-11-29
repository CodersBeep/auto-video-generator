package com.youtube.automation.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Body for {@code PUT /video-jobs/{jobId}/script}.
 *
 * <p>Wrapping the script in a JSON object (rather than accepting raw
 * {@code text/plain}) keeps the API consistent and makes future fields
 * like {@code language} cheap to add.</p>
 */
public record UploadScriptRequest(

        @NotBlank
        @Size(max = 100_000)
        String script
) {
}
