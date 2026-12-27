package dev.desk;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:unit")
class TicketServiceTest {
    @Autowired TicketService desk;
    @Autowired TicketRepository tickets;
    @Autowired EventRepository events;

    @Test void advancesAndKeepsHistory() {
        var ticket = desk.create("  Broken export  ", "HIGH");
        assertThat(ticket.title()).isEqualTo("Broken export");
        desk.advance(ticket.id(), "IN_PROGRESS", 0L);
        desk.advance(ticket.id(), "RESOLVED", 1L);
        assertThat(desk.history(ticket.id())).extracting(TicketEvent.View::status)
                .containsExactly(Ticket.Status.OPEN, Ticket.Status.IN_PROGRESS, Ticket.Status.RESOLVED);
        assertThatThrownBy(() -> desk.advance(ticket.id(), "IN_PROGRESS", 2L))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test void rejectsSkippedStatesAndStaleVersionsWithoutExtraEvents() {
        var id = desk.create("VPN", "MEDIUM").id();
        assertThatThrownBy(() -> desk.advance(id, "RESOLVED", 0L)).hasMessageContaining("Follow");
        desk.advance(id, "IN_PROGRESS", 0L);
        assertThatThrownBy(() -> desk.advance(id, "RESOLVED", 0L)).hasMessageContaining("Stale");
        assertThat(desk.history(id)).hasSize(2);
        assertThat(desk.get(id).version()).isEqualTo(1);
    }

    @Test void validatesInput() {
        assertThatThrownBy(() -> desk.create(" ", "HIGH")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> desk.create("x".repeat(121), "LOW")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> desk.create("VPN", "URGENT")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> desk.get(-1L)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> desk.get(Long.MAX_VALUE)).hasMessageContaining("not found");
    }

    @Test void readOnlyDisablesBothWrites() {
        var reader = new TicketService(tickets, events, true);
        assertThatThrownBy(() -> reader.create("Printer", "HIGH")).hasMessageContaining("read-only");
        assertThatThrownBy(() -> reader.advance(1L, "RESOLVED", 1L)).hasMessageContaining("read-only");
    }
}
