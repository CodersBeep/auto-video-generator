package com.youtube.automation.repository;

import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.model.VideoStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * Spring Data repository for {@link VideoJob}.
 *
 * <p>Method derivations only — anything more complex belongs in a separate
 * query class so this contract stays readable.</p>
 */
@Repository
public interface VideoJobRepository extends JpaRepository<VideoJob, Long> {

    Optional<VideoJob> findByJobId(String jobId);

    /** Starts a write transaction before reading on SQLite and takes the row lock on MySQL. */
    @Modifying
    @Query("UPDATE VideoJob j SET j.version = j.version WHERE j.jobId = :jobId")
    void acquireWriteLock(@Param("jobId") String jobId);

    /** Call within a write transaction, before loading this job. */
    default Optional<VideoJob> lockByJobId(String jobId) {
        acquireWriteLock(jobId);
        return findByJobId(jobId);
    }

    /**
     * Loads a job with its {@code settings} relationship initialised in the
     * same query. Required by pipeline steps that need to read settings
     * outside the load transaction (the field is {@code FetchType.LAZY}).
     */
    @Query("SELECT j FROM VideoJob j LEFT JOIN FETCH j.settings WHERE j.jobId = :jobId")
    Optional<VideoJob> findByJobIdWithSettings(@Param("jobId") String jobId);

    /**
     * Loads a job with its {@code scenes} collection initialised in the same
     * query, ordered by scene number. Required by the status read path: the
     * response DTO maps {@code scenes}, but mapping runs in the controller
     * after the load transaction has closed (the collection is
     * {@code FetchType.LAZY}). A single collection fetch is safe — fetching a
     * second bag here would trigger {@code MultipleBagFetchException}.
     */
    @Query("SELECT j FROM VideoJob j LEFT JOIN FETCH j.scenes s WHERE j.jobId = :jobId ORDER BY s.sceneNumber ASC")
    Optional<VideoJob> findByJobIdWithScenes(@Param("jobId") String jobId);

    Page<VideoJob> findByStatus(VideoStatus status, Pageable pageable);

    Page<VideoJob> findByJobIdStartingWithAndStatus(String prefix, VideoStatus status, Pageable pageable);

    @Query("""
            SELECT j FROM VideoJob j WHERE j.status = :status AND NOT EXISTS (
                SELECT u.id FROM YoutubeUpload u WHERE u.videoJob = j AND u.channelId = :channelId
            ) ORDER BY j.createdAt, j.id
            """)
    List<VideoJob> findReadyWithoutUpload(@Param("status") VideoStatus status,
                                          @Param("channelId") String channelId, Pageable pageable);

    boolean existsByJobId(String jobId);

    /** Jobs in any of {@code statuses} whose row has not changed since {@code cutoff}. */
    List<VideoJob> findByStatusInAndUpdatedAtBefore(Collection<VideoStatus> statuses, Instant cutoff);

    /** Jobs with this ID prefix that failed before {@code failedBefore} and were created after {@code createdAfter}. */
    List<VideoJob> findByJobIdStartingWithAndStatusAndCompletedAtBeforeAndCreatedAtAfter(
            String prefix, VideoStatus status, Instant failedBefore, Instant createdAfter);
}
