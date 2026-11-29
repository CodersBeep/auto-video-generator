package com.youtube.automation.repository;

import com.youtube.automation.entity.Scene;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

/**
 * Spring Data repository for {@link Scene}.
 */
@Repository
public interface SceneRepository extends JpaRepository<Scene, Long> {

    List<Scene> findByVideoJobIdOrderBySceneNumberAsc(Long videoJobId);

    void deleteByVideoJobId(Long videoJobId);
}
