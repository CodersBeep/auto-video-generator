package com.youtube.automation.service.youtube;

import com.youtube.automation.dto.request.ScheduleUploadRequest;
import com.youtube.automation.dto.request.YoutubeUploadRequest;
import com.youtube.automation.entity.YoutubeUpload;

import java.util.List;

/**
 * Uploads finished videos to YouTube, optionally on a future schedule.
 *
 * <p>Designed to support multiple channels per request (selected by
 * {@code channelId}). The implementation will look up the appropriate
 * OAuth2 credentials from the credentials store.</p>
 */
public interface YoutubeUploadService {

    /** Uploads immediately. */
    YoutubeUpload upload(YoutubeUploadRequest request);

    /** Persists an upload record with status {@code SCHEDULED}. */
    YoutubeUpload scheduleUpload(ScheduleUploadRequest request);

    /** Cancels a pending or scheduled upload. */
    void cancelUpload(Long uploadId);

    /** Lists all uploads for a given video job. */
    List<YoutubeUpload> listUploadsForJob(String jobId);
}
