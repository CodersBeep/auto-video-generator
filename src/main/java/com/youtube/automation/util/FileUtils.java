package com.youtube.automation.util;

/**
 * Filesystem helpers used by the storage layer.
 *
 * <p>Intentionally empty for now — concrete helpers (createDirs, safeWrite,
 * checksum) will be added when the storage service is implemented. Lives in
 * {@code util} so the storage service implementation can stay focused on
 * orchestration.</p>
 */
public final class FileUtils {

    private FileUtils() { }
}
