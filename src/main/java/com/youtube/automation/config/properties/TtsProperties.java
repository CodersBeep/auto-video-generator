package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Text-to-speech configuration.
 *
 * <p>Currently targets {@code edge-tts} (Microsoft Edge's read-aloud
 * voices, exposed by the open-source Python CLI of the same name). The
 * {@code binaryPath} can point at any TTS CLI that accepts
 * {@code --voice}, {@code --file}, {@code --write-media} flags — swap by
 * changing this one config value.</p>
 *
 * @param binaryPath     name of the TTS CLI on PATH (or absolute path)
 * @param defaultVoice   voice id used when GenerationSettings.voiceId is blank
 * @param timeoutSeconds per-scene generation timeout
 * @param rate           edge-tts speaking-rate adjustment as a signed percentage
 *                       ({@code -10%} = 10% slower, {@code +0%} = neural default).
 *                       Slowing slightly makes narration sound more natural.
 * @param pitch          edge-tts pitch adjustment as a signed Hz offset
 *                       ({@code +2Hz} lifts the tone slightly, {@code +0Hz} =
 *                       neural default). A small lift reads warmer/less monotone.
 *                       Blank/empty disables the flag.
 * @param sentencePauseSeconds silence inserted between sentences within a scene
 *                       so narration breathes (~0.4s sounds natural). {@code 0}
 *                       disables it and narrates each scene in one TTS call.
 */
@ConfigurationProperties(prefix = "app.tts")
public record TtsProperties(
        String binaryPath,
        String defaultVoice,
        int timeoutSeconds,
        String rate,
        String pitch,
        double sentencePauseSeconds
) {
}
