package dev.desk;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import java.util.function.Supplier;
import org.springaicommunity.mcp.annotation.McpTool;
import org.springaicommunity.mcp.annotation.McpTool.McpAnnotations;
import org.springaicommunity.mcp.annotation.McpToolParam;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.stereotype.Component;

@Component
public class TicketTools {
    private final TicketService service;
    private final ObjectMapper json;

    public TicketTools(TicketService service, ObjectMapper json) {
        this.service = service;
        this.json = json;
    }

    @McpTool(name = "list_tickets", description = "List the 50 most recently updated tickets, newest first.",
            annotations = @McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public CallToolResult list() {
        return result(service::list);
    }

    @McpTool(name = "get_ticket", description = "Get a ticket by ID, including its current version.",
            annotations = @McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public CallToolResult get(@McpToolParam(description = "Ticket ID") Long id) {
        return result(() -> service.get(id));
    }

    @McpTool(name = "ticket_history", description = "Show all status changes for a ticket in chronological order.",
            annotations = @McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public CallToolResult history(@McpToolParam(description = "Ticket ID") Long id) {
        return result(() -> service.history(id));
    }

    @McpTool(name = "create_ticket", description = "Create an OPEN support ticket after user confirmation.",
            annotations = @McpAnnotations(destructiveHint = false, openWorldHint = false))
    public CallToolResult create(@McpToolParam(description = "Issue summary, 1 to 120 characters") String title,
                                 @McpToolParam(description = "LOW, MEDIUM or HIGH") String priority,
                                 @McpToolParam(required = false, description = "Lab or PC number, up to 60 characters") String location) {
        return result(() -> service.create(title, priority, location));
    }

    @McpTool(name = "advance_ticket", description = "After confirmation, move OPEN to IN_PROGRESS or IN_PROGRESS to RESOLVED.",
            annotations = @McpAnnotations(openWorldHint = false))
    public CallToolResult advance(@McpToolParam(description = "Ticket ID") Long id,
                                  @McpToolParam(description = "IN_PROGRESS or RESOLVED") String status,
                                  @McpToolParam(description = "Version returned by get_ticket") Long expectedVersion,
                                  @McpToolParam(required = false, description = "Fix when resolving, up to 300 characters") String resolution) {
        return result(() -> service.advance(id, status, expectedVersion, resolution));
    }

    private CallToolResult result(Supplier<?> action) {
        try {
            return CallToolResult.builder().addTextContent(json.writeValueAsString(action.get())).isError(false).build();
        } catch (IllegalArgumentException e) {
            return error(e.getMessage());
        } catch (OptimisticLockingFailureException e) {
            return error("Concurrent change. Fetch the ticket again.");
        } catch (Exception e) {
            return error("Ticket operation failed. Check the server configuration.");
        }
    }

    private CallToolResult error(String message) {
        return CallToolResult.builder().addTextContent(message).isError(true).build();
    }
}
