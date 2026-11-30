package com.youtube.automation.service.pipeline;

import com.youtube.automation.dto.request.ComposeVideoJobRequest;
import com.youtube.automation.dto.request.CreateVideoJobRequest;
import com.youtube.automation.dto.response.UploadResultResponse;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.mapper.VideoJobMapper;
import com.youtube.automation.service.script.ScriptGenerationService;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class JobCompositionServiceTest {

    private final PipelineService pipeline = mock(PipelineService.class);
    private final JobAssetUploadService assets = mock(JobAssetUploadService.class);
    private final ScriptGenerationService scripts = mock(ScriptGenerationService.class);
    private final JobCompositionService service = new JobCompositionService(
            pipeline, assets, mock(VideoJobMapper.class), scripts);
    private final CreateVideoJobRequest job = new CreateVideoJobRequest(
            "Building consistency", null, null, null, null, null, null);

    @Test
    void generatesBeforeCreatingJobAndSavesScript() {
        when(scripts.generate(job)).thenReturn("Start with one small habit.");
        stubJob("Start with one small habit.");

        service.compose(new ComposeVideoJobRequest(job, null));

        var order = inOrder(scripts, pipeline, assets);
        order.verify(scripts).generate(job);
        order.verify(pipeline).createJob(job);
        order.verify(assets).uploadScript("test-job", "Start with one small habit.");
    }

    @Test
    void preservesSuppliedScriptWithoutCallingProvider() {
        stubJob("My own script.");

        service.compose(new ComposeVideoJobRequest(job, "My own script."));

        verify(assets).uploadScript("test-job", "My own script.");
        verifyNoInteractions(scripts);
    }

    @Test
    void returnsSavedScriptForReview() {
        when(scripts.generate(job)).thenReturn("Start with one small habit.");
        stubJob("Start with one small habit.");

        assertEquals("Start with one small habit.", service.createWithGeneratedScript(job).script());
    }

    @Test
    void providerFailureLeavesNoJobOrAssets() {
        when(scripts.generate(job)).thenThrow(
                new BusinessException(ErrorCode.SCRIPT_GENERATION_FAILED, "Provider unavailable"));

        assertThrows(BusinessException.class, () -> service.createWithGeneratedScript(job));

        verifyNoInteractions(pipeline, assets);
    }

    private void stubJob(String script) {
        when(pipeline.createJob(job)).thenReturn(VideoJob.builder().jobId("test-job").build());
        when(assets.uploadScript("test-job", script))
                .thenReturn(new UploadResultResponse("test-job", 1, script.length(), List.of()));
    }
}
