package dev.desk;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
public class Ticket {
    public enum Priority { LOW, MEDIUM, HIGH }
    public enum Status { OPEN, IN_PROGRESS, RESOLVED }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Version
    private long version;
    @Column(nullable = false, length = 120)
    private String title;
    @Column(length = 60)
    private String location;
    @Column(length = 300)
    private String resolution;
    @Enumerated(EnumType.STRING) @Column(nullable = false)
    private Priority priority;
    @Enumerated(EnumType.STRING) @Column(nullable = false)
    private Status status;
    @Column(nullable = false)
    private Instant updatedAt;

    protected Ticket() {}

    Ticket(String title, Priority priority, String location) {
        if (title == null || title.isBlank() || title.strip().length() > 120) {
            throw new IllegalArgumentException("Provide a title of 1 to 120 characters.");
        }
        this.location = optionalText(location, 60);
        this.title = title.strip();
        this.priority = priority;
        this.status = Status.OPEN;
        this.updatedAt = Instant.now();
    }

    private static String optionalText(String value, int limit) {
        if (value == null || value.isBlank()) return null;
        if (value.strip().length() > limit) {
            throw new IllegalArgumentException("Use at most " + limit + " characters.");
        }
        return value.strip();
    }

    void advance(Status next, long expectedVersion, String note) {
        if (expectedVersion != version) {
            throw new IllegalArgumentException("Stale version. Fetch the ticket again.");
        }
        if (!(status == Status.OPEN && next == Status.IN_PROGRESS
                || status == Status.IN_PROGRESS && next == Status.RESOLVED)) {
            throw new IllegalArgumentException("Follow OPEN → IN_PROGRESS → RESOLVED.");
        }
        String fix = optionalText(note, 300);
        if (fix != null && next != Status.RESOLVED) {
            throw new IllegalArgumentException("Only add a fix when resolving a ticket.");
        }
        resolution = fix;
        status = next;
        updatedAt = Instant.now();
    }

    public record View(long id, String title, Priority priority, Status status, long version, String updatedAt,
                       String location, String resolution) {}

    View view() {
        return new View(id, title, priority, status, version, updatedAt.toString(), location, resolution);
    }
}
