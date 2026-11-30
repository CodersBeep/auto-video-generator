package com.youtube.automation.service.script;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.config.properties.ScriptGenerationProperties;
import com.youtube.automation.dto.request.CreateVideoJobRequest;
import com.youtube.automation.exception.BusinessException;
import org.junit.jupiter.api.Test;

import java.net.http.HttpClient;
import java.net.http.HttpHeaders;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ScriptGenerationServiceTest {

    private final HttpClient http = mock(HttpClient.class);
    private final ObjectMapper json = new ObjectMapper();
    private final ScriptGenerationService service = new ScriptGenerationService(
            new ScriptGenerationProperties("https://example.com/chat", "test-key", "test-model", "", 1), json, http);

    @Test
    void retriesRateLimitAndTruncatedNarration() throws Exception {
        doReturn(response(429, ""), completion("length", "Unfinished"), completion("stop", "A complete script."))
                .when(http).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));

        assertEquals("A complete script.", service.generate(job()));
        verify(http, times(3)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }

    @Test
    void doesNotRetryBadCredentials() throws Exception {
        doReturn(response(401, "")).when(http).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));

        assertThrows(BusinessException.class, () -> service.generate(job()));
        verify(http).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }

    @Test
    void splitsLongNarrationIntoSectionsAndJoinsThemInOrder() throws Exception {
        var longForm = new ScriptGenerationService(
                new ScriptGenerationProperties("https://example.com/chat", "test-key", "test-model", "", 4), json, http);
        String first = ("Start with one tiny habit that fits into a normal day and feels easy. ").repeat(22).strip();
        String second = ("Keep your shoes by the door and take a short walk after lunch today. ").repeat(22).strip();
        doReturn(completion("stop", "[\"Introduce the habit\",\"Give a practical plan\"]"),
                completion("stop", first), completion("stop", second))
                .when(http).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));

        assertEquals(first + "\n\n" + second, longForm.generate(job()));
        verify(http, times(3)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }

    @Test
    void createsAnOriginalTitleFromATrend() throws Exception {
        doReturn(completion("stop", "{\"topic\":\"How telescopes track planets\","
                + "\"title\":\"How We Find Planets We Cannot See\"}"))
                .when(http).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));

        assertEquals(new ScriptGenerationService.TrendIdea(
                "How telescopes track planets", "How We Find Planets We Cannot See"),
                service.planTrendIdea("New planet discovery", "The source describes an exoplanet telescope."));
    }

    @Test
    void retriesATrendIdeaWrittenInAnotherScript() throws Exception {
        doReturn(completion("stop", "{\"topic\":\"ट्रेनें देर से क्यों चलती हैं\",\"title\":\"ट्रेनें देर से क्यों चलती हैं\"}"),
                completion("stop", "{\"topic\":\"Why trains run late\",\"title\":\"5 Reasons Your Train Runs Late\"}"))
                .when(http).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));

        assertEquals(new ScriptGenerationService.TrendIdea("Why trains run late", "5 Reasons Your Train Runs Late"),
                service.planTrendIdea("ट्रेन लेट क्यों होती है", "A Hindi news clip about train delays."));
        verify(http, times(2)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }

    private HttpResponse<String> completion(String reason, String content) throws Exception {
        return response(200, json.writeValueAsString(Map.of("choices", List.of(Map.of(
                "finish_reason", reason, "message", Map.of("content", content))))));
    }

    @SuppressWarnings("unchecked")
    private HttpResponse<String> response(int status, String body) {
        HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(status);
        when(response.body()).thenReturn(body);
        when(response.headers()).thenReturn(HttpHeaders.of(Map.of(), (name, value) -> true));
        return response;
    }

    private CreateVideoJobRequest job() {
        return new CreateVideoJobRequest("Build a daily habit", null, null, null, null, null, null);
    }
}
