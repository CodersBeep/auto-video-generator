package com.youtube.automation;

import com.youtube.automation.config.properties.FfmpegProperties;
import com.youtube.automation.config.properties.HookProperties;
import com.youtube.automation.config.properties.JamendoProperties;
import com.youtube.automation.config.properties.MediaSearchProperties;
import com.youtube.automation.config.properties.MusicProperties;
import com.youtube.automation.config.properties.PexelsProperties;
import com.youtube.automation.config.properties.PipelineProperties;
import com.youtube.automation.config.properties.SchedulerProperties;
import com.youtube.automation.config.properties.StorageProperties;
import com.youtube.automation.config.properties.SubtitleProperties;
import com.youtube.automation.config.properties.ThumbnailProperties;
import com.youtube.automation.config.properties.TtsProperties;
import com.youtube.automation.config.properties.YoutubeProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Application entry point for the YouTube Automation service.
 *
 * <p>Wires up Spring Boot, enables scheduling and async execution, and registers
 * the typed configuration property beans that drive the pipeline.</p>
 *
 * <p>Modularity note: this is currently deployed as a single Spring Boot
 * application, but every external integration (TTS, FFmpeg, YouTube,
 * storage) is isolated behind a service interface so each can be extracted
 * into its own microservice in the future without a rewrite.</p>
 */
@SpringBootApplication
@EnableScheduling
@EnableAsync
@EnableConfigurationProperties({
        StorageProperties.class,
        PipelineProperties.class,
        FfmpegProperties.class,
        SubtitleProperties.class,
        ThumbnailProperties.class,
        HookProperties.class,
        TtsProperties.class,
        PexelsProperties.class,
        MediaSearchProperties.class,
        JamendoProperties.class,
        MusicProperties.class,
        YoutubeProperties.class,
        SchedulerProperties.class
})
public class YoutubeAutomationApplication {

    public static void main(String[] args) {
        SpringApplication.run(YoutubeAutomationApplication.class, args);
    }
}
