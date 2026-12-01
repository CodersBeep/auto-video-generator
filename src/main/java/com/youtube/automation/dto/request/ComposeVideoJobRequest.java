package com.youtube.automation.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.util.StringUtils;


public record ComposeVideoJobRequest(

        @Valid
        @NotNull
        CreateVideoJobRequest job,

        @Size(max = 100_000)
        String script
) {

    @AssertTrue(message = "script must contain text when supplied")
    @JsonIgnore
    public boolean isScriptValid() {
        return script == null || StringUtils.hasText(script);
    }

}
