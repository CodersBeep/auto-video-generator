package com.youtube.automation.mapper;

import com.youtube.automation.dto.response.YoutubeUploadResponse;
import com.youtube.automation.entity.YoutubeUpload;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import java.util.List;

/**
 * MapStruct mapper between {@link YoutubeUpload} and its DTOs.
 */
@Mapper(componentModel = "spring")
public interface YoutubeUploadMapper {

    @Mapping(target = "jobId", source = "videoJob.jobId")
    YoutubeUploadResponse toResponse(YoutubeUpload entity);

    List<YoutubeUploadResponse> toResponses(List<YoutubeUpload> entities);
}
