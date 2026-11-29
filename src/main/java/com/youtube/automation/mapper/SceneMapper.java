package com.youtube.automation.mapper;

import com.youtube.automation.dto.response.SceneResponse;
import com.youtube.automation.entity.Scene;
import org.mapstruct.Mapper;

import java.util.List;

/**
 * MapStruct mapper between {@link Scene} and its DTOs.
 */
@Mapper(componentModel = "spring")
public interface SceneMapper {

    SceneResponse toResponse(Scene scene);

    List<SceneResponse> toResponses(List<Scene> scenes);
}
