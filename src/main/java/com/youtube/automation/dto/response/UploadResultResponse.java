package com.youtube.automation.dto.response;

import java.util.List;

/**
 * Confirms what was persisted by an upload endpoint.
 */
public record UploadResultResponse(
        String jobId,
        int fileCount,
        long totalBytes,
        List<String> storedAs
) {
}
