package com.youtube.automation.mapper;

import com.youtube.automation.dto.request.GenerationSettingsRequest;
import com.youtube.automation.dto.response.GenerationSettingsResponse;
import com.youtube.automation.entity.GenerationSettings;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.ReportingPolicy;

import java.util.List;

/**
 * MapStruct mapper between {@link GenerationSettings} and its DTOs.
 *
 * <p>See {@link VideoJobMapper} for why {@code unmappedTargetPolicy} is set
 * to {@code IGNORE}.</p>
 */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface GenerationSettingsMapper {

    GenerationSettingsResponse toResponse(GenerationSettings entity);

    List<GenerationSettingsResponse> toResponses(List<GenerationSettings> entities);

    GenerationSettings fromRequest(GenerationSettingsRequest request);

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "version", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    void update(GenerationSettingsRequest request, @MappingTarget GenerationSettings target);
}
