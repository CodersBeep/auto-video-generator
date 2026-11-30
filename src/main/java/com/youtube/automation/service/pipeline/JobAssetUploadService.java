package com.youtube.automation.service.pipeline;

import com.youtube.automation.constants.AppConstants;
import com.youtube.automation.dto.response.UploadResultResponse;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.exception.ResourceNotFoundException;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.storage.StorageService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Handles user-provided assets (script text + scene images) for the
 * manual-upload pipeline flow.
 *
 * <p>Kept separate from {@link PipelineService} so the upload surface
 * (input) and the orchestration surface (run/cancel) don't get tangled.
 * Uploads are idempotent — each call replaces what was there before.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class JobAssetUploadService {

    private final VideoJobRepository videoJobRepository;
    private final StorageService storageService;

    /**
     * Persists the script to disk and advances the job's status to
     * {@code SCRIPT_COMPLETED}. Overwrites any prior upload.
     */
    @Transactional
    public UploadResultResponse uploadScript(String jobId, String script) {
        if (!StringUtils.hasText(script)) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "Script is empty");
        }
        VideoJob job = findOrThrow(jobId);

        Path scriptFile = storageService.getScriptPath(jobId).resolve(AppConstants.SCRIPT_FILE_NAME);
        byte[] bytes = script.getBytes(StandardCharsets.UTF_8);
        storageService.saveFile(scriptFile, bytes);

        job.setStatus(storageService.listSceneMedia(jobId).isEmpty()
                ? VideoStatus.SCRIPT_COMPLETED : VideoStatus.IMAGES_COMPLETED);

        log.info("Script uploaded for job {} ({} bytes)", jobId, bytes.length);
        return new UploadResultResponse(jobId, 1, bytes.length, List.of(scriptFile.toString()));
    }

    /**
     * Persists the supplied images in order as {@code scene_1.<ext>},
     * {@code scene_2.<ext>}, ... Wipes any pre-existing images first so
     * the resulting set always matches what the caller sent.
     */
    @Transactional
    public UploadResultResponse uploadImages(String jobId, List<MultipartFile> files) {
        if (files == null || files.isEmpty()) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "No image files provided");
        }
        VideoJob job = findOrThrow(jobId);

        Path imagesDir = storageService.getImagesPath(jobId);
        storageService.clearDirectory(imagesDir);

        List<String> storedAs = new ArrayList<>(files.size());
        long totalBytes = 0L;
        int n = 1;
        for (MultipartFile file : files) {
            if (file.isEmpty()) {
                throw new BusinessException(ErrorCode.VALIDATION_FAILED,
                        "File at position " + n + " is empty");
            }
            String extension = extensionOf(file.getOriginalFilename());
            Path target = imagesDir.resolve("scene_" + n + extension);
            byte[] bytes;
            try {
                bytes = file.getBytes();
            } catch (IOException e) {
                throw new BusinessException(ErrorCode.STORAGE_ERROR,
                        "Failed to read uploaded file " + file.getOriginalFilename(), e);
            }
            storageService.saveFile(target, bytes);
            storedAs.add(target.toString());
            totalBytes += bytes.length;
            n++;
        }
        if (job.getStatus() == VideoStatus.SCRIPT_COMPLETED) {
            job.setStatus(VideoStatus.IMAGES_COMPLETED);
        }
        log.info("Uploaded {} images for job {} ({} bytes total)", files.size(), jobId, totalBytes);
        return new UploadResultResponse(jobId, files.size(), totalBytes, storedAs);
    }

    private VideoJob findOrThrow(String jobId) {
        return videoJobRepository.lockByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
    }

    /** Returns the file extension including the dot, or {@code .png} if absent. */
    private static String extensionOf(String filename) {
        if (!StringUtils.hasText(filename)) {
            return AppConstants.IMAGE_FILE_EXTENSION;
        }
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) {
            return AppConstants.IMAGE_FILE_EXTENSION;
        }
        return filename.substring(dot).toLowerCase();
    }
}
