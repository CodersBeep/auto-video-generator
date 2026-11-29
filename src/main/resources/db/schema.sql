-- =============================================================================
-- youtube-automation - MySQL schema
--
-- Idempotent: safe to run more than once (uses CREATE TABLE IF NOT EXISTS).
-- Does NOT drop data. For a clean teardown run drop.sql first.
--
-- Run:    mysql -u root -p < src/main/resources/db/schema.sql
-- =============================================================================

CREATE DATABASE IF NOT EXISTS youtube_automation
    DEFAULT CHARACTER SET utf8mb4
    DEFAULT COLLATE utf8mb4_unicode_ci;

USE youtube_automation;

-- -----------------------------------------------------------------------------
-- generation_settings
--   Reusable, named generation profiles. Referenced by video_job.settings_id.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS generation_settings (
    id                       BIGINT          NOT NULL AUTO_INCREMENT,
    version                  BIGINT          NOT NULL,
    created_at               DATETIME(6)     NOT NULL,
    updated_at               DATETIME(6)     NOT NULL,

    name                     VARCHAR(128)    NOT NULL,
    description              VARCHAR(1024),
    language                 VARCHAR(16),
    ai_provider              VARCHAR(64),
    voice_provider           VARCHAR(64),
    voice_id                 VARCHAR(128),
    video_duration_seconds   INT,
    resolution               VARCHAR(32),
    fps                      INT,
    video_quality            VARCHAR(32),
    scene_count              INT,
    image_style              VARCHAR(256),
    active                   TINYINT(1)      NOT NULL,

    PRIMARY KEY (id),
    UNIQUE KEY ix_generation_settings_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- video_job
--   Root aggregate for one end-to-end video generation run.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS video_job (
    id              BIGINT       NOT NULL AUTO_INCREMENT,
    version         BIGINT       NOT NULL,
    created_at      DATETIME(6)  NOT NULL,
    updated_at      DATETIME(6)  NOT NULL,

    job_id              VARCHAR(64)  NOT NULL,
    topic               VARCHAR(512) NOT NULL,
    title               VARCHAR(512),
    thumbnail_headline  VARCHAR(512),
    description         TEXT,
    tags            VARCHAR(1024),
    status          VARCHAR(32)  NOT NULL,
    job_type        VARCHAR(32)  NOT NULL,
    storage_path    VARCHAR(1024),
    error_message   TEXT,
    started_at      DATETIME(6),
    completed_at    DATETIME(6),
    settings_id     BIGINT,

    PRIMARY KEY (id),
    UNIQUE KEY ix_video_job_job_id (job_id),
    KEY ix_video_job_status (status),
    KEY ix_video_job_settings (settings_id),
    CONSTRAINT fk_video_job_settings
        FOREIGN KEY (settings_id) REFERENCES generation_settings (id)
        ON UPDATE RESTRICT ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- scene
--   Per-scene assets within a video_job. Deleted with the parent job.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scene (
    id                BIGINT       NOT NULL AUTO_INCREMENT,
    version           BIGINT       NOT NULL,
    created_at        DATETIME(6)  NOT NULL,
    updated_at        DATETIME(6)  NOT NULL,

    video_job_id      BIGINT       NOT NULL,
    scene_number      INT          NOT NULL,
    role              VARCHAR(16)  NOT NULL DEFAULT 'BODY',
    script_text       TEXT         NOT NULL,
    image_prompt      TEXT,
    image_path        VARCHAR(1024),
    audio_path        VARCHAR(1024),
    duration_seconds  DOUBLE,

    PRIMARY KEY (id),
    UNIQUE KEY uq_scene_job_number (video_job_id, scene_number),
    KEY ix_scene_video_job (video_job_id),
    CONSTRAINT fk_scene_video_job
        FOREIGN KEY (video_job_id) REFERENCES video_job (id)
        ON UPDATE RESTRICT ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- youtube_upload
--   One record per upload of a rendered video to a specific YouTube channel.
--   A single video_job may have many uploads (multi-channel publishing).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS youtube_upload (
    id                  BIGINT       NOT NULL AUTO_INCREMENT,
    version             BIGINT       NOT NULL,
    created_at          DATETIME(6)  NOT NULL,
    updated_at          DATETIME(6)  NOT NULL,

    video_job_id        BIGINT       NOT NULL,
    channel_id          VARCHAR(128),
    youtube_video_id    VARCHAR(64),
    title               VARCHAR(512) NOT NULL,
    description         TEXT,
    tags                VARCHAR(1024),
    category_id         VARCHAR(16),
    privacy_status      VARCHAR(32),
    status              VARCHAR(32)  NOT NULL,
    scheduled_at        DATETIME(6),
    uploaded_at         DATETIME(6),
    error_message       TEXT,

    PRIMARY KEY (id),
    KEY ix_youtube_upload_status (status),
    KEY ix_youtube_upload_video_job (video_job_id),
    KEY ix_youtube_upload_scheduled (scheduled_at),
    CONSTRAINT fk_youtube_upload_video_job
        FOREIGN KEY (video_job_id) REFERENCES video_job (id)
        ON UPDATE RESTRICT ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
