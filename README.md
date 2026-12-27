# Lab Desk

A small issue register for a college computer lab, built with Java 21, Spring Boot and Spring AI.

[Try the demo](https://desk-mcp-thejas.doublefox32.chatgpt.site/)

Suppose the monitor on PC 14 goes blank halfway through a lab. You can search for that PC, see if someone has already reported it and look up what fixed it last time. If it’s a new problem, report it, start work and leave a short note when it’s fixed.

The public demo uses example issues in your browser. Refreshing the page resets them. Run the Java app to save issues and connect an MCP client.

## Run it

With Java 21 and Maven 3.9 installed, run these commands from the project folder.

```sh
mvn clean verify
java -jar target/desk-mcp.jar
```

Open [localhost:8080](http://127.0.0.1:8080). The register starts empty. H2 saves the data under `./data`.

## Where MCP fits in

The web page calls the same five tools an AI assistant can use. Expand **MCP tools & requests** below the register to see the JSON messages. The page works without an API key.

| Tool | What it does |
| --- | --- |
| `list_tickets` | Returns the 50 most recently updated issues |
| `get_ticket` | Looks up one issue by ID |
| `create_ticket` | Records a problem, priority and optional location |
| `advance_ticket` | Starts work or resolves an issue with an optional fix |
| `ticket_history` | Lists the status changes with timestamps |

The web form asks for a location and a fix. Both fields are optional in the MCP tools so older clients still work. Search and status filters run in the browser over the 50 loaded issues.

To try it with an assistant, add `http://127.0.0.1:8080/mcp` as a Streamable HTTP server in your MCP client. Try asking “Is there an open issue for PC 14 in Lab 2? Check before creating another one.”

For a desktop client that launches servers over stdio, replace the two paths below with absolute paths. Stop the HTTP server first if you use the same H2 file.

```json
{
  "mcpServers": {
    "lab-desk": {
      "command": "java",
      "args": ["-jar", "/absolute/path/to/desk-mcp.jar", "--spring.profiles.active=stdio"],
      "env": {"DESK_DB_URL": "jdbc:h2:file:/absolute/path/to/data/desk"}
    }
  }
}
```

## A case worth testing

Open the local register in two tabs. Select the same open issue in both and click **Start work** in one tab. Now click **Start work** in the other. The second update fails because it still has the old version. Refresh that tab and you’ll see the change.

[Ticket.java](src/main/java/dev/desk/Ticket.java) checks the version sent by the client. JPA also checks it when writing to the database in case two requests arrive together. [TicketService.java](src/main/java/dev/desk/TicketService.java) saves the issue and its history entry in one transaction. The five tool definitions are in [TicketTools.java](src/main/java/dev/desk/TicketTools.java).

## Database and access

For PostgreSQL, set `POSTGRES_PASSWORD` in the shell and run `docker compose up --build`. The database uses a named volume. To supply a different database, set `DESK_DB_URL`, `DESK_DB_USER` and `DESK_DB_PASSWORD`.

The Java server is for local use. It has no login or per-user permissions. Keep it on loopback, use sample data and enable approval for changes in your MCP client. Pass `--desk.read-only=true` to the JAR to disable writes.

## Checks

`mvn clean verify` runs the Java tests and builds the JAR. To test the packaged server over both transports and check the browser demo, run the following with Python 3 and Node 24.

```sh
python3 scripts/smoke.py --http
python3 scripts/smoke.py
node demo/test.mjs
```

The smoke tests use temporary databases. The HTTP check uses port 18081. To update the demo after a tool schema change, run `python3 scripts/smoke.py --http --export` followed by `sh scripts/build-demo.sh`. The static files go into `target/demo`.
