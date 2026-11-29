package com.youtube.automation.service.scene;

import com.youtube.automation.config.properties.HookProperties;
import com.youtube.automation.entity.Scene;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.exception.PipelineException;
import com.youtube.automation.exception.ResourceNotFoundException;
import com.youtube.automation.model.SceneRole;
import com.youtube.automation.repository.SceneRepository;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.util.ScriptSplitter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.List;

/**
 * Mechanical {@link SceneGenerationService}.
 *
 * <p>Delegates the actual split to {@link ScriptSplitter} (the same
 * algorithm is used by image-search query derivation, so the in-memory
 * chunks at search time match the persisted chunks at process time).</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SceneGenerationServiceImpl implements SceneGenerationService {

    private final VideoJobRepository videoJobRepository;
    private final SceneRepository sceneRepository;
    private final HookProperties hookProperties;

    @Override
    @Transactional
    public List<Scene> generateScenes(String jobId, String script, int sceneCount) {
        VideoJob job = videoJobRepository.findByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));

        List<String> chunks;
        try {
            chunks = ScriptSplitter.splitToChunks(script, sceneCount);
        } catch (IllegalArgumentException e) {
            throw new PipelineException(ErrorCode.SCENE_GENERATION_FAILED, e.getMessage(), e);
        }

        // Re-running replaces prior scenes — idempotency for /process re-invocations.
        sceneRepository.deleteByVideoJobId(job.getId());

        List<Scene> scenes = new ArrayList<>(chunks.size() + 1);

        // Optional hook opener at scene 1 — carries narration but no uploaded
        // media (rendered as a generated title card at assembly time), so the
        // body scenes still pair 1:1 with the uploaded media that follow it.
        String hookLine = hookProperties.enabled() ? deriveHookLine(job, script) : null;
        int offset = 0;
        if (StringUtils.hasText(hookLine)) {
            scenes.add(Scene.builder()
                    .videoJob(job)
                    .sceneNumber(1)
                    .role(SceneRole.HOOK)
                    .scriptText(hookLine)
                    .build());
            offset = 1;
        }

        for (int i = 0; i < chunks.size(); i++) {
            scenes.add(Scene.builder()
                    .videoJob(job)
                    .sceneNumber(offset + i + 1)
                    .role(SceneRole.BODY)
                    .scriptText(chunks.get(i))
                    .build());
        }
        List<Scene> saved = sceneRepository.saveAll(scenes);
        log.info("Job {}: split script into {} body scenes{}", jobId, chunks.size(),
                offset == 1 ? " + 1 hook" : "");
        return saved;
    }

    /**
     * Derives the spoken/on-screen hook line, preferring the most deliberate
     * copy the job already carries — the thumbnail headline — then the title,
     * the topic, and finally the script's opening sentence. Capped to
     * {@link HookProperties#maxWords()} words so the title card stays punchy.
     * Returns {@code null} when nothing usable is available.
     */
    private String deriveHookLine(VideoJob job, String script) {
        String source = firstNonBlank(
                job.getThumbnailHeadline(),
                job.getTitle(),
                job.getTopic(),
                firstSentence(script));
        if (!StringUtils.hasText(source)) {
            return null;
        }
        String[] words = source.trim().split("\\s+");
        int cap = Math.max(1, hookProperties.maxWords());
        if (words.length <= cap) {
            return source.trim();
        }
        return String.join(" ", List.of(words).subList(0, cap));
    }

    private static String firstNonBlank(String... candidates) {
        for (String c : candidates) {
            if (StringUtils.hasText(c)) {
                return c;
            }
        }
        return null;
    }

    private static String firstSentence(String script) {
        if (!StringUtils.hasText(script)) {
            return null;
        }
        List<String> sentences = ScriptSplitter.splitSentences(script);
        return sentences.isEmpty() ? null : sentences.get(0);
    }
}
