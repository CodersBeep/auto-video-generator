package com.youtube.automation.scheduler;

import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.entity.YoutubeUpload;
import com.youtube.automation.model.UploadStatus;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.repository.YoutubeUploadRepository;
import com.youtube.automation.service.storage.StorageService;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class PublishedRenderCleanupTest {

    private final YoutubeUploadRepository uploads = mock(YoutubeUploadRepository.class);
    private final VideoJobRepository jobs = mock(VideoJobRepository.class);
    private final StorageService storage = mock(StorageService.class);
    private final PublishedRenderCleanup cleanup = new PublishedRenderCleanup(uploads, jobs, storage,
            new TransactionTemplate(mock(PlatformTransactionManager.class)), Duration.ofHours(24));

    @Test
    void clearsGeneratedFilesAfterConfirmedUpload() {
        var job = candidate();
        when(uploads.findByVideoJobId(1L)).thenReturn(List.of(uploaded()));
        Path audio = Path.of("job", "audio");
        Path videos = Path.of("job", "videos");
        when(storage.getAudioPath("job")).thenReturn(audio);
        when(storage.getVideosPath("job")).thenReturn(videos);

        cleanup.cleanPublishedRenders();

        verify(storage).clearDirectory(audio);
        verify(storage).clearDirectory(videos);
        assertEquals(VideoStatus.COMPLETED, job.getStatus());
    }

    @Test
    void preservesFilesWhileAnotherUploadIsInProgress() {
        var job = candidate();
        when(uploads.findByVideoJobId(1L)).thenReturn(List.of(uploaded(),
                YoutubeUpload.builder().status(UploadStatus.UPLOADING).build()));

        cleanup.cleanPublishedRenders();

        verifyNoInteractions(storage);
        assertEquals(VideoStatus.READY_FOR_UPLOAD, job.getStatus());
    }

    @Test
    void preservesNewRenderWhenTheUploadIsForAnOlderRender() {
        var job = candidate();
        job.setUpdatedAt(Instant.now());
        when(uploads.findByVideoJobId(1L)).thenReturn(List.of(uploaded()));

        cleanup.cleanPublishedRenders();

        verifyNoInteractions(storage);
        assertEquals(VideoStatus.READY_FOR_UPLOAD, job.getStatus());
    }

    private VideoJob candidate() {
        var job = VideoJob.builder().jobId("job").status(VideoStatus.READY_FOR_UPLOAD).build();
        job.setId(1L);
        job.setUpdatedAt(Instant.now().minus(Duration.ofDays(3)));
        when(jobs.lockByJobId("job")).thenReturn(Optional.of(job));
        when(uploads.findCleanupCandidates(eq(VideoStatus.READY_FOR_UPLOAD), eq(UploadStatus.UPLOADED), any()))
                .thenReturn(List.of("job"));
        return job;
    }

    private YoutubeUpload uploaded() {
        return YoutubeUpload.builder().status(UploadStatus.UPLOADED).youtubeVideoId("saved-video")
                .uploadedAt(Instant.now().minus(Duration.ofDays(2))).build();
    }
}
