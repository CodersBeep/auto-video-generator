-- =============================================================================
-- youtube-automation - dedicated MySQL user
--
-- Creates a least-privilege user that owns only the youtube_automation
-- database. Run ONCE as a privileged user (root or another DBA account):
--
--     mysql -u root -p < src/main/resources/db/setup_user.sql
--
-- After running, update .env to use these credentials:
--     DB_USERNAME=yt_auto
--     DB_PASSWORD=ChangeMeNow_LocalDevOnly
-- =============================================================================

-- Change this password before running. Quoted single-string form (no spaces).
SET @app_password := 'ChangeMeNow_LocalDevOnly';

-- mysql_native_password avoids the caching_sha2_password public-key dance
-- that bit us earlier. Fine for local dev; in prod use caching_sha2_password
-- over TLS instead.
SET @create_stmt := CONCAT(
    "CREATE USER IF NOT EXISTS 'yt_auto'@'localhost' ",
    "IDENTIFIED WITH mysql_native_password BY '", @app_password, "'"
);
PREPARE stmt FROM @create_stmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Same user accessible from any host (useful if you later run the app in
-- Docker against a host MySQL). Drop this line if you want localhost-only.
SET @create_stmt := CONCAT(
    "CREATE USER IF NOT EXISTS 'yt_auto'@'%' ",
    "IDENTIFIED WITH mysql_native_password BY '", @app_password, "'"
);
PREPARE stmt FROM @create_stmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Grants scoped to the application database only.
GRANT ALL PRIVILEGES ON youtube_automation.* TO 'yt_auto'@'localhost';
GRANT ALL PRIVILEGES ON youtube_automation.* TO 'yt_auto'@'%';

FLUSH PRIVILEGES;
