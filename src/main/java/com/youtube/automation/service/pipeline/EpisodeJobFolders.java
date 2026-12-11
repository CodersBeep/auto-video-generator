package com.youtube.automation.service.pipeline;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * The episode job queue on disk: {@code queued/ -> rendering/ -> done/}, or {@code failed/} with a log beside the
 * file. Each job file is a fully staged episode plus its YouTube copy and publish time (tools/stickman/episode_job.py),
 * or a topic file ({@code "version": 2}, tools/stickman/compile_topic.py) whose copy and publish time sit under
 * {@code meta}.
 * Its status is the folder it is in, and it changes only by an atomic rename, so a file is never picked up twice.
 *
 * <p>A file {@code nachiketa.json} becomes the job {@code queue-nachiketa}.</p>
 */
@Component
public class EpisodeJobFolders {

    public static final String PREFIX = "queue-";
    private static final Pattern NAME = Pattern.compile("[a-z0-9][a-z0-9-]{0,56}");
    private static final String SUFFIX = ".json";

    public enum Stage {
        QUEUED, RENDERING, DONE, FAILED;

        String folder() {
            return name().toLowerCase(Locale.ROOT);
        }
    }

    private final Path root;
    private final ObjectMapper mapper;

    public EpisodeJobFolders(@Value("${app.job-queue.dir:./jobs}") String root, ObjectMapper mapper) {
        this.root = Path.of(root).toAbsolutePath().normalize();
        this.mapper = mapper;
    }

    public static boolean isQueueJob(String jobId) {
        return jobId != null && jobId.startsWith(PREFIX);
    }

    /** The job ID for a job file, if its name is lowercase letters, digits and dashes ending in .json. */
    public static Optional<String> jobIdFor(Path file) {
        String name = file.getFileName().toString();
        if (!name.endsWith(SUFFIX)) {
            return Optional.empty();
        }
        String stem = name.substring(0, name.length() - SUFFIX.length());
        return NAME.matcher(stem).matches() ? Optional.of(PREFIX + stem) : Optional.empty();
    }

    public Path folder(Stage stage) {
        return root.resolve(stage.folder());
    }

    public Path file(Stage stage, String jobId) {
        if (!isQueueJob(jobId)) {
            throw new IllegalArgumentException("Not a queue job: " + jobId);
        }
        return folder(stage).resolve(jobId.substring(PREFIX.length()) + SUFFIX);
    }

    public void createFolders() throws IOException {
        for (Stage stage : Stage.values()) {
            Files.createDirectories(folder(stage));
        }
    }

    /** The complete job files in a folder, by name; files still being written (*.part) are not listed. */
    public List<Path> list(Stage stage) throws IOException {
        Path folder = folder(stage);
        if (!Files.isDirectory(folder)) {
            return List.of();
        }
        try (Stream<Path> files = Files.list(folder)) {
            return files.filter(file -> file.getFileName().toString().endsWith(SUFFIX) && Files.isRegularFile(file))
                    .sorted().toList();
        }
    }

    /** Moves a job file to another stage by rename, replacing an older file of the same name there. */
    public Path move(Path file, Stage to) throws IOException {
        Path target = folder(to).resolve(file.getFileName());
        Files.createDirectories(target.getParent());
        return Files.move(file, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
    }

    /** Moves a job file to failed/ and writes why beside it, as {@code <name>.log}. */
    public void fail(Path file, String reason) throws IOException {
        Path failed = move(file, Stage.FAILED);
        Files.writeString(log(failed), reason + System.lineSeparator(), StandardCharsets.UTF_8);
    }

    public static Path log(Path jobFile) {
        String name = jobFile.getFileName().toString();
        return jobFile.resolveSibling(name.substring(0, name.length() - SUFFIX.length()) + ".log");
    }

    /** The job's {@code publish_at}, read from its file in done/; empty if the file or the time is missing. */
    public Optional<Instant> publishAt(String jobId) {
        Path file = file(Stage.DONE, jobId);
        if (!Files.isRegularFile(file)) {
            return Optional.empty();
        }
        try {
            return Optional.of(publishTime(copy(mapper.readTree(file.toFile())).path("publish_at").asText("")));
        } catch (IOException | DateTimeParseException e) {
            return Optional.empty();
        }
    }

    public static Instant publishTime(String value) {
        return OffsetDateTime.parse(value.strip().replaceFirst("^(\\d{4}-\\d{2}-\\d{2}) ", "$1T")).toInstant();
    }

    /** True for a topic file (version 2), which keeps its YouTube copy and publish time under {@code meta}. */
    public static boolean isTopic(JsonNode job) {
        return job.path("version").asInt(1) == 2;
    }

    /** The node holding {@code publish_at} and {@code youtube}: the job itself, or a topic file's {@code meta}. */
    private static JsonNode copy(JsonNode job) {
        return isTopic(job) ? job.path("meta") : job;
    }

    /** The header of a checked job file: YouTube copy and the episode title, without the scenes. */
    public Header header(Path file) throws IOException {
        JsonNode job = mapper.readTree(file.toFile());
        JsonNode header = copy(job);
        JsonNode youtube = header.path("youtube");
        String title = youtube.path("title").asText("").strip();
        String episodeTitle = (isTopic(job) ? job.path("meta") : job.path("episode")).path("title").asText("").strip();
        return new Header(title, youtube.path("description").asText(""), tags(youtube),
                episodeTitle.isEmpty() ? title : episodeTitle, publishTime(header.path("publish_at").asText("")));
    }

    /** YouTube tags as the job record keeps them: one comma-separated string. */
    public static String tags(JsonNode youtube) {
        List<String> tags = new java.util.ArrayList<>();
        youtube.path("tags").forEach(tag -> tags.add(tag.asText().strip()));
        return String.join(",", tags);
    }

    public record Header(String title, String description, String tags, String topic, Instant publishAt) { }
}
