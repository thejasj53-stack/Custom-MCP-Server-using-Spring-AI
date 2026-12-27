package dev.desk;

import jakarta.persistence.*;

@Entity
@Table(uniqueConstraints = @UniqueConstraint(columnNames = {"ticket_id", "revision"}))
public class TicketEvent {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "ticket_id")
    private Ticket ticket;
    private long revision;
    @Enumerated(EnumType.STRING)
    private Ticket.Status status;
    private String changedAt;

    protected TicketEvent() {}

    TicketEvent(Ticket ticket) {
        this.ticket = ticket;
        var current = ticket.view();
        revision = current.version();
        status = current.status();
        changedAt = current.updatedAt();
    }

    public record View(long version, Ticket.Status status, String changedAt) {}

    View view() {
        return new View(revision, status, changedAt);
    }
}
