-- =============================================================================
-- youtube-automation - MySQL teardown
--
-- DROPS ALL DATA. Use only for clean reinstalls or local resets.
--
-- Run:    mysql -u root -p < src/main/resources/db/drop.sql
-- =============================================================================

USE youtube_automation;

-- Children first (FK direction).
DROP TABLE IF EXISTS youtube_upload;
DROP TABLE IF EXISTS scene;
DROP TABLE IF EXISTS video_job;
DROP TABLE IF EXISTS generation_settings;
