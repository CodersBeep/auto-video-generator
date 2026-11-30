package com.youtube.automation.dto.response;

public record ComposeVideoJobResponse(
        VideoJobResponse job,
        UploadResultResponse script
) {
}