package com.youtube.automation.ffmpeg;

import com.youtube.automation.config.properties.FfmpegProperties;
import com.youtube.automation.config.properties.HookProperties;
import com.youtube.automation.config.properties.MusicProperties;
import com.youtube.automation.config.properties.SubtitleProperties;
import com.youtube.automation.config.properties.ThumbnailProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Builds FFmpeg argv arrays.
 *
 * <p>Pure functions — no I/O, no process spawning. Split from
 * {@link FfmpegCommandExecutor} so command shape can be unit-tested
 * without running FFmpeg.</p>
 *
 * <p>All scene media is rendered <em>crop-to-fill</em> (cover the full
 * 16:9 frame, crop the overflow) so the output never has black bars
 * regardless of the source aspect ratio. Stills get a Ken Burns zoom;
 * video sources are looped/trimmed to the narration length. Pass 2
 * crossfades the clips together and fades the whole video in/out.</p>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class FfmpegCommandBuilder {

    private final FfmpegProperties ffmpegProperties;
    private final SubtitleProperties subtitleProperties;
    private final ThumbnailProperties thumbnailProperties;
    private final MusicProperties musicProperties;
    private final HookProperties hookProperties;

    /**
     * Renders a still image into a scene clip with a centred Ken Burns
     * zoom that spans the whole narration.
     *
     * <p>No {@code -loop}: {@code zoompan} itself emits {@code frames}
     * frames from the single input image, so the zoom advances smoothly
     * across exactly the clip's length (looping would reset the zoom each
     * cycle). The image is pre-upscaled 2x before {@code zoompan} to damp
     * the integer-rounding jitter zoompan is prone to.</p>
     *
     * @param durationSeconds narration length for this scene (drives frame count)
     * @param subtitlePath    burned-in caption file ({@code .srt}); {@code null} for none
     */
    public List<String> buildImageClipCommand(Path imagePath, Path audioPath, Path outputPath,
                                              double durationSeconds, Path subtitlePath) {
        int[] wh = resolveResolution();
        int w = wh[0];
        int h = wh[1];
        int fps = ffmpegProperties.defaultFps();
        double zoom = ffmpegProperties.kenBurnsZoom() > 1.0 ? ffmpegProperties.kenBurnsZoom() : 1.15;
        int frames = Math.max(1, (int) Math.round(durationSeconds * fps));
        String step = fmt((zoom - 1.0) / frames);

        String vf = "[0:v]"
                + cropFill(w, h) + ","
                + "scale=" + (2 * w) + ":" + (2 * h) + ","
                + "zoompan=z='min(1+on*" + step + "," + fmt(zoom) + ")'"
                + ":d=" + frames
                + ":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
                + ":s=" + w + "x" + h + ":fps=" + fps + ","
                + "setsar=1,format=yuv420p" + subtitleFilter(subtitlePath) + "[v]";

        List<String> cmd = new ArrayList<>(List.of(
                ffmpegProperties.binaryPath(), "-y",
                "-i", imagePath.toString(),
                "-i", audioPath.toString(),
                "-filter_complex", vf,
                "-map", "[v]", "-map", "1:a"
        ));
        cmd.addAll(videoEncodeArgs());
        cmd.addAll(List.of(
                "-r", String.valueOf(fps),
                "-pix_fmt", "yuv420p",
                "-c:a", ffmpegProperties.defaultAudioCodec(),
                "-b:a", "192k",
                "-shortest",
                outputPath.toString()
        ));
        log.debug("ffmpeg image clip cmd: {}", String.join(" ", cmd));
        return cmd;
    }

    /**
     * Renders a video source into a scene clip: cropped-to-fill, looped to
     * cover the narration ({@code -stream_loop -1} + {@code -shortest}), with
     * the source's own audio dropped in favour of the narration track.
     *
     * @param subtitlePath burned-in caption file ({@code .srt}); {@code null} for none
     */
    public List<String> buildVideoClipCommand(Path videoPath, Path audioPath, Path outputPath, Path subtitlePath) {
        int[] wh = resolveResolution();
        int w = wh[0];
        int h = wh[1];
        int fps = ffmpegProperties.defaultFps();

        String vf = "[0:v]" + cropFill(w, h) + ",fps=" + fps + ",setsar=1,format=yuv420p"
                + subtitleFilter(subtitlePath) + "[v]";

        List<String> cmd = new ArrayList<>(List.of(
                ffmpegProperties.binaryPath(), "-y",
                "-stream_loop", "-1",
                "-i", videoPath.toString(),
                "-i", audioPath.toString(),
                "-filter_complex", vf,
                "-map", "[v]", "-map", "1:a"
        ));
        cmd.addAll(videoEncodeArgs());
        cmd.addAll(List.of(
                "-r", String.valueOf(fps),
                "-pix_fmt", "yuv420p",
                "-c:a", ffmpegProperties.defaultAudioCodec(),
                "-b:a", "192k",
                "-shortest",
                outputPath.toString()
        ));
        log.debug("ffmpeg video clip cmd: {}", String.join(" ", cmd));
        return cmd;
    }

    /**
     * Video-only variant of {@link #buildImageClipCommand}: same centred Ken
     * Burns zoom, but no audio (the continuous narration is overlaid later onto
     * the assembled montage). The clip length is pinned with {@code -t} +
     * {@code -an} rather than {@code -shortest} (there is no audio to key off).
     *
     * @param durationSeconds exact on-screen length for this scene's visual
     */
    public List<String> buildImageClipVideoOnlyCommand(Path imagePath, Path outputPath, double durationSeconds) {
        int[] wh = resolveResolution();
        int w = wh[0];
        int h = wh[1];
        int fps = ffmpegProperties.defaultFps();
        double zoom = ffmpegProperties.kenBurnsZoom() > 1.0 ? ffmpegProperties.kenBurnsZoom() : 1.15;
        int frames = Math.max(1, (int) Math.round(durationSeconds * fps));
        String step = fmt((zoom - 1.0) / frames);

        String vf = "[0:v]"
                + cropFill(w, h) + ","
                + "scale=" + (2 * w) + ":" + (2 * h) + ","
                + "zoompan=z='min(1+on*" + step + "," + fmt(zoom) + ")'"
                + ":d=" + frames
                + ":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
                + ":s=" + w + "x" + h + ":fps=" + fps + ","
                + "setsar=1,format=yuv420p[v]";

        List<String> cmd = new ArrayList<>(List.of(
                ffmpegProperties.binaryPath(), "-y",
                "-i", imagePath.toString(),
                "-filter_complex", vf,
                "-map", "[v]"
        ));
        cmd.addAll(videoEncodeArgs());
        cmd.addAll(List.of(
                "-r", String.valueOf(fps),
                "-pix_fmt", "yuv420p",
                "-t", fmt(durationSeconds),
                "-an",
                outputPath.toString()
        ));
        log.debug("ffmpeg image clip (video-only) cmd: {}", String.join(" ", cmd));
        return cmd;
    }

    /**
     * Video-only variant of {@link #buildVideoClipCommand}: cropped-to-fill and
     * looped, but trimmed to {@code durationSeconds} with {@code -t} (instead of
     * {@code -shortest} keyed off narration) and emitted with no audio.
     */
    public List<String> buildVideoClipVideoOnlyCommand(Path videoPath, Path outputPath, double durationSeconds) {
        int[] wh = resolveResolution();
        int w = wh[0];
        int h = wh[1];
        int fps = ffmpegProperties.defaultFps();

        String vf = "[0:v]" + cropFill(w, h) + ",fps=" + fps + ",setsar=1,format=yuv420p[v]";

        List<String> cmd = new ArrayList<>(List.of(
                ffmpegProperties.binaryPath(), "-y",
                "-stream_loop", "-1",
                "-i", videoPath.toString(),
                "-filter_complex", vf,
                "-map", "[v]"
        ));
        cmd.addAll(videoEncodeArgs());
        cmd.addAll(List.of(
                "-r", String.valueOf(fps),
                "-pix_fmt", "yuv420p",
                "-t", fmt(durationSeconds),
                "-an",
                outputPath.toString()
        ));
        log.debug("ffmpeg video clip (video-only) cmd: {}", String.join(" ", cmd));
        return cmd;
    }

    /**
     * Renders the hook opener: a full-frame title card over a generated
     * solid-colour background with the hook line drawn large and centred, and
     * the hook narration as the audio track. Uses no source media — the
     * background is an FFmpeg {@code lavfi color} source sized to the output
     * resolution and held for the narration length, so the card needs nothing
     * uploaded. The text is fade-in/out'd; captions are intentionally not
     * burned in (the drawtext is the caption).
     *
     * <p>When {@code withText} is false (the FFmpeg build lacks {@code drawtext}
     * /libfreetype), the card degrades to a plain coloured background with the
     * narration still spoken over it, rather than failing the build.</p>
     *
     * @param durationSeconds hook narration length (drives the card length)
     * @param withText        draw the hook line on the card (needs libfreetype)
     */
    public List<String> buildHookClipCommand(String hookText, Path audioPath, Path outputPath,
                                             double durationSeconds, boolean withText) {
        int[] wh = resolveResolution();
        int w = wh[0];
        int h = wh[1];
        int fps = ffmpegProperties.defaultFps();
        String bg = "0x" + sanitizeHex(hookProperties.backgroundColorHex(), "111111");

        StringBuilder vf = new StringBuilder("[0:v]");
        if (withText) {
            String text = hookProperties.uppercase() ? hookText.toUpperCase(Locale.ROOT) : hookText;
            List<String> lines = wrapWords(text, Math.max(1, hookProperties.maxCharsPerLine()));
            int fontSize = hookProperties.fontSize();
            int lineHeight = (int) Math.round(fontSize * 1.3);
            int totalH = lines.size() * lineHeight;
            int baseY = Math.max(0, (h - totalH) / 2);
            String fontColor = "0x" + sanitizeHex(hookProperties.fontColorHex(), "FFFFFF");
            String borderColor = "0x" + sanitizeHex(hookProperties.borderColorHex(), "000000");
            for (int i = 0; i < lines.size(); i++) {
                int y = baseY + i * lineHeight;
                vf.append("drawtext=")
                        .append("font='").append(escapeDrawText(hookProperties.fontName())).append("'")
                        .append(":text='").append(escapeDrawText(lines.get(i))).append("'")
                        .append(":fontsize=").append(fontSize)
                        .append(":fontcolor=").append(fontColor)
                        .append(":borderw=").append(hookProperties.borderWidth())
                        .append(":bordercolor=").append(borderColor)
                        .append(":x=(w-text_w)/2")
                        .append(":y=").append(y)
                        .append(",");
            }
        }
        double fade = Math.max(0, hookProperties.fadeSeconds());
        if (fade > 0) {
            double fadeOut = Math.max(0, durationSeconds - fade);
            vf.append("fade=t=in:st=0:d=").append(fmt(fade))
                    .append(",fade=t=out:st=").append(fmt(fadeOut)).append(":d=").append(fmt(fade)).append(",");
        }
        vf.append("format=yuv420p[v]");

        List<String> cmd = new ArrayList<>(List.of(
                ffmpegProperties.binaryPath(), "-y",
                "-f", "lavfi",
                "-i", "color=c=" + bg + ":s=" + w + "x" + h + ":d=" + fmt(durationSeconds) + ":r=" + fps,
                "-i", audioPath.toString(),
                "-filter_complex", vf.toString(),
                "-map", "[v]", "-map", "1:a"
        ));
        cmd.addAll(videoEncodeArgs());
        cmd.addAll(List.of(
                "-r", String.valueOf(fps),
                "-pix_fmt", "yuv420p",
                "-c:a", ffmpegProperties.defaultAudioCodec(),
                "-b:a", "192k",
                "-shortest",
                outputPath.toString()
        ));
        log.debug("ffmpeg hook clip cmd: {}", String.join(" ", cmd));
        return cmd;
    }

    /**
     * Concatenates pre-rendered scene clips with a crossfade between each
     * consecutive pair (video {@code xfade} + audio {@code acrossfade}) and a
     * fade-in/out bookending the whole video.
     *
     * <p>Unlike a stream-copy concat this re-encodes, because crossfades blend
     * frames across clip boundaries. {@code durations} are the per-clip lengths
     * (seconds), used to compute each transition's offset; they must align with
     * {@code clips} by index.</p>
     */
    public List<String> buildTransitionConcatCommand(List<Path> clips, double[] durations, Path outputPath) {
        if (clips.isEmpty() || clips.size() != durations.length) {
            throw new IllegalArgumentException(
                    "clips (" + clips.size() + ") and durations (" + durations.length + ") must be non-empty and aligned");
        }
        int fps = ffmpegProperties.defaultFps();
        int n = clips.size();

        // Clamp the transition so it never exceeds half of the shortest clip —
        // xfade's offset must fall inside the first input, and acrossfade can't
        // overlap more than a clip's length.
        double minDur = Double.MAX_VALUE;
        for (double d : durations) {
            minDur = Math.min(minDur, d);
        }
        double t = Math.max(0.1, Math.min(ffmpegProperties.transitionSeconds(), minDur * 0.5));

        List<String> cmd = new ArrayList<>();
        cmd.add(ffmpegProperties.binaryPath());
        cmd.add("-y");
        for (Path clip : clips) {
            cmd.add("-i");
            cmd.add(clip.toString());
        }

        StringBuilder fc = new StringBuilder();

        if (n == 1) {
            double end = Math.max(0, durations[0] - t);
            fc.append("[0:v]fade=t=in:st=0:d=").append(fmt(t))
                    .append(",fade=t=out:st=").append(fmt(end)).append(":d=").append(fmt(t))
                    .append(",format=yuv420p[v];");
            fc.append("[0:a]afade=t=in:st=0:d=").append(fmt(t))
                    .append(",afade=t=out:st=").append(fmt(end)).append(":d=").append(fmt(t)).append("[a]");
        } else {
            // Video xfade chain.
            String prev = "[0:v]";
            double acc = durations[0];
            for (int k = 1; k < n; k++) {
                double offset = acc - t;
                String out = (k == n - 1) ? "[vbase]" : "[vx" + k + "]";
                fc.append(prev).append("[").append(k).append(":v]")
                        .append("xfade=transition=fade:duration=").append(fmt(t))
                        .append(":offset=").append(fmt(offset)).append(out).append(";");
                prev = out;
                acc = acc + durations[k] - t;
            }
            String fadeOutStart = fmt(Math.max(0, acc - t));
            fc.append("[vbase]fade=t=in:st=0:d=").append(fmt(t))
                    .append(",fade=t=out:st=").append(fadeOutStart).append(":d=").append(fmt(t))
                    .append(",format=yuv420p[v];");

            // Audio acrossfade chain (shaves t per join too, so it stays aligned with video).
            String prevA = "[0:a]";
            for (int k = 1; k < n; k++) {
                String out = (k == n - 1) ? "[abase]" : "[ax" + k + "]";
                fc.append(prevA).append("[").append(k).append(":a]")
                        .append("acrossfade=d=").append(fmt(t)).append(out).append(";");
                prevA = out;
            }
            fc.append("[abase]afade=t=in:st=0:d=").append(fmt(t))
                    .append(",afade=t=out:st=").append(fadeOutStart).append(":d=").append(fmt(t)).append("[a]");
        }

        cmd.add("-filter_complex");
        cmd.add(fc.toString());
        cmd.add("-map");
        cmd.add("[v]");
        cmd.add("-map");
        cmd.add("[a]");
        cmd.addAll(videoEncodeArgs());
        cmd.add("-r");
        cmd.add(String.valueOf(fps));
        cmd.add("-pix_fmt");
        cmd.add("yuv420p");
        cmd.add("-c:a");
        cmd.add(ffmpegProperties.defaultAudioCodec());
        cmd.add("-b:a");
        cmd.add("192k");
        cmd.add("-movflags");
        cmd.add("+faststart");
        cmd.add(outputPath.toString());
        log.debug("ffmpeg transition concat cmd: {}", String.join(" ", cmd));
        return cmd;
    }

    /**
     * Video-only montage: crossfades pre-rendered <em>video-only</em> scene clips
     * (video {@code xfade} + whole-video fade in/out) with <strong>no audio
     * chain at all</strong> — the single continuous narration is overlaid onto
     * the result afterwards (see {@link #buildNarrationOverlayCommand}). This is
     * what keeps the voice continuous: scene boundaries no longer cross-fade the
     * audio (which clipped words), only the visuals do.
     *
     * <p>{@code durations} are the per-clip lengths (seconds) and must align with
     * {@code clips} by index. Mirrors the video chain of
     * {@link #buildTransitionConcatCommand}, including the {@code n==1} case.</p>
     */
    public List<String> buildVideoXfadeConcatCommand(List<Path> clips, double[] durations, Path outputPath) {
        if (clips.isEmpty() || clips.size() != durations.length) {
            throw new IllegalArgumentException(
                    "clips (" + clips.size() + ") and durations (" + durations.length + ") must be non-empty and aligned");
        }
        int fps = ffmpegProperties.defaultFps();
        int n = clips.size();

        double minDur = Double.MAX_VALUE;
        for (double d : durations) {
            minDur = Math.min(minDur, d);
        }
        double t = Math.max(0.1, Math.min(ffmpegProperties.transitionSeconds(), minDur * 0.5));

        List<String> cmd = new ArrayList<>();
        cmd.add(ffmpegProperties.binaryPath());
        cmd.add("-y");
        for (Path clip : clips) {
            cmd.add("-i");
            cmd.add(clip.toString());
        }

        StringBuilder fc = new StringBuilder();
        if (n == 1) {
            double end = Math.max(0, durations[0] - t);
            fc.append("[0:v]fade=t=in:st=0:d=").append(fmt(t))
                    .append(",fade=t=out:st=").append(fmt(end)).append(":d=").append(fmt(t))
                    .append(",format=yuv420p[v]");
        } else {
            String prev = "[0:v]";
            double acc = durations[0];
            for (int k = 1; k < n; k++) {
                double offset = acc - t;
                String out = (k == n - 1) ? "[vbase]" : "[vx" + k + "]";
                fc.append(prev).append("[").append(k).append(":v]")
                        .append("xfade=transition=fade:duration=").append(fmt(t))
                        .append(":offset=").append(fmt(offset)).append(out).append(";");
                prev = out;
                acc = acc + durations[k] - t;
            }
            String fadeOutStart = fmt(Math.max(0, acc - t));
            fc.append("[vbase]fade=t=in:st=0:d=").append(fmt(t))
                    .append(",fade=t=out:st=").append(fadeOutStart).append(":d=").append(fmt(t))
                    .append(",format=yuv420p[v]");
        }

        cmd.add("-filter_complex");
        cmd.add(fc.toString());
        cmd.add("-map");
        cmd.add("[v]");
        cmd.addAll(videoEncodeArgs());
        cmd.add("-r");
        cmd.add(String.valueOf(fps));
        cmd.add("-pix_fmt");
        cmd.add("yuv420p");
        cmd.add("-an");
        cmd.add("-movflags");
        cmd.add("+faststart");
        cmd.add(outputPath.toString());
        log.debug("ffmpeg video xfade concat cmd: {}", String.join(" ", cmd));
        return cmd;
    }

    /**
     * Lays the single continuous narration track over a video-only body montage,
     * optionally burning a continuous subtitle file. The narration is the master:
     * {@code tpad} freezes the montage's last frame (the montage is slightly
     * shorter than the narration because the xfades overlap clips), and
     * {@code -shortest} trims the output to the narration length — so the voice
     * is never reset mid-body and never truncated.
     *
     * @param subtitlePath continuous {@code .srt} keyed to narration time, or {@code null}
     */
    public List<String> buildNarrationOverlayCommand(Path bodyVideoNoAudio, Path narrationAudio,
                                                     Path subtitlePath, Path outputPath) {
        int fps = ffmpegProperties.defaultFps();
        String vf = "[0:v]tpad=stop_mode=clone:stop_duration=3600"
                + subtitleFilter(subtitlePath) + ",format=yuv420p[v]";

        List<String> cmd = new ArrayList<>(List.of(
                ffmpegProperties.binaryPath(), "-y",
                "-i", bodyVideoNoAudio.toString(),
                "-i", narrationAudio.toString(),
                "-filter_complex", vf,
                "-map", "[v]", "-map", "1:a"
        ));
        cmd.addAll(videoEncodeArgs());
        cmd.addAll(List.of(
                "-r", String.valueOf(fps),
                "-pix_fmt", "yuv420p",
                "-c:a", ffmpegProperties.defaultAudioCodec(),
                "-b:a", "192k",
                "-shortest",
                "-movflags", "+faststart",
                outputPath.toString()
        ));
        log.debug("ffmpeg narration overlay cmd: {}", String.join(" ", cmd));
        return cmd;
    }

    /**
     * Concatenates per-sentence narration clips into one scene audio track,
     * inserting {@code pauseSeconds} of silence after every sentence except the
     * last so the delivery breathes. Re-encodes to MP3 (the scene audio format).
     */
    public List<String> buildSentenceConcatCommand(List<Path> sentenceAudios, double pauseSeconds, Path outputPath) {
        if (sentenceAudios.isEmpty()) {
            throw new IllegalArgumentException("sentenceAudios must be non-empty");
        }
        int n = sentenceAudios.size();
        List<String> cmd = new ArrayList<>();
        cmd.add(ffmpegProperties.binaryPath());
        cmd.add("-y");
        for (Path audio : sentenceAudios) {
            cmd.add("-i");
            cmd.add(audio.toString());
        }

        StringBuilder fc = new StringBuilder();
        StringBuilder concatInputs = new StringBuilder();
        for (int i = 0; i < n; i++) {
            fc.append("[").append(i).append(":a]");
            // Pad silence after every sentence but the last (no trailing dead air).
            if (i < n - 1 && pauseSeconds > 0) {
                fc.append("apad=pad_dur=").append(fmt(pauseSeconds));
            } else {
                fc.append("anull");
            }
            fc.append("[a").append(i).append("];");
            concatInputs.append("[a").append(i).append("]");
        }
        fc.append(concatInputs).append("concat=n=").append(n).append(":v=0:a=1[out]");

        cmd.add("-filter_complex");
        cmd.add(fc.toString());
        cmd.add("-map");
        cmd.add("[out]");
        cmd.add("-c:a");
        cmd.add("libmp3lame");
        cmd.add("-q:a");
        cmd.add("2");
        cmd.add(outputPath.toString());
        log.debug("ffmpeg sentence concat cmd: {}", String.join(" ", cmd));
        return cmd;
    }

    /**
     * Mixes a background-music bed under the assembled video's narration:
     * loops the music to cover the video, attenuates it to the configured
     * volume, then side-chain-compresses it against the voice so it ducks
     * whenever narration is present. Video is stream-copied (no re-encode);
     * only the audio is rebuilt.
     */
    public List<String> buildMusicMixCommand(Path videoPath, Path musicPath, Path outputPath) {
        String filter =
                "[0:a]asplit=2[voice][key];"
                + "[1:a]volume=" + fmt(musicProperties.volume()) + "[bg];"
                + "[bg][key]sidechaincompress="
                + "threshold=" + fmt(musicProperties.duckThreshold())
                + ":ratio=" + fmt(musicProperties.duckRatio())
                + ":attack=" + fmt(musicProperties.duckAttack())
                + ":release=" + fmt(musicProperties.duckRelease()) + "[duck];"
                + "[voice][duck]amix=inputs=2:duration=first:normalize=0[aout]";

        List<String> cmd = List.of(
                ffmpegProperties.binaryPath(), "-y",
                "-i", videoPath.toString(),
                "-stream_loop", "-1", "-i", musicPath.toString(),
                "-filter_complex", filter,
                "-map", "0:v", "-map", "[aout]",
                "-c:v", "copy",
                "-c:a", ffmpegProperties.defaultAudioCodec(),
                "-b:a", "192k",
                "-shortest",
                "-movflags", "+faststart",
                outputPath.toString()
        );
        log.debug("ffmpeg music mix cmd: {}", String.join(" ", cmd));
        return cmd;
    }

    /**
     * Builds a 1280x720 thumbnail (YouTube standard), cropped-to-fill so it
     * matches the bar-free look of the video frames, with an optional bold
     * {@code headline} burned on via {@code drawtext} for click-through.
     */
    public List<String> buildThumbnailCommand(Path sourceImage, Path outputPath, String headline) {
        String vf = cropFill(1280, 720) + thumbnailTextFilter(headline);
        List<String> cmd = List.of(
                ffmpegProperties.binaryPath(),
                "-y",
                "-i", sourceImage.toString(),
                "-vf", vf,
                "-frames:v", "1",   // single frame — works whether the source is an image or a video
                "-update", "1",
                outputPath.toString()
        );
        log.debug("ffmpeg thumbnail cmd: {}", String.join(" ", cmd));
        return cmd;
    }

    /**
     * Builds the {@code drawtext} chain (one filter per wrapped line) for the
     * thumbnail headline, centred horizontally and stacked at the configured
     * vertical position. Empty string when text is disabled or no headline.
     */
    private String thumbnailTextFilter(String headline) {
        if (!thumbnailProperties.textEnabled() || !StringUtils.hasText(headline)) {
            return "";
        }
        String text = thumbnailProperties.uppercase() ? headline.toUpperCase(Locale.ROOT) : headline;
        List<String> lines = wrapWords(text, Math.max(1, thumbnailProperties.maxCharsPerLine()));

        int canvasH = 720;
        int fontSize = thumbnailProperties.fontSize();
        int lineHeight = (int) Math.round(fontSize * 1.3);
        int totalH = lines.size() * lineHeight;
        int margin = 50;
        int baseY = switch (thumbnailProperties.position() == null ? "bottom" : thumbnailProperties.position().toLowerCase(Locale.ROOT)) {
            case "top" -> margin;
            case "center" -> Math.max(margin, (canvasH - totalH) / 2);
            default -> Math.max(margin, canvasH - totalH - margin);
        };

        String fontColor = "0x" + sanitizeHex(thumbnailProperties.fontColorHex(), "FFFFFF");
        String boxColor = "0x" + sanitizeHex(thumbnailProperties.boxColorHex(), "000000");
        double boxOpacity = Math.max(0.0, Math.min(1.0, thumbnailProperties.boxOpacity()));

        StringBuilder out = new StringBuilder();
        for (int i = 0; i < lines.size(); i++) {
            int y = baseY + i * lineHeight;
            out.append(",drawtext=")
                    .append("font='").append(escapeDrawText(thumbnailProperties.fontName())).append("'")
                    .append(":text='").append(escapeDrawText(lines.get(i))).append("'")
                    .append(":fontsize=").append(fontSize)
                    .append(":fontcolor=").append(fontColor)
                    .append(":borderw=").append(thumbnailProperties.borderWidth())
                    .append(":bordercolor=").append(boxColor)
                    .append(":x=(w-text_w)/2")
                    .append(":y=").append(y);
            if (boxOpacity > 0) {
                out.append(":box=1")
                        .append(":boxcolor=").append(boxColor).append("@").append(fmt(boxOpacity))
                        .append(":boxborderw=").append(thumbnailProperties.boxPadding());
            }
        }
        return out.toString();
    }

    /** Greedy word-wrap into lines of at most {@code maxChars} characters. */
    static List<String> wrapWords(String text, int maxChars) {
        List<String> lines = new ArrayList<>();
        StringBuilder line = new StringBuilder();
        for (String word : text.trim().split("\\s+")) {
            if (line.length() == 0) {
                line.append(word);
            } else if (line.length() + 1 + word.length() <= maxChars) {
                line.append(' ').append(word);
            } else {
                lines.add(line.toString());
                line = new StringBuilder(word);
            }
        }
        if (line.length() > 0) {
            lines.add(line.toString());
        }
        return lines;
    }

    /**
     * Escapes a value for inside a single-quoted {@code drawtext} field. The
     * apostrophe is swapped for a typographic one (’) to dodge filtergraph
     * single-quote nesting; backslash, colon, and percent are escaped.
     */
    static String escapeDrawText(String s) {
        return s.replace("\\", "\\\\")
                .replace("%", "")
                .replace(":", "\\:")
                .replace("'", "’");
    }

    /** Returns a clean 6-hex string, or {@code fallback} when input is unusable. */
    static String sanitizeHex(String hex, String fallback) {
        String h = hex == null ? "" : hex.replace("#", "").trim();
        return h.matches("(?i)[0-9a-f]{6}") ? h.toUpperCase(Locale.US) : fallback;
    }

    /**
     * H.264 encode args shared by every pass: capped CRF rate control — the
     * encoder targets a constant quality ({@code -crf}) but is held under
     * {@code defaultBitrate} via {@code -maxrate} with a 2x {@code -bufsize}.
     */
    private List<String> videoEncodeArgs() {
        String maxrate = ffmpegProperties.defaultBitrate();
        int crf = ffmpegProperties.crf() > 0 ? ffmpegProperties.crf() : 20;
        String preset = StringUtils.hasText(ffmpegProperties.preset()) ? ffmpegProperties.preset() : "medium";
        List<String> args = new ArrayList<>(List.of(
                "-c:v", ffmpegProperties.defaultVideoCodec(),
                "-preset", preset,
                "-crf", String.valueOf(crf)
        ));
        if (StringUtils.hasText(maxrate)) {
            args.addAll(List.of(
                    "-maxrate", maxrate,
                    "-bufsize", doubleRate(maxrate)
            ));
        }
        return args;
    }

    /** Doubles an FFmpeg rate string ({@code 5M} → {@code 10M}); passes through unparseable values. */
    static String doubleRate(String rate) {
        int i = 0;
        while (i < rate.length() && (Character.isDigit(rate.charAt(i)) || rate.charAt(i) == '.')) {
            i++;
        }
        try {
            double value = Double.parseDouble(rate.substring(0, i)) * 2;
            String suffix = rate.substring(i);
            return value == Math.rint(value)
                    ? (long) value + suffix
                    : fmt(value) + suffix;
        } catch (NumberFormatException | StringIndexOutOfBoundsException e) {
            return rate;
        }
    }

    /**
     * Builds the {@code subtitles} filter segment that burns {@code srt} into
     * the frame, styled from {@link SubtitleProperties}. Returns an empty
     * string (no filter) when captions are disabled or no file is supplied.
     */
    private String subtitleFilter(Path srt) {
        if (srt == null || !subtitleProperties.enabled()) {
            return "";
        }
        String style = "FontName=" + subtitleProperties.fontName()
                + ",FontSize=" + subtitleProperties.fontSize()
                + ",Bold=0"
                + ",PrimaryColour=" + assColor(subtitleProperties.fontColorHex())
                + ",OutlineColour=" + assColor(subtitleProperties.outlineColorHex())
                + ",BorderStyle=1"
                + ",Outline=" + subtitleProperties.outline()
                + ",Shadow=" + subtitleProperties.shadow()
                + ",Alignment=2"
                + ",MarginV=" + subtitleProperties.marginVertical();
        return ",subtitles=filename=" + escapeFilterPath(srt) + ":force_style='" + style + "'";
    }

    /**
     * Escapes a path for use as an unquoted {@code subtitles=filename=} value.
     * The path travels as one {@code -filter_complex} argv element (no shell),
     * so only filtergraph metacharacters are escaped. Note: wrapping the path in
     * single quotes here actually breaks ffmpeg's option parser, so we escape
     * the characters individually instead.
     */
    private static String escapeFilterPath(Path path) {
        return path.toString()
                .replace("\\", "\\\\")
                .replace(":", "\\:")
                .replace("'", "\\'")
                .replace(",", "\\,")
                .replace("[", "\\[")
                .replace("]", "\\]");
    }

    /** Converts {@code RRGGBB} hex to an ASS {@code &HAABBGGRR} colour (opaque). */
    static String assColor(String rrggbb) {
        String hex = rrggbb == null ? "" : rrggbb.replace("#", "").trim();
        if (hex.length() != 6) {
            hex = "FFFFFF";
        }
        String rr = hex.substring(0, 2);
        String gg = hex.substring(2, 4);
        String bb = hex.substring(4, 6);
        return ("&H00" + bb + gg + rr).toUpperCase(Locale.US);
    }

    /** Scale to cover {@code w}x{@code h} then centre-crop the overflow — no black bars. */
    private String cropFill(int w, int h) {
        return "scale=" + w + ":" + h + ":force_original_aspect_ratio=increase,crop=" + w + ":" + h;
    }

    private int[] resolveResolution() {
        String r = ffmpegProperties.defaultResolution();
        String res = StringUtils.hasText(r) && r.contains("x") ? r : "1920x1080";
        String[] wh = res.split("x");
        return new int[]{Integer.parseInt(wh[0].trim()), Integer.parseInt(wh[1].trim())};
    }

    private static String fmt(double d) {
        return String.format(Locale.US, "%.4f", d);
    }
}