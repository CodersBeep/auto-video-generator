package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cloudflare Workers AI image generation (env: CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, CLOUDFLARE_IMAGE_MODEL).
 *
 * @param baseUrl  API root, default https://api.cloudflare.com/client/v4
 * @param useStyleRefs send up to 3 style references as input_image_N fields (extra neurons per image)
 */
@ConfigurationProperties(prefix = "app.cloudflare-image")
public record CloudflareImageProperties(String accountId, String apiToken, String model, String baseUrl,
                                        String styleRefsDir, Boolean useStyleRefs) {

    @Override
    public String toString() {
        return "CloudflareImageProperties[accountId=" + (accountId == null || accountId.isBlank() ? "unset" : "set")
                + ", apiToken=***, model=" + model + "]";
    }
}
