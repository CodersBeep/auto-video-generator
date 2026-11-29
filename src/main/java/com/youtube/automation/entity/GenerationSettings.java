package com.youtube.automation.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/**
 * Reusable, named configuration that controls how a video is generated.
 *
 * <p>Examples: "shorts-portrait-tts-en", "long-form-1080p-tts-hi". Decoupled
 * from {@link VideoJob} so the same settings can be reused across many jobs
 * and tweaked without re-coding.</p>
 *
 * <p>Provider fields ({@code voiceProvider}, {@code aiProvider}) intentionally
 * use strings to make it easy to add new providers without schema migrations.
 * They are validated at the service layer.</p>
 */
@Entity
@Table(
        name = "generation_settings",
        indexes = @Index(name = "ix_generation_settings_name", columnList = "name", unique = true)
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@ToString(callSuper = true)
public class GenerationSettings extends BaseEntity {

    @Column(name = "name", nullable = false, unique = true, length = 128)
    private String name;

    @Column(name = "description", length = 1024)
    private String description;

    @Column(name = "language", length = 16)
    private String language;

    @Column(name = "ai_provider", length = 64)
    private String aiProvider;

    @Column(name = "voice_provider", length = 64)
    private String voiceProvider;

    @Column(name = "voice_id", length = 128)
    private String voiceId;

    @Column(name = "video_duration_seconds")
    private Integer videoDurationSeconds;

    @Column(name = "resolution", length = 32)
    private String resolution;

    @Column(name = "fps")
    private Integer fps;

    @Column(name = "video_quality", length = 32)
    private String videoQuality;

    @Column(name = "scene_count")
    private Integer sceneCount;

    @Column(name = "image_style", length = 256)
    private String imageStyle;

    @Column(name = "active", nullable = false)
    private Boolean active;
}
