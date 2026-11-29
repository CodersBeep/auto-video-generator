package com.youtube.automation.service.pipeline;

import com.youtube.automation.dto.request.CreateVideoJobRequest;
import com.youtube.automation.entity.GenerationSettings;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.exception.ResourceNotFoundException;
import com.youtube.automation.model.JobType;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.GenerationSettingsRepository;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.storage.StorageService;
import com.youtube.automation.util.IdGenerator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Default {@link PipelineService} implementation.
 *
 * <p>Synchronous bits — job creation, storage setup, cancellation. The
 * actual pipeline runs asynchronously on {@code pipelineTaskExecutor} via
 * {@link VideoPipelineOrchestrator#run(String)}.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PipelineServiceImpl implements PipelineService {

    private final VideoJobRepository videoJobRepository;
    private final GenerationSettingsRepository generationSettingsRepository;
    private final StorageService storageService;
    private final VideoPipelineOrchestrator orchestrator;

    @Override
    @Transactional
    public VideoJob createJob(CreateVideoJobRequest request) {
        String jobId = IdGenerator.newJobId();

        VideoJob job = VideoJob.builder()
                .jobId(jobId)
                .topic(request.topic())
                .title(request.title())
                .thumbnailHeadline(request.thumbnailHeadline())
                .description(request.description())
                .tags(request.tags())
                .status(VideoStatus.PENDING)
                .jobType(request.jobType() == null ? JobType.SINGLE_VIDEO : request.jobType())
                .storagePath(storageService.createJobDirectory(jobId).toString())
                .build();

        VideoJob saved = videoJobRepository.save(job);
        log.info("Created VideoJob {} for topic '{}'", jobId, request.topic());
        return saved;
    }

    @Override
    @Transactional(readOnly = true)
    public void processUploaded(String jobId) {
        VideoJob job = videoJobRepository.findByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
        log.info("Processing uploaded assets for job {} (current status: {})", jobId, job.getStatus());
        dispatchAfterCommit(jobId);
    }

    @Override
    @Transactional
    public void cancelPipeline(String jobId) {
        VideoJob job = videoJobRepository.findByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
        if (isTerminal(job.getStatus())) {
            log.info("cancelPipeline called on terminal job {} (status={}); no-op", jobId, job.getStatus());
            return;
        }
        job.setStatus(VideoStatus.CANCELLED);
        videoJobRepository.save(job);
    }

    @Override
    @Transactional(readOnly = true)
    public VideoJob getPipelineStatus(String jobId) {
        return videoJobRepository.findByJobIdWithScenes(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
    }

    /**
     * Defer the async dispatch until the surrounding transaction commits.
     * Otherwise the orchestrator's worker thread could try to load the
     * job before its row is visible to other connections.
     */
    private void dispatchAfterCommit(String jobId) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    orchestrator.run(jobId);
                }
            });
        } else {
            orchestrator.run(jobId);
        }
    }

    private GenerationSettings resolveSettings(Long settingsId) {
        if (settingsId == null) {
            return null;
        }
        return generationSettingsRepository.findById(settingsId)
                .orElseThrow(() -> ResourceNotFoundException.of("GenerationSettings", settingsId));
    }

    private boolean isTerminal(VideoStatus status) {
        return status == VideoStatus.COMPLETED
                || status == VideoStatus.FAILED
                || status == VideoStatus.CANCELLED;
    }
}
