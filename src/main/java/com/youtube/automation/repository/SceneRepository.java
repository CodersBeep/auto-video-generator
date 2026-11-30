package com.youtube.automation.repository;

import com.youtube.automation.entity.Scene;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

/**
 * Spring Data repository for {@link Scene}.
 */
@Repository
public interface SceneRepository extends JpaRepository<Scene, Long> {

    List<Scene> findByVideoJobIdOrderBySceneNumberAsc(Long videoJobId);

    @Modifying
    @Query("DELETE FROM Scene s WHERE s.videoJob.id = :videoJobId")
    void deleteByVideoJobId(@Param("videoJobId") Long videoJobId);
}
