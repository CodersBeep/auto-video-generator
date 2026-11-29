package com.youtube.automation.service.imagesearch;

import com.youtube.automation.config.properties.MediaSearchProperties;
import com.youtube.automation.constants.AppConstants;
import com.youtube.automation.dto.pexels.PexelsPhoto;
import com.youtube.automation.dto.pexels.PexelsSearchResponse;
import com.youtube.automation.dto.pexels.PexelsVideo;
import com.youtube.automation.dto.pexels.PexelsVideoFile;
import com.youtube.automation.dto.pexels.PexelsVideoSearchResponse;
import com.youtube.automation.dto.response.ImageSearchResponse;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.exception.ResourceNotFoundException;
import com.youtube.automation.pexels.PexelsClient;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.storage.StorageService;
import com.youtube.automation.util.ScriptSplitter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Performs per-scene Pexels search and persists the downloaded clip (or
 * fallback image) under the job's {@code images/} directory.
 *
 * <p>Two problems are handled here:</p>
 * <ul>
 *     <li><b>Duplicates</b> — a per-run used-set of Pexels ids ensures no
 *         clip/image is reused across scenes; candidates are pulled deep
 *         ({@code candidates-per-query}) so a scene can skip an already-used hit.</li>
 *     <li><b>Sync</b> — each scene's narration length is estimated from its word
 *         count and the shortest clip that still covers it (with a buffer) is
 *         chosen, so the clip fills the scene without the visible loop a
 *         too-short clip would produce under {@code -stream_loop}.</li>
 * </ul>
 *
 * <p>Query strategy (in order of preference):</p>
 * <ol>
 *     <li>Caller-supplied override (non-blank entry in {@code overrideQueries})</li>
 *     <li>Auto-derived from the scene's script chunk — see {@link #deriveQuery(String, String)}</li>
 * </ol>
 *
 * <p>Idempotent: re-running wipes {@code images/} and replaces everything.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class JobImageSearchService {

    /** Cap on auto-derived keyword count — relevance drops sharply past 5-6 terms. */
    private static final int MAX_KEYWORDS = 5;

    /**
     * High-frequency English function words that add noise to image search.
     * Removing them ~doubles relevance for typical narration scripts.
     */
    private static final Set<String> STOPWORDS = Set.of(
            "a", "an", "and", "are", "as", "at", "be", "been", "but", "by",
            "for", "from", "had", "has", "have", "he", "her", "him", "his",
            "if", "in", "into", "is", "it", "its", "just", "more", "most",
            "no", "not", "of", "on", "one", "only", "or", "our", "out",
            "over", "she", "so", "some", "than", "that", "the", "their",
            "them", "then", "there", "these", "they", "this", "those", "to",
            "too", "up", "very", "was", "way", "we", "were", "what", "when",
            "where", "which", "who", "why", "will", "with", "would", "you",
            "your", "all", "any", "can", "could", "did", "does", "such",
            "also", "being", "while", "after", "before", "during"
    );

    private final VideoJobRepository videoJobRepository;
    private final StorageService storageService;
    private final PexelsClient pexelsClient;
    private final MediaSearchProperties mediaSearchProperties;

    @Transactional(readOnly = true)
    public ImageSearchResponse search(String jobId, int sceneCount, List<String> overrideQueries) {
        VideoJob job = videoJobRepository.findByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));

        Path scriptFile = storageService.getScriptPath(jobId).resolve(AppConstants.SCRIPT_FILE_NAME);
        if (!Files.exists(scriptFile)) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED,
                    "No script uploaded for job " + jobId
                            + " — PUT /api/v1/video-jobs/" + jobId + "/script first");
        }
        String script = new String(storageService.readFile(scriptFile), StandardCharsets.UTF_8);

        boolean hasOverrides = overrideQueries != null && !overrideQueries.isEmpty();
        if (hasOverrides && overrideQueries.size() != sceneCount) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED,
                    "queries length (" + overrideQueries.size() + ") must equal sceneCount (" + sceneCount + ")");
        }

        List<String> chunks;
        try {
            chunks = ScriptSplitter.splitToChunks(script, sceneCount);
        } catch (IllegalArgumentException e) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, e.getMessage());
        }

        Path imagesDir = storageService.getImagesPath(jobId);
        storageService.clearDirectory(imagesDir);

        log.info("Job {}: searching {} scenes via Pexels (prefer video, fallback image; overrides supplied: {})",
                jobId, chunks.size(), hasOverrides);

        // Per-run dedupe: a clip/image is taken by at most one scene.
        Set<Long> usedVideoIds = new HashSet<>();
        Set<Long> usedPhotoIds = new HashSet<>();
        List<ImageSearchResponse.SceneSearchResult> results = new ArrayList<>(chunks.size());
        for (int i = 0; i < chunks.size(); i++) {
            int sceneNumber = i + 1;
            String chunk = chunks.get(i);
            String query = resolveQuery(hasOverrides ? overrideQueries.get(i) : null, chunk, job.getTopic());
            double estSeconds = estimateNarrationSeconds(chunk);

            ImageSearchResponse.SceneSearchResult result =
                    fetchVideoOrNull(imagesDir, sceneNumber, query, estSeconds, usedVideoIds);
            if (result == null) {
                result = fetchImage(imagesDir, sceneNumber, query, usedPhotoIds);
            }
            results.add(result);
        }

        return new ImageSearchResponse(jobId, results.size(), results);
    }

    /**
     * Pulls a pool of video candidates, drops used clips and those without a
     * usable rendition, then picks the shortest clip that still covers the
     * estimated narration (falling back to the longest available so looping is
     * minimised). Returns {@code null} so the caller falls back to an image when
     * no usable clip exists.
     */
    private ImageSearchResponse.SceneSearchResult fetchVideoOrNull(Path imagesDir, int sceneNumber, String query,
                                                                   double estSeconds, Set<Long> usedVideoIds) {
        int perPage = mediaSearchProperties.candidatesPerQuery();
        int minHeight = mediaSearchProperties.minVideoHeight();

        PexelsVideoSearchResponse response = pexelsClient.searchVideos(query, perPage);
        if (response.videos() == null) {
            return null;
        }
        List<PexelsVideo> usable = response.videos().stream()
                .filter(v -> !usedVideoIds.contains(v.id()))
                .filter(v -> pickVideoFile(v, minHeight) != null)
                .toList();
        if (usable.isEmpty()) {
            return null;
        }

        int needSeconds = (int) Math.ceil(estSeconds * Math.max(1.0, mediaSearchProperties.durationBuffer()));
        PexelsVideo chosen = chooseClip(usable, needSeconds);

        PexelsVideoFile file = pickVideoFile(chosen, minHeight);
        byte[] bytes = pexelsClient.download(file.link());
        Path target = imagesDir.resolve("scene_" + sceneNumber + ".mp4");
        storageService.saveFile(target, bytes);
        usedVideoIds.add(chosen.id());

        log.debug("Scene {}: query='{}', VIDEO {}s clip for ~{}s narration ({}x{}, {} bytes) from {}",
                sceneNumber, query, chosen.duration(), needSeconds,
                file.width(), file.height(), bytes.length, chosen.url());
        return new ImageSearchResponse.SceneSearchResult(
                sceneNumber, query, chosen.url(), target.toString(), null);
    }

    /** Downloads the first unused still image for the query into {@code scene_<n>.jpg}. */
    private ImageSearchResponse.SceneSearchResult fetchImage(Path imagesDir, int sceneNumber, String query,
                                                             Set<Long> usedPhotoIds) {
        PexelsSearchResponse response = pexelsClient.search(query, mediaSearchProperties.candidatesPerQuery());
        PexelsPhoto chosen = response.photos() == null ? null : response.photos().stream()
                .filter(p -> !usedPhotoIds.contains(p.id()))
                .filter(p -> StringUtils.hasText(preferredSize(p)))
                .findFirst()
                .orElse(null);
        if (chosen == null) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "No usable media (video or image) found for scene " + sceneNumber + " (query: '" + query + "')");
        }

        String pickedUrl = preferredSize(chosen);
        byte[] bytes = pexelsClient.download(pickedUrl);
        Path target = imagesDir.resolve("scene_" + sceneNumber + ".jpg");
        storageService.saveFile(target, bytes);
        usedPhotoIds.add(chosen.id());

        log.debug("Scene {}: query='{}', IMAGE saved {} bytes from {}", sceneNumber, query, bytes.length, pickedUrl);
        return new ImageSearchResponse.SceneSearchResult(
                sceneNumber, query, chosen.url(), target.toString(), chosen.photographer());
    }

    /**
     * Picks the shortest clip whose length covers {@code needSeconds} (least
     * wasted footage, no visible loop); if none are long enough, the longest
     * available so looping is minimised. {@code usable} must be non-empty.
     */
    static PexelsVideo chooseClip(List<PexelsVideo> usable, int needSeconds) {
        return usable.stream()
                .filter(v -> v.duration() >= needSeconds)
                .min(Comparator.comparingInt(PexelsVideo::duration))
                .orElseGet(() -> usable.stream()
                        .max(Comparator.comparingInt(PexelsVideo::duration))
                        .orElseThrow());
    }

    /**
     * Picks the smallest mp4 rendition at or above {@code minHeight} (bounds
     * download size while still filling the frame); if none reach it, the
     * tallest available. {@code null} when the clip has no usable rendition.
     */
    static PexelsVideoFile pickVideoFile(PexelsVideo video, int minHeight) {
        if (video.videoFiles() == null) {
            return null;
        }
        List<PexelsVideoFile> mp4 = video.videoFiles().stream()
                .filter(f -> f.isMp4() && f.height() != null && StringUtils.hasText(f.link()))
                .toList();
        if (mp4.isEmpty()) {
            return null;
        }
        return mp4.stream()
                .filter(f -> f.height() >= minHeight)
                .min(Comparator.comparingInt(PexelsVideoFile::height))
                .orElseGet(() -> mp4.stream()
                        .max(Comparator.comparingInt(PexelsVideoFile::height))
                        .orElse(null));
    }

    /** Estimates a scene's spoken length from its word count and the configured rate. */
    private double estimateNarrationSeconds(String chunk) {
        if (!StringUtils.hasText(chunk)) {
            return 0;
        }
        int words = chunk.trim().split("\\s+").length;
        double wps = mediaSearchProperties.wordsPerSecond() > 0 ? mediaSearchProperties.wordsPerSecond() : 2.5;
        return words / wps;
    }

    /**
     * Uses {@code override} verbatim when non-blank; otherwise auto-derives from
     * the chunk. Lets callers selectively override only the scenes where auto fails.
     */
    private String resolveQuery(String override, String chunk, String topic) {
        if (StringUtils.hasText(override)) {
            return override.trim();
        }
        return deriveQuery(chunk, topic);
    }

    /**
     * Smarter query derivation:
     * <ol>
     *     <li>Tokenize the chunk on whitespace + punctuation</li>
     *     <li>Drop stopwords and words shorter than 3 chars</li>
     *     <li>Drop words that already appear in the topic (don't repeat)</li>
     *     <li>Capitalised tokens (likely proper nouns) come before lowercase ones</li>
     *     <li>Take the top {@value #MAX_KEYWORDS} unique keywords</li>
     *     <li>Prepend the topic (leading terms are weighted more heavily)</li>
     * </ol>
     */
    private String deriveQuery(String chunk, String topic) {
        Set<String> topicTokens = lowercaseTokens(topic);
        String[] tokens = chunk.split("[\\s\\p{Punct}]+");

        LinkedHashSet<String> capitalised = new LinkedHashSet<>();
        LinkedHashSet<String> lowercase = new LinkedHashSet<>();

        for (String token : tokens) {
            if (token.length() < 3) {
                continue;
            }
            String lower = token.toLowerCase();
            if (STOPWORDS.contains(lower) || topicTokens.contains(lower)) {
                continue;
            }
            if (Character.isUpperCase(token.charAt(0))) {
                capitalised.add(lower);
            } else {
                lowercase.add(lower);
            }
        }

        LinkedHashSet<String> merged = new LinkedHashSet<>();
        merged.addAll(capitalised);
        merged.addAll(lowercase);

        List<String> top = merged.stream().limit(MAX_KEYWORDS).toList();

        StringBuilder out = new StringBuilder();
        if (StringUtils.hasText(topic)) {
            out.append(topic.trim());
        }
        for (String kw : top) {
            if (out.length() > 0) {
                out.append(' ');
            }
            out.append(kw);
        }

        String query = out.toString().trim();
        if (query.isEmpty()) {
            // Last resort: take the first ~50 chars of the chunk so we still produce *something*.
            return chunk.substring(0, Math.min(50, chunk.length())).trim();
        }
        return query;
    }

    private Set<String> lowercaseTokens(String text) {
        if (!StringUtils.hasText(text)) {
            return Set.of();
        }
        Set<String> out = new HashSet<>();
        for (String t : text.toLowerCase().split("[\\s\\p{Punct}]+")) {
            if (!t.isEmpty()) {
                out.add(t);
            }
        }
        return out;
    }

    private String preferredSize(PexelsPhoto photo) {
        PexelsPhoto.PexelsSrc src = photo.src();
        if (src == null) {
            return null;
        }
        if (StringUtils.hasText(src.large2x())) return src.large2x();
        if (StringUtils.hasText(src.large())) return src.large();
        if (StringUtils.hasText(src.original())) return src.original();
        if (StringUtils.hasText(src.medium())) return src.medium();
        return null;
    }
}
