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
    @Enumerated(EnumType.STRING) @Column(nullable = false)
    private Priority priority;
    @Enumerated(EnumType.STRING) @Column(nullable = false)
    private Status status;
    @Column(nullable = false)
    private Instant updatedAt;

    protected Ticket() {}

    Ticket(String title, Priority priority) {
        if (title == null || title.isBlank() || title.strip().length() > 120) {
            throw new IllegalArgumentException("Provide a title of 1 to 120 characters.");
        }
        this.title = title.strip();
        this.priority = priority;
        this.status = Status.OPEN;
        this.updatedAt = Instant.now();
    }

    void advance(Status next, long expectedVersion) {
        if (expectedVersion != version) {
            throw new IllegalArgumentException("Stale version. Fetch the ticket again.");
        }
        if (!(status == Status.OPEN && next == Status.IN_PROGRESS
                || status == Status.IN_PROGRESS && next == Status.RESOLVED)) {
            throw new IllegalArgumentException("Follow OPEN → IN_PROGRESS → RESOLVED.");
        }
        status = next;
        updatedAt = Instant.now();
    }

    public record View(long id, String title, Priority priority, Status status, long version, String updatedAt) {}

    View view() {
        return new View(id, title, priority, status, version, updatedAt.toString());
    }
}
