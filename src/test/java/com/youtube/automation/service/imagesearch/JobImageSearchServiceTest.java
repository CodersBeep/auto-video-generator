package com.youtube.automation.service.imagesearch;

import com.youtube.automation.dto.pexels.PexelsVideo;
import com.youtube.automation.dto.pexels.PexelsVideoFile;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Unit tests for the pure clip-selection helpers: duration matching (the sync
 * fix) and rendition height picking. Dedup itself is a caller-side set filter,
 * so these verify the choice made over an already-filtered candidate pool.
 */
class JobImageSearchServiceTest {

    private static PexelsVideo video(long id, int durationSeconds, int... heights) {
        List<PexelsVideoFile> files = new ArrayList<>();
        for (int h : heights) {
            files.add(new PexelsVideoFile(h, "hd", "video/mp4", h * 16 / 9, h, "http://cdn/" + id + "/" + h + ".mp4"));
        }
        return new PexelsVideo(id, 1920, 1080, durationSeconds, "http://page/" + id, files);
    }

    @Test
    void chooseClipPrefersShortestThatCoversNarration() {
        List<PexelsVideo> pool = List.of(
                video(1, 4, 1080),
                video(2, 9, 1080),   // shortest that still covers 8s
                video(3, 20, 1080)
        );

        assertThat(JobImageSearchService.chooseClip(pool, 8).id()).isEqualTo(2);
    }

    @Test
    void chooseClipFallsBackToLongestWhenNoneCover() {
        List<PexelsVideo> pool = List.of(
                video(1, 4, 1080),
                video(2, 6, 1080)   // longest available, still < need
        );

        assertThat(JobImageSearchService.chooseClip(pool, 15).id()).isEqualTo(2);
    }

    @Test
    void chooseClipExactCoverageCounts() {
        List<PexelsVideo> pool = List.of(
                video(1, 7, 1080),
                video(2, 10, 1080)
        );

        // need == 10 is satisfied by the 10s clip, not only longer ones.
        assertThat(JobImageSearchService.chooseClip(pool, 10).id()).isEqualTo(2);
    }

    @Test
    void pickVideoFileChoosesSmallestAtOrAboveMinHeight() {
        PexelsVideo v = video(1, 10, 540, 720, 1080, 2160);

        assertThat(JobImageSearchService.pickVideoFile(v, 1080).height()).isEqualTo(1080);
    }

    @Test
    void pickVideoFileFallsBackToTallestWhenNoneMeetMin() {
        PexelsVideo v = video(1, 10, 360, 540, 720);

        assertThat(JobImageSearchService.pickVideoFile(v, 1080).height()).isEqualTo(720);
    }

    @Test
    void pickVideoFileReturnsNullWhenNoUsableRendition() {
        PexelsVideo v = new PexelsVideo(1, 1920, 1080, 10, "http://page/1", List.of());

        assertThat(JobImageSearchService.pickVideoFile(v, 1080)).isNull();
    }
}
