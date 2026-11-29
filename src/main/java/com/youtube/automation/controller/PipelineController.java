package com.youtube.automation.controller;

import com.youtube.automation.constants.ApiPaths;
import com.youtube.automation.dto.response.ApiResponse;
import com.youtube.automation.service.pipeline.PipelineService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Pipeline lifecycle endpoints: process (kick off after uploads) and cancel.
 *
 * <p>Job creation and asset uploads live on {@link VideoJobController}.</p>
 */
@Slf4j
@RestController
@RequestMapping(ApiPaths.PIPELINE)
@RequiredArgsConstructor
public class PipelineController {

    private final PipelineService pipelineService;

    /**
     * Kicks off the manual-upload pipeline. Preconditions: the job exists
     * and the user has uploaded a script + at least one image. Returns
     * 202 immediately; the pipeline runs on {@code pipelineTaskExecutor}.
     */
    @PostMapping("/{jobId}/process")
    public ResponseEntity<ApiResponse<Void>> process(@PathVariable String jobId) {
        pipelineService.processUploaded(jobId);
        return ResponseEntity.accepted().body(ApiResponse.ok());
    }

    @PostMapping("/{jobId}/cancel")
    public ResponseEntity<ApiResponse<Void>> cancel(@PathVariable String jobId) {
        pipelineService.cancelPipeline(jobId);
        return ResponseEntity.ok(ApiResponse.ok());
    }
}
