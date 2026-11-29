package com.youtube.automation.model;

/**
 * The role a {@link com.youtube.automation.entity.Scene} plays within a video.
 *
 * <p>Most scenes are {@link #BODY} — narration paired one-to-one with an
 * uploaded media file. A {@link #HOOK} scene is the synthetic, auto-generated
 * attention-grabbing opener (a title card): it carries narration but consumes
 * no uploaded media, and is rendered specially at assembly time.</p>
 */
public enum SceneRole {

    /** The attention-grabbing opening title card. Rendered as a generated card, no uploaded media. */
    HOOK,

    /** A normal narration scene backed by one uploaded media file. */
    BODY
}
