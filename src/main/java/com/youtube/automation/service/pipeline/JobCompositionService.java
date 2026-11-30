package com.youtube.automation.service.pipeline;

import com.youtube.automation.dto.request.ComposeVideoJobRequest;
import com.youtube.automation.dto.request.CreateVideoJobRequest;
import com.youtube.automation.dto.response.GeneratedScriptResponse;
import com.youtube.automation.service.script.ScriptGenerationService;
import com.youtube.automation.dto.response.ComposeVideoJobResponse;
import com.youtube.automation.dto.response.UploadResultResponse;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.mapper.VideoJobMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class JobCompositionService {

    private final PipelineService pipelineService;
    private final JobAssetUploadService uploadService;
    private final VideoJobMapper videoJobMapper;
    private final ScriptGenerationService scriptGenerationService;

    public GeneratedScriptResponse createWithGeneratedScript(CreateVideoJobRequest request) {
        String script = scriptGenerationService.generate(request);
        UploadResultResponse saved = createWithScript(request, script);
        return new GeneratedScriptResponse(
                videoJobMapper.toResponse(pipelineService.getPipelineStatus(saved.jobId())), script);
    }

    private UploadResultResponse createWithScript(CreateVideoJobRequest request, String script) {
        VideoJob job = pipelineService.createJob(request);
        return uploadService.uploadScript(job.getJobId(), script);
    }

    public ComposeVideoJobResponse compose(ComposeVideoJobRequest request) {
        String narration = request.script() == null ? scriptGenerationService.generate(request.job()) : request.script();
        UploadResultResponse script = createWithScript(request.job(), narration);
        String jobId = script.jobId();

        return new ComposeVideoJobResponse(
                videoJobMapper.toResponse(pipelineService.getPipelineStatus(jobId)),
                script);
    }
}
