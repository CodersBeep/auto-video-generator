package com.youtube.automation.repository;

import com.youtube.automation.entity.GenerationSettings;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

/**
 * Spring Data repository for {@link GenerationSettings}.
 */
@Repository
public interface GenerationSettingsRepository extends JpaRepository<GenerationSettings, Long> {

    Optional<GenerationSettings> findByName(String name);

    List<GenerationSettings> findByActiveTrue();
}
