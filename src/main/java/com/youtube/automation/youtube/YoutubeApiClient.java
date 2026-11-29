package com.youtube.automation.youtube;

import com.youtube.automation.config.properties.YoutubeProperties;
import com.youtube.automation.entity.YoutubeUpload;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.nio.file.Path;

/**
 * Low-level wrapper around the YouTube Data API v3 client.
 *
 * <p>Resolves per-channel OAuth2 credentials from
 * {@link YoutubeProperties#credentialsStoreDir()} so multiple channels are
 * supported without code changes.</p>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class YoutubeApiClient {

    private final YoutubeProperties youtubeProperties;

    /** Returns the YouTube-assigned video id once upload succeeds. */
    public String uploadVideo(YoutubeUpload upload, Path videoFile, Path thumbnailFile) {
        throw new UnsupportedOperationException("uploadVideo not implemented");
    }

    public void updateThumbnail(String channelId, String youtubeVideoId, Path thumbnailFile) {
        throw new UnsupportedOperationException("updateThumbnail not implemented");
    }
}
