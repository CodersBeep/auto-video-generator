package com.youtube.automation.repository;

import com.youtube.automation.entity.YoutubeUpload;
import com.youtube.automation.model.UploadStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

/**
 * Spring Data repository for {@link YoutubeUpload}.
 */
@Repository
public interface YoutubeUploadRepository extends JpaRepository<YoutubeUpload, Long> {

    List<YoutubeUpload> findByStatus(UploadStatus status);

    List<YoutubeUpload> findByStatusAndScheduledAtBefore(UploadStatus status, Instant cutoff);

    List<YoutubeUpload> findByVideoJobId(Long videoJobId);
}
