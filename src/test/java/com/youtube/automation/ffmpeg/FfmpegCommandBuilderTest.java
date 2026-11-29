package com.youtube.automation.ffmpeg;

import com.youtube.automation.config.properties.FfmpegProperties;
import com.youtube.automation.config.properties.HookProperties;
import org.junit.jupiter.api.Test;

import java.nio.file.Path;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Unit tests for the pure helpers on {@link FfmpegCommandBuilder}: RRGGBB→ASS
 * colour conversion and the {@code -bufsize} rate doubling.
 */
class FfmpegCommandBuilderTest {

    @Test
    void assColorReordersToBgrWithOpaqueAlpha() {
        // White and black are palindromic in byte order.
        assertThat(FfmpegCommandBuilder.assColor("FFFFFF")).isEqualTo("&H00FFFFFF");
        assertThat(FfmpegCommandBuilder.assColor("000000")).isEqualTo("&H00000000");
        // Pure red RRGGBB=FF0000 → ASS BGR=0000FF.
        assertThat(FfmpegCommandBuilder.assColor("FF0000")).isEqualTo("&H000000FF");
        // Pure blue RRGGBB=0000FF → ASS BGR=FF0000.
        assertThat(FfmpegCommandBuilder.assColor("0000FF")).isEqualTo("&H00FF0000");
    }

    @Test
    void assColorTolerlatesHashPrefixAndLowercase() {
        assertThat(FfmpegCommandBuilder.assColor("#ff0000")).isEqualTo("&H000000FF");
    }

    @Test
    void assColorFallsBackToWhiteOnBadInput() {
        assertThat(FfmpegCommandBuilder.assColor("xyz")).isEqualTo("&H00FFFFFF");
        assertThat(FfmpegCommandBuilder.assColor(null)).isEqualTo("&H00FFFFFF");
    }

    @Test
    void doubleRateDoublesNumericPartKeepingSuffix() {
        assertThat(FfmpegCommandBuilder.doubleRate("5M")).isEqualTo("10M");
        assertThat(FfmpegCommandBuilder.doubleRate("800k")).isEqualTo("1600k");
        assertThat(FfmpegCommandBuilder.doubleRate("2.5M")).isEqualTo("5M");
    }

    @Test
    void doubleRatePassesThroughUnparseableValues() {
        assertThat(FfmpegCommandBuilder.doubleRate("abc")).isEqualTo("abc");
    }

    @Test
    void escapeDrawTextNeutralisesFiltergraphMetacharacters() {
        // Apostrophe becomes a typographic quote; colon and backslash are escaped; percent dropped.
        assertThat(FfmpegCommandBuilder.escapeDrawText("DON'T")).isEqualTo("DON’T");
        assertThat(FfmpegCommandBuilder.escapeDrawText("50% OFF")).isEqualTo("50 OFF");
        assertThat(FfmpegCommandBuilder.escapeDrawText("A:B")).isEqualTo("A\\:B");
    }

    @Test
    void sanitizeHexAcceptsValidAndFallsBack() {
        assertThat(FfmpegCommandBuilder.sanitizeHex("#ffcc00", "000000")).isEqualTo("FFCC00");
        assertThat(FfmpegCommandBuilder.sanitizeHex("nope", "000000")).isEqualTo("000000");
        assertThat(FfmpegCommandBuilder.sanitizeHex(null, "FFFFFF")).isEqualTo("FFFFFF");
    }

    @Test
    void wrapWordsBreaksAtCharBudget() {
        assertThat(FfmpegCommandBuilder.wrapWords("STILL TIRED EVERY MORNING", 12))
                .containsExactly("STILL TIRED", "EVERY", "MORNING");
        assertThat(FfmpegCommandBuilder.wrapWords("SHORT", 18)).containsExactly("SHORT");
    }

    @Test
    void buildHookClipCommandRendersGeneratedTitleCardOverNarration() {
        FfmpegProperties ffmpeg = new FfmpegProperties(
                "ffmpeg", "ffprobe", "1920x1080", 30, "libx264", "aac",
                "5M", 20, "medium", 0.5, 1.15);
        HookProperties hook = new HookProperties(
                true, 14, "111111", true, "Arial Black", 84, "FFFFFF", 4, "000000", 22, 0.4);
        // Subtitle/Thumbnail/Music props are unused by the hook command.
        FfmpegCommandBuilder builder = new FfmpegCommandBuilder(ffmpeg, null, null, null, hook);

        List<String> cmd = builder.buildHookClipCommand(
                "Still tired every morning?", Path.of("/tmp/hook.mp3"), Path.of("/tmp/scene_1.mp4"), 3.0, true);
        String joined = String.join(" ", cmd);

        // Background is a generated lavfi colour source at the output resolution — no input media file.
        assertThat(cmd).contains("lavfi");
        assertThat(joined).contains("color=c=0x111111:s=1920x1080");
        // The hook line is drawn (uppercased) and centred; audio is the narration track.
        assertThat(joined).contains("drawtext=").contains("STILL TIRED").contains("x=(w-text_w)/2");
        assertThat(joined).contains("/tmp/hook.mp3");
        assertThat(cmd).containsSequence("-map", "[v]").containsSequence("-map", "1:a");
        assertThat(cmd).contains("-shortest");
        assertThat(cmd).endsWith("/tmp/scene_1.mp4");
    }

