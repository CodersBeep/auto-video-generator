package com.youtube.automation.entity;

import com.youtube.automation.model.JobType;
import com.youtube.automation.model.VideoStatus;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Root aggregate for a single end-to-end video generation run.
 *
 * <p>Owns the list of {@link Scene}s and is referenced by one or more
 * {@link YoutubeUpload} records (a single video may be uploaded to multiple
 * channels).</p>
 */
@Entity
@Table(
        name = "video_job",
        indexes = {
                @Index(name = "ix_video_job_status", columnList = "status"),
                @Index(name = "ix_video_job_job_id", columnList = "job_id", unique = true)
        }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@ToString(callSuper = true, exclude = {"scenes", "uploads"})
public class VideoJob extends BaseEntity {

    /** External, stable, URL-safe identifier (UUID). Used in storage paths and API responses. */
    @Column(name = "job_id", nullable = false, unique = true, length = 64)
    private String jobId;

    @Column(name = "topic", nullable = false, length = 512)
    private String topic;

    @Column(name = "title", length = 512)
    private String title;

    /** Optional punchy headline burned onto the thumbnail; falls back to {@link #topic} when blank. */
    @Column(name = "thumbnail_headline", length = 512)
    private String thumbnailHeadline;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "tags", length = 1024)
    private String tags;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 32)
    private VideoStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "job_type", nullable = false, length = 32)
    private JobType jobType;

    @Column(name = "storage_path", length = 1024)
    private String storagePath;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "settings_id")
    private GenerationSettings settings;

    @OneToMany(mappedBy = "videoJob", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<Scene> scenes = new ArrayList<>();

    @OneToMany(mappedBy = "videoJob", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<YoutubeUpload> uploads = new ArrayList<>();
}
