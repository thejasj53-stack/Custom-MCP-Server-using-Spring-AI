"""Check the packaged server via the MCP wire protocol on an isolated in-memory DB."""
import json
import os
from pathlib import Path
import subprocess
import sys
import urllib.request

http = "--http" in sys.argv
env = dict(os.environ, DESK_DB_URL="jdbc:h2:mem:smoke", PORT="18081")
cmd = ["java", "-jar", "target/desk-mcp.jar"]
if not http:
    cmd.append("--spring.profiles.active=stdio")
server = subprocess.Popen(cmd, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
counter = 0


def rpc(method, params, notification=False):
    global counter
    counter += 1
    request = {"jsonrpc": "2.0", "method": method, "params": params}
    if not notification:
        request["id"] = counter
    line = json.dumps(request)
    if http:
        req = urllib.request.Request("http://127.0.0.1:18081/mcp", line.encode(), {
            "Content-Type": "application/json", "Accept": "application/json, text/event-stream"})
        with urllib.request.urlopen(req, timeout=10) as response:
            if notification:
                return
            reply = json.load(response)
    else:
        print(line, file=server.stdin, flush=True)
        if notification:
            return
        reply = json.loads(server.stdout.readline())
    assert reply["id"] == counter and "result" in reply, reply
    return reply["result"]


def call(name, fail=False, **args):
    result = rpc("tools/call", {"name": name, "arguments": args})
    assert bool(result.get("isError")) == fail, result
    if not fail:
        return json.loads(result["content"][0]["text"])


try:
    if http:
        for line in server.stdout:
            if "Started DeskApplication" in line:
                break
    info = rpc("initialize", {"clientInfo": {"name": "smoke", "version": "1.0"},
                              "capabilities": {}, "protocolVersion": "2024-11-05"})
    assert info["serverInfo"]["name"] == "desk-mcp"
    rpc("notifications/initialized", {}, True)
    catalog = rpc("tools/list", {})
    assert {t["name"] for t in catalog["tools"]} == {
        "list_tickets", "create_ticket", "get_ticket", "advance_ticket", "ticket_history"}
    if "--export" in sys.argv:
        Path("demo/tools.json").write_text(json.dumps(catalog, indent=2) + "\n")
    assert not call("list_tickets")
    call("create_ticket", True, title=" ", priority="HIGH")
    ticket = call("create_ticket", title="Monitor goes blank", priority="HIGH", location="Lab 2")
    assert ticket["location"] == "Lab 2"
    key = ticket["id"]
    assert call("get_ticket", id=key)["status"] == "OPEN"
    call("advance_ticket", id=key, status="IN_PROGRESS", expectedVersion=0)
    call("advance_ticket", True, id=key, status="RESOLVED", expectedVersion=0)
    call("advance_ticket", id=key, status="RESOLVED", expectedVersion=1, resolution="Replaced cable")
    assert call("get_ticket", id=key)["resolution"] == "Replaced cable"
    assert [e["version"] for e in call("ticket_history", id=key)] == [0, 1, 2]
    assert call("list_tickets")[0]["status"] == "RESOLVED"
    print("PASS", "HTTP" if http else "stdio", info["protocolVersion"], "all five tools")
finally:
    server.terminate()
    server.wait(timeout=15)
