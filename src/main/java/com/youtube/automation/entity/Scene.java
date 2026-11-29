package com.youtube.automation.entity;

import com.youtube.automation.model.SceneRole;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/**
 * One scene within a {@link VideoJob}: a chunk of narration text paired with
 * a generated image and an audio file.
 *
 * <p>Scenes are ordered within a job by {@code sceneNumber} starting at 1.</p>
 */
@Entity
@Table(
        name = "scene",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_scene_job_number",
                columnNames = {"video_job_id", "scene_number"}
        ),
        indexes = @Index(name = "ix_scene_video_job", columnList = "video_job_id")
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@ToString(callSuper = true, exclude = "videoJob")
public class Scene extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "video_job_id", nullable = false)
    private VideoJob videoJob;

    @Column(name = "scene_number", nullable = false)
    private Integer sceneNumber;

    /** Whether this is the synthetic hook opener or a normal body scene. */
    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "role", length = 16, nullable = false)
    private SceneRole role = SceneRole.BODY;

    @Column(name = "script_text", columnDefinition = "TEXT", nullable = false)
    private String scriptText;

    @Column(name = "image_prompt", columnDefinition = "TEXT")
    private String imagePrompt;

    @Column(name = "image_path", length = 1024)
    private String imagePath;

    /**
     * Narration audio for this scene. BODY scenes share the single continuous
     * body track ({@code narration.mp3}) — the voice-over is one unbroken read
     * with visuals cut underneath it — so this points at that shared file. The
     * HOOK scene has its own short audio (a separate opening beat).
     */
    @Column(name = "audio_path", length = 1024)
    private String audioPath;

    /**
     * This scene's exact slice of the narration, in seconds. Set by the
     * narration step (summed from its sentences) and used by the video step to
     * time the visual — body clips carry no audio of their own.
     */
    @Column(name = "duration_seconds")
    private Double durationSeconds;
}
