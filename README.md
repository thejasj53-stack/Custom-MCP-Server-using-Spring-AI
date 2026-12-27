# Custom MCP Server using Spring AI

**Desk MCP** gives an AI assistant five tools for managing support tickets. The included web client lets you inspect the JSON-RPC messages behind each operation without an LLM account.

[Try the public playground](https://desk-mcp-thejas.doublefox32.chatgpt.site/) · [View builds](https://github.com/thejasj53-stack/Custom-MCP-Server-using-Spring-AI/actions/workflows/verify.yml) · [MCP tools](src/main/java/dev/desk/TicketTools.java)

The public playground simulates the tools inside the browser with sample data and schemas exported from the server. Reload to reset it. The same interface served by the JAR calls the actual Spring AI server and persists tickets.

## Run locally

Use Java 21 and Maven 3.9+. No API key or external database is required.

```sh
git clone https://github.com/thejasj53-stack/Custom-MCP-Server-using-Spring-AI.git
cd Custom-MCP-Server-using-Spring-AI
mvn clean verify
java -jar target/desk-mcp.jar
```

Open **http://127.0.0.1:8080**. For a compatible MCP client, select Streamable HTTP and use `http://127.0.0.1:8080/mcp`. The HTTP server is stateless with respect to MCP sessions. Tickets persist in H2 under `./data` in your working directory.

### Try a complete workflow

1. Create a high-priority ticket called **VPN disconnects after login**.
2. Select **Start work**. Inspect the request and find `expectedVersion: 0`. Switch to **Response** to see the new version.
3. Resolve the ticket and open **History**. The three entries record OPEN → IN_PROGRESS → RESOLVED.
4. Click **Tools** to inspect the tool schemas exposed by the server.

### Connect a desktop assistant over stdio

Use this configuration in a client that accepts `mcpServers`. Replace both paths with absolute paths on your machine. The database path must be writable. The JDBC URL omits the H2 file extension.

```json
{
  "mcpServers": {
    "desk": {
      "command": "java",
      "args": ["-jar", "/absolute/path/to/desk-mcp.jar", "--spring.profiles.active=stdio"],
      "env": {"DESK_DB_URL": "jdbc:h2:file:/absolute/path/to/data/desk"}
    }
  }
}
```

Stop the HTTP instance before using the same H2 file in another process. PostgreSQL supports multiple processes. The stdio profile disables the web server and keeps logs off stdout.

Try asking your assistant, “List open tickets. Show me the highest-priority one and ask me before starting work.” The client handles model access and approval prompts.

## Tool contract

| Tool | Arguments | Result |
| --- | --- | --- |
| `list_tickets` | None | Up to 50 tickets, newest updates first |
| `get_ticket` | `id` | Current status, priority and version |
| `create_ticket` | `title`, `priority` | New OPEN ticket at version 0 |
| `advance_ticket` | `id`, `status`, `expectedVersion` | Updated ticket or a conflict error |
| `ticket_history` | `id` | Chronological status changes |

Priorities are LOW, MEDIUM and HIGH. A stale update returns an MCP tool error. Fetch the latest version and check with the user before retrying. Creation is non-idempotent, so check the queue before repeating an interrupted request.

## Design

```text
Desktop assistant (stdio)   Web client or MCP host (HTTP)
           └───────────────┬───────────────┘
                   Spring AI @McpTool
                           │
                     TicketService
                 validation + transactions
                           │
                  JPA ticket and event
                           │
                    H2 or PostgreSQL
```

- The service checks the version supplied by the client. JPA optimistic locking also checks concurrent updates at flush time.
- A status change and its history entry commit in one transaction. A unique constraint prevents duplicate revisions per ticket.
- [TicketTools](src/main/java/dev/desk/TicketTools.java) maps errors to MCP responses. [TicketService](src/main/java/dev/desk/TicketService.java) owns transactions. [Ticket](src/main/java/dev/desk/Ticket.java) enforces transitions.

### Security scope

Designed for one trusted local user. The default HTTP server binds to loopback and has no account authentication. Do not expose it to the internet or use real customer data. Tool hints and the server instructions request confirmation. Enable approval in the MCP client to enforce human review. For read-only use, pass `--desk.read-only=true` to the JAR. Treat ticket titles as untrusted text.

For a shared deployment add authentication, tenant isolation, explicit authorization, rate limits and managed schema migrations. The local project uses Hibernate schema updates for convenience.

## PostgreSQL with Docker Compose

Set `POSTGRES_PASSWORD` in your shell, then run `docker compose up --build`. The database stays on the Compose network. A named volume persists data across `docker compose down`. To connect an existing database instead, set `DESK_DB_URL`, `DESK_DB_USER` and `DESK_DB_PASSWORD` before launching the JAR.

## Verification

```sh
mvn clean verify
python3 scripts/smoke.py --http
python3 scripts/smoke.py
node demo/test.mjs
```

The Python checks launch the packaged JAR against isolated in-memory databases, negotiate MCP, discover all five tools and exercise valid and stale updates. The HTTP check needs port 18081. The browser adapter test uses Node 24. To refresh the static playground, run `python3 scripts/smoke.py --http --export` and then `sh scripts/build-demo.sh`. Serve the resulting `target/demo` directory with a static HTTP server.
