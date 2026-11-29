package com.youtube.automation.controller;

import com.youtube.automation.constants.ApiPaths;
import com.youtube.automation.dto.request.GenerationSettingsRequest;
import com.youtube.automation.dto.response.ApiResponse;
import com.youtube.automation.dto.response.GenerationSettingsResponse;
import com.youtube.automation.mapper.GenerationSettingsMapper;
import com.youtube.automation.repository.GenerationSettingsRepository;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * CRUD-ish endpoints for {@code GenerationSettings} profiles.
 *
 * <p>Implementation deferred — wired only for shape so the API surface is
 * visible.</p>
 */
@Slf4j
@RestController
@RequestMapping(ApiPaths.SETTINGS)
@RequiredArgsConstructor
public class GenerationSettingsController {

    private final GenerationSettingsRepository settingsRepository;
    private final GenerationSettingsMapper settingsMapper;

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<GenerationSettingsResponse>> get(@PathVariable Long id) {
        throw new UnsupportedOperationException("get not implemented");
    }

    @PostMapping
    public ResponseEntity<ApiResponse<GenerationSettingsResponse>> create(@Valid @RequestBody GenerationSettingsRequest request) {
        throw new UnsupportedOperationException("create not implemented");
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<GenerationSettingsResponse>> update(@PathVariable Long id,
                                                                         @Valid @RequestBody GenerationSettingsRequest request) {
        throw new UnsupportedOperationException("update not implemented");
    }
}
