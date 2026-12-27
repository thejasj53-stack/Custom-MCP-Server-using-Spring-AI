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
        var ticket = desk.create("  Broken export  ", "HIGH", null);
        assertThat(ticket.title()).isEqualTo("Broken export");
        desk.advance(ticket.id(), "IN_PROGRESS", 0L, null);
        desk.advance(ticket.id(), "RESOLVED", 1L, null);
        assertThat(desk.history(ticket.id())).extracting(TicketEvent.View::status)
                .containsExactly(Ticket.Status.OPEN, Ticket.Status.IN_PROGRESS, Ticket.Status.RESOLVED);
        assertThatThrownBy(() -> desk.advance(ticket.id(), "IN_PROGRESS", 2L, null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test void rejectsSkippedStatesAndStaleVersionsWithoutExtraEvents() {
        var id = desk.create("VPN", "MEDIUM", null).id();
        assertThatThrownBy(() -> desk.advance(id, "RESOLVED", 0L, null)).hasMessageContaining("Follow");
        desk.advance(id, "IN_PROGRESS", 0L, null);
        assertThatThrownBy(() -> desk.advance(id, "RESOLVED", 0L, null)).hasMessageContaining("Stale");
        assertThat(desk.history(id)).hasSize(2);
        assertThat(desk.get(id).version()).isEqualTo(1);
    }

    @Test void savesTheLabAndFixOnlyAtTheRightStep() {
        var ticket = desk.create("Loose cable", "LOW", " Lab 2 ");
        assertThat(ticket.location()).isEqualTo("Lab 2");
        assertThatThrownBy(() -> desk.advance(ticket.id(), "IN_PROGRESS", 0L, "Done"))
                .hasMessageContaining("resolving");
        desk.advance(ticket.id(), "IN_PROGRESS", 0L, null);
        desk.advance(ticket.id(), "RESOLVED", 1L, "Replaced cable");
        assertThat(desk.get(ticket.id()).resolution()).isEqualTo("Replaced cable");
        assertThatThrownBy(() -> desk.create("Cable", "LOW", "x".repeat(61)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test void validatesInput() {
        assertThatThrownBy(() -> desk.create(" ", "HIGH", null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> desk.create("x".repeat(121), "LOW", null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> desk.create("VPN", "URGENT", null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> desk.get(-1L)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> desk.get(Long.MAX_VALUE)).hasMessageContaining("not found");
    }

    @Test void readOnlyDisablesBothWrites() {
        var reader = new TicketService(tickets, events, true);
        assertThatThrownBy(() -> reader.create("Printer", "HIGH", null)).hasMessageContaining("read-only");
        assertThatThrownBy(() -> reader.advance(1L, "RESOLVED", 1L, null)).hasMessageContaining("read-only");
    }
}
