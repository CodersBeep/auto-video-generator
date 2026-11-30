-- SQLite schema for a single worker. Timestamps use the JDBC driver's timestamp representation.

CREATE TABLE IF NOT EXISTS generation_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    name VARCHAR(128) NOT NULL UNIQUE,
    description VARCHAR(1024),
    language VARCHAR(16),
    ai_provider VARCHAR(64),
    voice_provider VARCHAR(64),
    voice_id VARCHAR(128),
    video_duration_seconds INTEGER,
    resolution VARCHAR(32),
    fps INTEGER,
    video_quality VARCHAR(32),
    scene_count INTEGER,
    image_style VARCHAR(256),
    active BOOLEAN NOT NULL
);

CREATE TABLE IF NOT EXISTS video_job (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    job_id VARCHAR(64) NOT NULL UNIQUE,
    topic VARCHAR(512) NOT NULL,
    title VARCHAR(512),
    thumbnail_headline VARCHAR(512),
    description TEXT,
    tags VARCHAR(1024),
    status VARCHAR(32) NOT NULL,
    job_type VARCHAR(32) NOT NULL,
    storage_path VARCHAR(1024),
    error_message TEXT,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    settings_id BIGINT REFERENCES generation_settings(id) ON UPDATE RESTRICT ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS ix_video_job_status ON video_job(status);
CREATE INDEX IF NOT EXISTS ix_video_job_settings ON video_job(settings_id);

CREATE TABLE IF NOT EXISTS scene (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    video_job_id BIGINT NOT NULL REFERENCES video_job(id) ON UPDATE RESTRICT ON DELETE CASCADE,
    scene_number INTEGER NOT NULL,
    role VARCHAR(16) NOT NULL DEFAULT 'BODY',
    script_text TEXT NOT NULL,
    image_prompt TEXT,
    image_path VARCHAR(1024),
    audio_path VARCHAR(1024),
    duration_seconds DOUBLE,
    UNIQUE (video_job_id, scene_number)
);

CREATE TABLE IF NOT EXISTS youtube_upload (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    video_job_id BIGINT NOT NULL REFERENCES video_job(id) ON UPDATE RESTRICT ON DELETE CASCADE,
    channel_id VARCHAR(128),
    youtube_video_id VARCHAR(64),
    title VARCHAR(512) NOT NULL,
    description TEXT,
    tags VARCHAR(1024),
    category_id VARCHAR(16),
    privacy_status VARCHAR(32),
    status VARCHAR(32) NOT NULL,
    scheduled_at TIMESTAMP,
    uploaded_at TIMESTAMP,
    error_message TEXT
);

CREATE INDEX IF NOT EXISTS ix_youtube_upload_status ON youtube_upload(status);
CREATE INDEX IF NOT EXISTS ix_youtube_upload_video_job ON youtube_upload(video_job_id);
CREATE INDEX IF NOT EXISTS ix_youtube_upload_scheduled ON youtube_upload(scheduled_at);
