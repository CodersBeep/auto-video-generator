package com.youtube.automation.mapper;

import com.youtube.automation.dto.response.VideoJobResponse;
import com.youtube.automation.entity.VideoJob;
import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;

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
}
