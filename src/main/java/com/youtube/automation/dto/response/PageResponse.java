package com.youtube.automation.dto.response;

import org.springframework.data.domain.Page;

import java.util.List;

/**
 * Trimmed-down view of a Spring Data {@link Page}. The default
 * Jackson serialisation of {@code Page} leaks internal fields and is
 * unstable across versions — this record is the public contract.
 */
public record PageResponse<T>(
        List<T> content,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean first,
        boolean last
) {

    public static <T> PageResponse<T> from(Page<T> page) {
        return new PageResponse<>(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.isFirst(),
                page.isLast()
        );
    }
}
