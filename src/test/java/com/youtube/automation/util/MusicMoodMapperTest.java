package com.youtube.automation.util;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class MusicMoodMapperTest {

    private static final String DEFAULT = "cinematic ambient instrumental";

    @Test
    void mapsSpaceTopicToAmbientElectronic() {
        assertThat(MusicMoodMapper.resolveTags("Why we still haven't found aliens in space", DEFAULT))
                .isEqualTo("ambient electronic atmospheric");
    }

    @Test
    void mapsHistoryTopicToCinematicEpic() {
        assertThat(MusicMoodMapper.resolveTags("The fall of the Roman empire", DEFAULT))
                .isEqualTo("cinematic epic dramatic");
    }

    @Test
    void mapsBusinessTopicToCorporate() {
        assertThat(MusicMoodMapper.resolveTags("5 habits for startup success and productivity", DEFAULT))
                .isEqualTo("corporate uplifting motivational");
    }

    @Test
    void isCaseInsensitiveAndIgnoresPunctuation() {
        assertThat(MusicMoodMapper.resolveTags("HORROR: the scary truth!", DEFAULT))
                .isEqualTo("dark suspense tension");
    }

    @Test
    void fallsBackToDefaultWhenNoMoodMatchesOrTopicBlank() {
        assertThat(MusicMoodMapper.resolveTags("My favourite sandwich recipe", DEFAULT)).isEqualTo(DEFAULT);
        assertThat(MusicMoodMapper.resolveTags("", DEFAULT)).isEqualTo(DEFAULT);
        assertThat(MusicMoodMapper.resolveTags(null, DEFAULT)).isEqualTo(DEFAULT);
    }
}
