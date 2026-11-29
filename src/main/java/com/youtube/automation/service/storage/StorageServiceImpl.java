package com.youtube.automation.service.storage;

import com.youtube.automation.config.properties.StorageProperties;
import com.youtube.automation.constants.StoragePaths;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.exception.ErrorCode;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

/**
 * Filesystem-backed {@link StorageService}.
 *
 * <p>Local disk is fine for single-node deployments. For multi-node
 * deployments, swap this for an S3/GCS implementation behind the same
 * interface — callers and pipeline steps are unaffected because they only
 * see opaque {@link Path}s.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class StorageServiceImpl implements StorageService {

    private final StorageProperties storageProperties;

    /**
     * Ensures base directories exist (and optionally wipes the temp dir).
     * Done at bean init so a misconfigured storage path fails the app at
     * startup rather than during the first job.
     */
    @PostConstruct
    void initStorage() {
        try {
            Files.createDirectories(Path.of(storageProperties.baseDir()));
            Files.createDirectories(Path.of(storageProperties.jobsDir()));
            Files.createDirectories(Path.of(storageProperties.tempDir()));
            Files.createDirectories(Path.of(storageProperties.logsDir()));

            if (storageProperties.cleanupTempOnStartup()) {
                deleteRecursivelyIfExists(Path.of(storageProperties.tempDir()));
                Files.createDirectories(Path.of(storageProperties.tempDir()));
            }
            log.info("Storage initialised at {}", storageProperties.baseDir());
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.STORAGE_ERROR,
                    "Failed to initialise storage at " + storageProperties.baseDir(), e);
        }
    }

    @Override
    public Path createJobDirectory(String jobId) {
        validateJobId(jobId);
        Path jobPath = getJobPath(jobId);
        try {
            Files.createDirectories(jobPath.resolve(StoragePaths.SCRIPT));
            Files.createDirectories(jobPath.resolve(StoragePaths.SCENES));
            Files.createDirectories(jobPath.resolve(StoragePaths.IMAGES));
            Files.createDirectories(jobPath.resolve(StoragePaths.AUDIO));
            Files.createDirectories(jobPath.resolve(StoragePaths.THUMBNAILS));
            Files.createDirectories(jobPath.resolve(StoragePaths.VIDEOS));
            log.debug("Created storage tree for job {} at {}", jobId, jobPath);
            return jobPath;
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.STORAGE_ERROR,
                    "Failed to create job directory for " + jobId, e);
        }
    }

    @Override
    public Path getJobPath(String jobId) {
        validateJobId(jobId);
        return Path.of(storageProperties.jobsDir(), jobId).toAbsolutePath().normalize();
    }

    @Override
    public Path getScriptPath(String jobId) {
        return getJobPath(jobId).resolve(StoragePaths.SCRIPT);
    }

    @Override
    public Path getScenesPath(String jobId) {
        return getJobPath(jobId).resolve(StoragePaths.SCENES);
    }

    @Override
    public Path getImagesPath(String jobId) {
        return getJobPath(jobId).resolve(StoragePaths.IMAGES);
    }

    @Override
    public Path getAudioPath(String jobId) {
        return getJobPath(jobId).resolve(StoragePaths.AUDIO);
    }

    @Override
    public Path getThumbnailsPath(String jobId) {
        return getJobPath(jobId).resolve(StoragePaths.THUMBNAILS);
    }

    @Override
    public Path getVideosPath(String jobId) {
        return getJobPath(jobId).resolve(StoragePaths.VIDEOS);
    }

    @Override
    public Path saveFile(Path target, byte[] content) {
        try {
            Path parent = target.getParent();
            if (parent != null) {
                Files.createDirectories(parent);
            }
            Path tempFile = Files.createTempFile(
                    parent != null ? parent : Path.of(storageProperties.tempDir()),
                    target.getFileName().toString(),
                    ".tmp");
            Files.write(tempFile, content);
            try {
                Files.move(tempFile, target,
                        StandardCopyOption.ATOMIC_MOVE,
                        StandardCopyOption.REPLACE_EXISTING);
            } catch (IOException atomicFailed) {
                // Some filesystems (e.g. cross-device) don't support ATOMIC_MOVE.
                Files.move(tempFile, target, StandardCopyOption.REPLACE_EXISTING);
            }
            log.debug("Saved {} bytes to {}", content.length, target);
            return target;
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.STORAGE_ERROR,
                    "Failed to save file " + target, e);
        }
    }

    @Override
    public byte[] readFile(Path source) {
        try {
            return Files.readAllBytes(source);
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.STORAGE_ERROR,
                    "Failed to read file " + source, e);
        }
    }

    @Override
    public List<Path> listImages(String jobId) {
        return listMediaFiltered(jobId, StorageServiceImpl::isImage, "images");
    }

    @Override
    public List<Path> listSceneMedia(String jobId) {
        return listMediaFiltered(jobId, p -> isImage(p) || isVideo(p), "media");
    }

    /**
     * Lists regular files in the job's image/media directory ordered by the
     * scene number parsed from the filename ({@code scene_<n>.<ext>}).
     *
     * <p>Ordering by parsed number — not lexicographically — is essential:
     * a string sort places {@code scene_10} before {@code scene_2}, which
     * would pair every scene past 9 with the wrong asset.</p>
     */
    private List<Path> listMediaFiltered(String jobId, java.util.function.Predicate<Path> accept, String what) {
        Path dir = getImagesPath(jobId);
        if (!Files.exists(dir)) {
            return List.of();
        }
        try (Stream<Path> entries = Files.list(dir)) {
            return entries
                    .filter(Files::isRegularFile)
                    .filter(accept)
                    .sorted(Comparator.comparingInt(StorageServiceImpl::sceneNumberOf)
                            .thenComparing(p -> p.getFileName().toString()))
                    .toList();
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.STORAGE_ERROR,
                    "Failed to list " + what + " for job " + jobId, e);
        }
    }

    /** Extracts the scene number from {@code scene_<n>.<ext>}; {@code MAX_VALUE} if absent (sorts last). */
    private static int sceneNumberOf(Path p) {
        String name = p.getFileName().toString();
        java.util.regex.Matcher m = SCENE_NUMBER.matcher(name);
        return m.find() ? Integer.parseInt(m.group(1)) : Integer.MAX_VALUE;
    }

    private static boolean isImage(Path p) {
        return hasExtension(p, ".jpg", ".jpeg", ".png", ".webp");
    }

    private static boolean isVideo(Path p) {
        return hasExtension(p, ".mp4", ".mov", ".webm", ".m4v");
    }

    private static boolean hasExtension(Path p, String... exts) {
        String name = p.getFileName().toString().toLowerCase();
        for (String ext : exts) {
            if (name.endsWith(ext)) {
                return true;
            }
        }
        return false;
    }

    private static final java.util.regex.Pattern SCENE_NUMBER = java.util.regex.Pattern.compile("scene_(\\d+)");

    @Override
    public void clearDirectory(Path directory) {
        if (!Files.exists(directory)) {
            return;
        }
        try (Stream<Path> entries = Files.list(directory)) {
            entries.forEach(p -> {
                try {
                    if (Files.isDirectory(p)) {
                        deleteRecursivelyIfExists(p);
                    } else {
                        Files.delete(p);
                    }
                } catch (IOException e) {
                    throw new BusinessException(ErrorCode.STORAGE_ERROR,
                            "Failed to delete " + p, e);
                }
            });
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.STORAGE_ERROR,
                    "Failed to clear directory " + directory, e);
        }
    }

    @Override
    public void cleanup(String jobId) {
        validateJobId(jobId);
        Path jobPath = getJobPath(jobId);
        try {
            deleteRecursivelyIfExists(jobPath);
            log.info("Deleted storage tree for job {}", jobId);
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.STORAGE_ERROR,
                    "Failed to clean up storage for " + jobId, e);
        }
    }

    private void validateJobId(String jobId) {
        if (!StringUtils.hasText(jobId) || jobId.contains("..") || jobId.contains("/") || jobId.contains("\\")) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "Invalid jobId: " + jobId);
        }
    }

    private void deleteRecursivelyIfExists(Path root) throws IOException {
        if (!Files.exists(root)) {
            return;
        }
        try (Stream<Path> walk = Files.walk(root)) {
            walk.sorted(Comparator.reverseOrder()).forEach(p -> {
                try {
                    Files.delete(p);
                } catch (IOException e) {
                    throw new BusinessException(ErrorCode.STORAGE_ERROR,
                            "Failed to delete " + p, e);
                }
            });
        }
    }
}
