package com.youtube.automation.service.music;

import com.youtube.automation.config.properties.JamendoProperties;
import com.youtube.automation.config.properties.MusicProperties;
import com.youtube.automation.dto.jamendo.JamendoTracksResponse.JamendoTrack;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.jamendo.JamendoClient;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.storage.StorageService;
import com.youtube.automation.util.MusicMoodMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * {@link MusicService} backed by Jamendo. Picks a track at random from the
 * popularity-ranked results (so different videos get different beds), stores it
 * next to the job's audio, and writes a {@code music-credits.txt} with the
 * Creative Commons attribution the track requires.
 *
 * <p>Jamendo's storage CDN intermittently 500s (or a given track's file is
 * missing), so rather than betting on a single pick we shuffle the usable
 * candidates and try each download until one succeeds.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MusicServiceImpl implements MusicService {

    private static final String MUSIC_FILE = "music.mp3";
    private static final String CREDITS_FILE = "music-credits.txt";

    /** Cap on download attempts per job so a bad CDN run doesn't stall the build. */
    private static final int MAX_DOWNLOAD_ATTEMPTS = 5;

    private final MusicProperties musicProperties;
    private final JamendoProperties jamendoProperties;
    private final JamendoClient jamendoClient;
    private final StorageService storageService;
    private final VideoJobRepository videoJobRepository;

    @Override
    public Path fetchMusicTrack(String jobId) {
        if (!musicProperties.enabled()) {
            log.info("Background music disabled (MUSIC_ENABLED=false) — building job {} without music", jobId);
            return null;
        }
        if (!StringUtils.hasText(jamendoProperties.clientId())) {
            log.warn("MUSIC_ENABLED=true but JAMENDO_CLIENT_ID is unset — building job {} WITHOUT background music. "
                    + "Get a free client id at https://devportal.jamendo.com/ and set JAMENDO_CLIENT_ID to enable it.", jobId);
            return null;
        }
        // Pick the search mood: derived from the job topic when enabled, else the
        // configured default. If the topic-matched search comes up empty we retry
        // with the default mood so music isn't lost to a narrow topic.
        String baseTags = musicProperties.tags();
        String tags = baseTags;
        if (musicProperties.matchTopic()) {
            String topic = videoJobRepository.findByJobId(jobId).map(VideoJob::getTopic).orElse(null);
            tags = MusicMoodMapper.resolveTags(topic, baseTags);
            log.info("Job {}: matching music to topic '{}' → mood tags '{}'", jobId, topic, tags);
        }

        List<JamendoTrack> usable = searchUsable(tags, jobId);
        if (usable.isEmpty() && !tags.equals(baseTags)) {
            log.info("No tracks for mood '{}' — retrying job {} with default mood '{}'", tags, jobId, baseTags);
            usable = searchUsable(baseTags, jobId);
        }
        if (usable.isEmpty()) {
            log.warn("Jamendo returned no usable tracks for tags '{}' — job {} will have no music", tags, jobId);
            return null;
        }

        // Try candidates in random order until one downloads — Jamendo's CDN
        // 500s often enough that a single attempt frequently leaves videos silent.
        Collections.shuffle(usable);
        int attempts = Math.min(MAX_DOWNLOAD_ATTEMPTS, usable.size());
        for (int i = 0; i < attempts; i++) {
            JamendoTrack track = usable.get(i);
            try {
                byte[] bytes = downloadTrack(track);
                Path target = storageService.getAudioPath(jobId).resolve(MUSIC_FILE);
                storageService.saveFile(target, bytes);
                writeCredits(jobId, track);

                log.info("Job {}: background music '{}' by {} ({}s, {} bytes){}",
                        jobId, track.name(), track.artistName(), track.duration(), bytes.length,
                        i > 0 ? " (after " + i + " failed download(s))" : "");
                return target;
            } catch (RuntimeException e) {
                log.warn("Jamendo download failed for track '{}' (id {}) on job {} [attempt {}/{}]: {}",
                        track.name(), track.id(), jobId, i + 1, attempts, e.getMessage());
            }
        }

        log.warn("All {} Jamendo download attempt(s) failed for job {} — building without music", attempts, jobId);
        return null;
    }

    /**
     * Searches Jamendo for the given mood tags and returns the downloadable
     * candidates. Never throws — a search failure yields an empty list so the
     * caller can fall back or build without music rather than failing.
     */
    private List<JamendoTrack> searchUsable(String tags, String jobId) {
        try {
            List<JamendoTrack> tracks = jamendoClient.searchTracks(tags, musicProperties.fetchLimit()).results();
            return tracks == null ? new ArrayList<>() : new ArrayList<>(tracks.stream()
                    .filter(t -> StringUtils.hasText(t.downloadUrl()))
                    .toList());
        } catch (RuntimeException e) {
            log.warn("Jamendo track search failed for tags '{}' on job {}: {}", tags, jobId, e.getMessage());
            return new ArrayList<>();
        }
    }

    /**
     * Downloads a track, preferring its explicit {@code audiodownload} link but
     * falling back to the {@code audio} stream URL when that 500s — the two are
     * served by different Jamendo endpoints, so one often works when the other
     * doesn't. Throws if neither yields bytes.
     */
    private byte[] downloadTrack(JamendoTrack track) {
        List<String> urls = new ArrayList<>(2);
        if (StringUtils.hasText(track.audioDownload())) {
            urls.add(track.audioDownload());
        }
        if (StringUtils.hasText(track.audio()) && !track.audio().equals(track.audioDownload())) {
            urls.add(track.audio());
        }
        RuntimeException last = null;
        for (String url : urls) {
            try {
                return jamendoClient.download(url);
            } catch (RuntimeException e) {
                last = e;
            }
        }
        throw last != null ? last : new IllegalStateException("Track " + track.id() + " has no download URL");
    }

    private void writeCredits(String jobId, JamendoTrack track) {
        String credits = "Background music: \"" + track.name() + "\" by " + track.artistName()
                + "\nLicense: " + (StringUtils.hasText(track.licenseCcurl()) ? track.licenseCcurl() : "see Jamendo")
                + "\nSource: Jamendo (https://www.jamendo.com), track id " + track.id()
                + "\n\nAdd this attribution to the video description.\n";
        storageService.saveFile(
                storageService.getVideosPath(jobId).resolve(CREDITS_FILE),
                credits.getBytes(StandardCharsets.UTF_8));
    }
}
