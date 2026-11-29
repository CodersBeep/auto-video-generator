package com.youtube.automation.mapper;

import com.youtube.automation.dto.request.CreateVideoJobRequest;
import com.youtube.automation.dto.response.VideoJobResponse;
import com.youtube.automation.entity.VideoJob;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;

import java.util.List;

/**
 * MapStruct mapper between {@link VideoJob} and its DTOs.
 *
 * <p>Implementations are generated at build time by the
 * {@code mapstruct-processor} annotation processor.</p>
 *
 * <p>{@code unmappedTargetPolicy = IGNORE} is set because Lombok's
 * {@code @Builder} doesn't expose inherited {@link com.youtube.automation.entity.BaseEntity}
 * fields ({@code id}, {@code version}, {@code createdAt}, {@code updatedAt})
 * — those are populated by JPA, not by mapping.</p>
 */
@Mapper(componentModel = "spring",
        uses = {SceneMapper.class},
        unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface VideoJobMapper {

    VideoJobResponse toResponse(VideoJob entity);

    List<VideoJobResponse> toResponses(List<VideoJob> entities);

    @Mapping(target = "jobId", ignore = true)
    @Mapping(target = "status", ignore = true)
    @Mapping(target = "storagePath", ignore = true)
    @Mapping(target = "errorMessage", ignore = true)
    @Mapping(target = "startedAt", ignore = true)
    @Mapping(target = "completedAt", ignore = true)
    @Mapping(target = "scenes", ignore = true)
    @Mapping(target = "uploads", ignore = true)
    @Mapping(target = "settings", ignore = true)
    VideoJob fromCreateRequest(CreateVideoJobRequest request);
}
