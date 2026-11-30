package com.youtube.automation.repository;

import com.youtube.automation.entity.YoutubeUpload;
import com.youtube.automation.model.UploadStatus;
import com.youtube.automation.model.VideoStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * Spring Data repository for {@link YoutubeUpload}.
 */
@Repository
public interface YoutubeUploadRepository extends JpaRepository<YoutubeUpload, Long> {

    @Override
    @EntityGraph(attributePaths = "videoJob")
    Optional<YoutubeUpload> findById(Long id);

    @Query("""
            SELECT DISTINCT j.jobId FROM YoutubeUpload u JOIN u.videoJob j
            WHERE j.status = :jobStatus AND u.status = :uploadStatus
              AND u.youtubeVideoId IS NOT NULL AND u.uploadedAt <= :cutoff
              AND u.uploadedAt >= j.updatedAt
            """)
    List<String> findCleanupCandidates(@Param("jobStatus") VideoStatus jobStatus,
                                       @Param("uploadStatus") UploadStatus uploadStatus,
                                       @Param("cutoff") Instant cutoff);

    boolean existsByVideoJobIdAndStatus(Long videoJobId, UploadStatus status);

    @EntityGraph(attributePaths = "videoJob")
    List<YoutubeUpload> findByVideoJobId(Long videoJobId);
}
