package com.youtube.automation;

import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;

/**
 * Smoke test placeholder.
 *
 * <p>Disabled by default because the application context requires a running
 * MySQL instance. Once a Testcontainers harness is added, drop the
 * {@code @Disabled} and the standard {@code @SpringBootTest} loader will
 * verify the wiring.</p>
 */
@Disabled("Re-enable once a Testcontainers MySQL is wired in.")
class YoutubeAutomationApplicationTests {

    @Test
    void contextLoads() {
        // Intentionally empty: only verifies the Spring context boots.
    }
}
