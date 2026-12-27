package dev.desk;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

interface EventRepository extends JpaRepository<TicketEvent, Long> {
    List<TicketEvent> findByTicketOrderByRevision(Ticket ticket);
}
