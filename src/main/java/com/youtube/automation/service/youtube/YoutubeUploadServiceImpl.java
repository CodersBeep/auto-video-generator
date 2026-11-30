package com.youtube.automation.service.youtube;

import com.google.api.client.http.HttpResponseException;
import com.google.api.services.youtube.YouTube;
import com.youtube.automation.config.properties.YoutubeProperties;
import com.youtube.automation.constants.AppConstants;
import com.youtube.automation.dto.request.YoutubeUploadRequest;
import com.youtube.automation.entity.YoutubeUpload;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.exception.ResourceNotFoundException;
import com.youtube.automation.model.UploadStatus;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.repository.YoutubeUploadRepository;
import com.youtube.automation.service.storage.StorageService;
import com.youtube.automation.youtube.YoutubeApiClient;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class YoutubeUploadServiceImpl implements YoutubeUploadService {

    private final YoutubeUploadRepository uploadRepository;
    private final VideoJobRepository jobRepository;
    private final YoutubeApiClient youtubeApiClient;
    private final YoutubeProperties properties;
    private final StorageService storageService;
    private final TransactionTemplate transactionTemplate;

    @Override
    public YoutubeUpload upload(YoutubeUploadRequest request) {
        if (request.channelId() == null || !request.channelId().matches("UC[A-Za-z0-9_-]{22}")) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "A valid YouTube channel ID is required");
        }
        if (request.privacyStatus() != null && !"private".equals(request.privacyStatus())) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "Only private uploads are supported");
        }

        var job = jobRepository.findByJobId(request.jobId())
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", request.jobId()));
        Path video = storageService.getVideosPath(job.getJobId())
                .resolve("final" + AppConstants.VIDEO_FILE_EXTENSION);
        YoutubeUpload upload = transactionTemplate.execute(transaction -> claimUpload(request));
        if (!Files.isRegularFile(video) || !Files.isReadable(video)) {
            throw recordKnownFailure(request.jobId(), upload, ErrorCode.CONFLICT, "The rendered MP4 is missing or unreadable");
        }

        YouTube youtube;
        try {
            youtube = youtubeApiClient.authorizeChannel(request.channelId());
        } catch (IOException | BusinessException e) {
            throw recordKnownFailure(request.jobId(), upload, ErrorCode.YOUTUBE_UPLOAD_FAILED,
                    "Could not authorize YouTube. Check the OAuth client and channel refresh token.");
        }
        String videoId;
        try {
            videoId = youtubeApiClient.uploadVideo(youtube, upload, video);
        } catch (IOException e) {
            recordUploadError(request.jobId(), upload, e);
            throw new BusinessException(ErrorCode.YOUTUBE_UPLOAD_FAILED, upload.getErrorMessage());
        }
        upload.setYoutubeVideoId(videoId);
        upload.setUploadedAt(Instant.now());
        upload.setStatus(UploadStatus.UPLOADED);
        YoutubeUpload saved = persistResult(request.jobId(), upload);
        return uploadRepository.findById(saved.getId())
                .orElseThrow(() -> ResourceNotFoundException.of("YoutubeUpload", saved.getId()));
    }

    private YoutubeUpload claimUpload(YoutubeUploadRequest request) {
        var job = jobRepository.lockByJobId(request.jobId())
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", request.jobId()));
        if (job.getStatus() != VideoStatus.READY_FOR_UPLOAD) {
            throw new BusinessException(ErrorCode.CONFLICT, "The video job is not ready for upload");
        }
        for (YoutubeUpload existing : uploadRepository.findByVideoJobId(job.getId())) {
            if (request.channelId().equals(existing.getChannelId())) {
                if (existing.getStatus() == UploadStatus.UPLOADING || existing.getStatus() == UploadStatus.UPLOADED) {
                    throw new BusinessException(ErrorCode.CONFLICT,
                            "An upload already exists for this job and channel. Check its status before retrying.");
                }
            }
        }
        return uploadRepository.save(YoutubeUpload.builder()
                .videoJob(job)
                .channelId(request.channelId())
                .title(request.title())
                .description(request.description())
                .tags(request.tags())
                .categoryId(request.categoryId() == null ? properties.defaultCategoryId() : request.categoryId())
                .privacyStatus("private")
                .status(UploadStatus.UPLOADING)
                .build());
    }

    private BusinessException recordKnownFailure(String jobId, YoutubeUpload upload, ErrorCode code, String message) {
        upload.setStatus(UploadStatus.FAILED);
        upload.setErrorMessage(message);
        persistResult(jobId, upload);
        return new BusinessException(code, message);
    }

    private void recordUploadError(String jobId, YoutubeUpload upload, IOException error) {
        if (error instanceof HttpResponseException response
                && response.getStatusCode() >= 400 && response.getStatusCode() < 500
                && response.getStatusCode() != 408) {
            upload.setStatus(UploadStatus.FAILED);
            upload.setErrorMessage("YouTube rejected the upload (HTTP " + response.getStatusCode() + ")");
        } else {
            upload.setErrorMessage("Upload outcome is uncertain. Check YouTube Studio before retrying.");
        }
        persistResult(jobId, upload);
    }

    private YoutubeUpload persistResult(String jobId, YoutubeUpload upload) {
        return transactionTemplate.execute(transaction -> {
            jobRepository.acquireWriteLock(jobId);
            return uploadRepository.save(upload);
        });
    }

    @Override
    public List<YoutubeUpload> listUploadsForJob(String jobId) {
        var job = jobRepository.findByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
        return uploadRepository.findByVideoJobId(job.getId());
    }
}
