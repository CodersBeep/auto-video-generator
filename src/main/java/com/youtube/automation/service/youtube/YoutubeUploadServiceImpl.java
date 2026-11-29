package com.youtube.automation.service.youtube;

import com.youtube.automation.dto.request.ScheduleUploadRequest;
import com.youtube.automation.dto.request.YoutubeUploadRequest;
import com.youtube.automation.entity.YoutubeUpload;
import com.youtube.automation.repository.YoutubeUploadRepository;
import com.youtube.automation.youtube.YoutubeApiClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class YoutubeUploadServiceImpl implements YoutubeUploadService {

    private final YoutubeUploadRepository uploadRepository;
    private final YoutubeApiClient youtubeApiClient;

    @Override
    @Transactional
    public YoutubeUpload upload(YoutubeUploadRequest request) {
        throw new UnsupportedOperationException("upload not implemented");
    }

    @Override
    @Transactional
    public YoutubeUpload scheduleUpload(ScheduleUploadRequest request) {
        throw new UnsupportedOperationException("scheduleUpload not implemented");
    }

    @Override
    @Transactional
    public void cancelUpload(Long uploadId) {
        throw new UnsupportedOperationException("cancelUpload not implemented");
    }

    @Override
    @Transactional(readOnly = true)
    public List<YoutubeUpload> listUploadsForJob(String jobId) {
        throw new UnsupportedOperationException("listUploadsForJob not implemented");
    }
}
