package dev.desk;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class TicketService {
    private final TicketRepository tickets;
    private final EventRepository events;
    private final boolean readOnly;

    public TicketService(TicketRepository tickets, EventRepository events,
                         @Value("${desk.read-only:false}") boolean readOnly) {
        this.tickets = tickets;
        this.events = events;
        this.readOnly = readOnly;
    }

    private void requireWrite() {
        if (readOnly) throw new IllegalArgumentException("This server is read-only.");
    }

    private Ticket find(Long id) {
        if (id == null || id < 1) throw new IllegalArgumentException("Provide a positive ticket ID.");
        return tickets.findById(id).orElseThrow(() -> new IllegalArgumentException("Ticket not found."));
    }

    public List<Ticket.View> list() {
        return tickets.findTop50ByOrderByUpdatedAtDescIdDesc().stream().map(Ticket::view).toList();
    }

    public Ticket.View get(Long id) {
        return find(id).view();
    }

    public List<TicketEvent.View> history(Long id) {
        return events.findByTicketOrderByRevision(find(id)).stream().map(TicketEvent::view).toList();
    }

    @Transactional
    public Ticket.View create(String title, String priority, String location) {
        requireWrite();
        if (!List.of("LOW", "MEDIUM", "HIGH").contains(String.valueOf(priority))) {
            throw new IllegalArgumentException("Use LOW, MEDIUM or HIGH.");
        }
        return save(new Ticket(title, Ticket.Priority.valueOf(priority), location));
    }

    @Transactional
    public Ticket.View advance(Long id, String status, Long expectedVersion, String resolution) {
        requireWrite();
        if (expectedVersion == null || expectedVersion < 0) {
            throw new IllegalArgumentException("Provide the current ticket version.");
        }
        if (!"IN_PROGRESS".equals(status) && !"RESOLVED".equals(status)) {
            throw new IllegalArgumentException("Use IN_PROGRESS or RESOLVED.");
        }
        var ticket = find(id);
        ticket.advance(Ticket.Status.valueOf(status), expectedVersion, resolution);
        return save(ticket);
    }

    private Ticket.View save(Ticket ticket) {
        // Flush first so the event records the assigned ID and new optimistic lock version.
        var saved = tickets.saveAndFlush(ticket);
        events.save(new TicketEvent(saved));
        return saved.view();
    }
}
