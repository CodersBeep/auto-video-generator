package com.youtube.automation.service.scene;

import com.youtube.automation.config.properties.HookProperties;
import com.youtube.automation.entity.Scene;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.model.SceneRole;
import com.youtube.automation.repository.SceneRepository;
import com.youtube.automation.repository.VideoJobRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/**
 * Behavioural tests for the hook prepend / renumbering logic in
 * {@link SceneGenerationServiceImpl}. The split itself is covered by the
 * {@code ScriptSplitter} tests; here we only assert how the optional HOOK
 * scene is woven in.
 */
@ExtendWith(MockitoExtension.class)
class SceneGenerationServiceImplTest {

    private static final String SCRIPT = "First fact. Second fact. Third fact.";

    @Mock
    private VideoJobRepository videoJobRepository;
    @Mock
    private SceneRepository sceneRepository;

    private HookProperties hookProps(boolean enabled, int maxWords) {
        return new HookProperties(enabled, maxWords, "111111", true,
                "Arial Black", 84, "FFFFFF", 4, "000000", 22, 0.4);
    }

    private SceneGenerationServiceImpl service(HookProperties hook) {
        VideoJob job = VideoJob.builder()
                .topic("Sleep science")
                .title("Why you wake up tired")
                .thumbnailHeadline("Still tired every single morning")
                .build();
        when(videoJobRepository.findByJobId("job1")).thenReturn(Optional.of(job));
        when(sceneRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        return new SceneGenerationServiceImpl(videoJobRepository, sceneRepository, hook);
    }

    @SuppressWarnings("unchecked")
    private List<Scene> captureSaved() {
        ArgumentCaptor<List<Scene>> captor = ArgumentCaptor.forClass(List.class);
        org.mockito.Mockito.verify(sceneRepository).saveAll(captor.capture());
        return captor.getValue();
    }

    @Test
    void prependsHookSceneAndRenumbersBodyScenesWhenEnabled() {
        SceneGenerationServiceImpl service = service(hookProps(true, 14));

        service.generateScenes("job1", SCRIPT, 3);

        List<Scene> saved = captureSaved();
        assertThat(saved).hasSize(4);

        Scene hook = saved.get(0);
        assertThat(hook.getRole()).isEqualTo(SceneRole.HOOK);
        assertThat(hook.getSceneNumber()).isEqualTo(1);
        // Derived from the thumbnail headline (preferred source).
        assertThat(hook.getScriptText()).isEqualTo("Still tired every single morning");

        // Body scenes shift to 2..4 and stay BODY.
        assertThat(saved.subList(1, 4))
                .allSatisfy(s -> assertThat(s.getRole()).isEqualTo(SceneRole.BODY));
        assertThat(saved.subList(1, 4)).extracting(Scene::getSceneNumber)
                .containsExactly(2, 3, 4);
    }

    @Test
    void truncatesHookLineToMaxWords() {
        SceneGenerationServiceImpl service = service(hookProps(true, 3));

        service.generateScenes("job1", SCRIPT, 3);

        Scene hook = captureSaved().get(0);
        assertThat(hook.getScriptText()).isEqualTo("Still tired every");
    }

    @Test
    void noHookSceneWhenDisabledAndBodyScenesStartAtOne() {
        SceneGenerationServiceImpl service = service(hookProps(false, 14));

        service.generateScenes("job1", SCRIPT, 3);

        List<Scene> saved = captureSaved();
        assertThat(saved).hasSize(3);
        assertThat(saved).allSatisfy(s -> assertThat(s.getRole()).isEqualTo(SceneRole.BODY));
        assertThat(saved).extracting(Scene::getSceneNumber).containsExactly(1, 2, 3);
    }
}
