package com.youtube.automation.util;

import java.util.UUID;

/**
 * Generates external identifiers used in storage paths and public APIs.
 *
 * <p>UUIDs are used because they are URL-safe, globally unique, and don't
 * leak ordering information. Wrapped in a helper so the strategy can be
 * swapped (e.g. for a time-sortable id) in one place.</p>
 */
public final class IdGenerator {

    private IdGenerator() { }

    public static String newJobId() {
        return UUID.randomUUID().toString();
    }
}
