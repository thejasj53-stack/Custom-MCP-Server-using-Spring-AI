package dev.desk;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

interface TicketRepository extends JpaRepository<Ticket, Long> {
    List<Ticket> findTop50ByOrderByUpdatedAtDescIdDesc();
}
