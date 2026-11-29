package com.youtube.automation.entity;

import com.youtube.automation.model.UploadStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

import java.time.Instant;

/**
 * Record of a single upload of a {@link VideoJob}'s rendered video to a
 * specific YouTube channel.
 *
 * <p>Modelled as its own aggregate so a single video can be uploaded to
 * multiple channels and each channel's upload state can be tracked
 * independently.</p>
 */
@Entity
@Table(
        name = "youtube_upload",
        indexes = {
                @Index(name = "ix_youtube_upload_status", columnList = "status"),
                @Index(name = "ix_youtube_upload_video_job", columnList = "video_job_id"),
                @Index(name = "ix_youtube_upload_scheduled", columnList = "scheduled_at")
        }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@ToString(callSuper = true, exclude = "videoJob")
public class YoutubeUpload extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "video_job_id", nullable = false)
    private VideoJob videoJob;

    @Column(name = "channel_id", length = 128)
    private String channelId;

    @Column(name = "youtube_video_id", length = 64)
    private String youtubeVideoId;

    @Column(name = "title", nullable = false, length = 512)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "tags", length = 1024)
    private String tags;

    @Column(name = "category_id", length = 16)
    private String categoryId;

    @Column(name = "privacy_status", length = 32)
    private String privacyStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 32)
    private UploadStatus status;

    @Column(name = "scheduled_at")
    private Instant scheduledAt;

    @Column(name = "uploaded_at")
    private Instant uploadedAt;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;
}