    private static FfmpegProperties ffmpegProps() {
        return new FfmpegProperties("ffmpeg", "ffprobe", "1920x1080", 30, "libx264", "aac",
                "5M", 20, "medium", 0.5, 1.15);
    }

    @Test
    void buildImageClipVideoOnlyCommandHasNoAudioAndPinsDuration() {
        FfmpegCommandBuilder builder = new FfmpegCommandBuilder(ffmpegProps(), null, null, null, null);

        List<String> cmd = builder.buildImageClipVideoOnlyCommand(
                Path.of("/tmp/img.jpg"), Path.of("/tmp/scene_2.mp4"), 4.0);
        String joined = String.join(" ", cmd);

        // Exactly one input (the image), no audio anywhere, length pinned via -t, video-only map.
        assertThat(cmd.stream().filter("-i"::equals).count()).isEqualTo(1);
        assertThat(joined).contains("zoompan").contains("-an");
        assertThat(cmd).containsSequence("-t", "4.0000").containsSequence("-map", "[v]");
        assertThat(joined).doesNotContain("1:a").doesNotContain("-c:a").doesNotContain("-shortest");
        assertThat(cmd).endsWith("/tmp/scene_2.mp4");
    }

    @Test
    void buildVideoClipVideoOnlyCommandLoopsTrimsAndDropsAudio() {
        FfmpegCommandBuilder builder = new FfmpegCommandBuilder(ffmpegProps(), null, null, null, null);

        List<String> cmd = builder.buildVideoClipVideoOnlyCommand(
                Path.of("/tmp/clip.mp4"), Path.of("/tmp/scene_3.mp4"), 6.5);
        String joined = String.join(" ", cmd);

        assertThat(cmd).containsSequence("-stream_loop", "-1").containsSequence("-t", "6.5000");
        assertThat(joined).contains("-an").doesNotContain("1:a").doesNotContain("-c:a");
    }

    @Test
    void buildVideoXfadeConcatCommandCrossfadesVideoWithNoAudioChain() {
        FfmpegCommandBuilder builder = new FfmpegCommandBuilder(ffmpegProps(), null, null, null, null);

        List<String> cmd = builder.buildVideoXfadeConcatCommand(
                List.of(Path.of("/tmp/a.mp4"), Path.of("/tmp/b.mp4"), Path.of("/tmp/c.mp4")),
                new double[]{3.0, 4.0, 5.0}, Path.of("/tmp/montage.mp4"));
        String joined = String.join(" ", cmd);

        // Video crossfades but NO audio crossfade (that was clipping words at cuts).
        assertThat(joined).contains("xfade=transition=fade").doesNotContain("acrossfade");
        assertThat(cmd).containsSequence("-map", "[v]").contains("-an");
        assertThat(joined).doesNotContain("[a]");
    }

    @Test
    void buildVideoXfadeConcatCommandSingleClipFadesWithoutXfade() {
        FfmpegCommandBuilder builder = new FfmpegCommandBuilder(ffmpegProps(), null, null, null, null);

        List<String> cmd = builder.buildVideoXfadeConcatCommand(
                List.of(Path.of("/tmp/only.mp4")), new double[]{5.0}, Path.of("/tmp/montage.mp4"));
        String joined = String.join(" ", cmd);

        assertThat(joined).contains("fade=t=in").contains("fade=t=out").doesNotContain("xfade");
        assertThat(cmd).contains("-an");
    }

    @Test
    void buildNarrationOverlayCommandPadsVideoAndMapsContinuousNarration() {
        FfmpegCommandBuilder builder = new FfmpegCommandBuilder(ffmpegProps(), null, null, null, null);

        List<String> cmd = builder.buildNarrationOverlayCommand(
                Path.of("/tmp/montage.mp4"), Path.of("/tmp/narration.mp3"), null, Path.of("/tmp/body_final.mp4"));
        String joined = String.join(" ", cmd);

        // Two inputs; video freeze-padded; narration is the master audio; -shortest trims to it.
        assertThat(cmd.stream().filter("-i"::equals).count()).isEqualTo(2);
        assertThat(joined).contains("tpad=stop_mode=clone");
        assertThat(cmd).containsSequence("-map", "[v]").containsSequence("-map", "1:a");
        assertThat(cmd).contains("-shortest");
        assertThat(joined).doesNotContain("subtitles="); // null subtitle → no burn
        assertThat(cmd).endsWith("/tmp/body_final.mp4");
    }

    @Test
    void buildHookClipCommandDegradesToTextlessCardWithoutDrawtext() {
        FfmpegProperties ffmpeg = new FfmpegProperties(
                "ffmpeg", "ffprobe", "1920x1080", 30, "libx264", "aac",
                "5M", 20, "medium", 0.5, 1.15);
        HookProperties hook = new HookProperties(
                true, 14, "111111", true, "Arial Black", 84, "FFFFFF", 4, "000000", 22, 0.4);
        FfmpegCommandBuilder builder = new FfmpegCommandBuilder(ffmpeg, null, null, null, hook);

        List<String> cmd = builder.buildHookClipCommand(
                "Still tired every morning?", Path.of("/tmp/hook.mp3"), Path.of("/tmp/scene_1.mp4"), 3.0, false);
        String joined = String.join(" ", cmd);

        // No drawtext (would crash a libfreetype-less build), but the card and the narration still render.
        assertThat(joined).doesNotContain("drawtext");
        assertThat(joined).contains("color=c=0x111111:s=1920x1080");
        assertThat(cmd).containsSequence("-map", "1:a").contains("-shortest");
    }
}
