package com.youtube.automation.model;

/**
 * Classifies how a {@link com.youtube.automation.entity.VideoJob} was created.
 *
 * <p>Used by the scheduler and metrics layer to differentiate operator-driven
 * runs from automated ones.</p>
 */
public enum JobType {

    /** Single ad-hoc job triggered by an API call. */
    SINGLE_VIDEO,

    /** One job in a batch submitted together (e.g. weekly content drop). */
    BATCH,

    /** Triggered by the scheduler / cron, not by a human request. */
    SCHEDULED,

    /** Created manually via the admin UI for testing. */
    MANUAL
}
