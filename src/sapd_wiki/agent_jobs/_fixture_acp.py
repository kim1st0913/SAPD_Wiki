"""Fixed offline ACP v1 peer used only by the isolated demo. No model, extensions or tools."""
import json
import os
import sys
import select


def restrict():
    # This is defense in depth for a trusted fixture, not a sandbox for arbitrary code.
    level = "fixture"
    if sys.platform == "darwin":
        import ctypes
        sandbox = ctypes.CDLL("/usr/lib/libsandbox.1.dylib")
        profile = (b"(version 1)(allow default)(deny network*)(deny file-read*)"
                   b"(deny file-write*)(deny process-exec)(deny process-fork)")
        if sandbox.sandbox_init(profile, 0, None) == 0:
            level = "seatbelt"

    def deny(event, _args):
        if event.startswith(("open", "socket.", "os.exec", "subprocess.", "os.system", "os.fork")):
            raise PermissionError("disabled")

    sys.addaudithook(deny)
    return level


def send(**frame):
    print(json.dumps({"jsonrpc": "2.0", **frame}, ensure_ascii=True), flush=True)


def complete():
    proof = preview["evidence"][0]
    body = {"claims": [{"text": proof["text"], "refs": ["E9" if scenario == "bad_ref" else proof["id"]]}],
            "limitations": ["只覆盖合成输入，需人工复核。"]}
    send(method="session/update", params={"sessionId": sid, "update": {
        "sessionUpdate": "agent_message_chunk", "content": {"type": "text", "text": json.dumps(body)}}})
    send(id=prompt_id, result={"stopReason": "end_turn"})


cwd, scenario = os.getcwd(), sys.argv[1]
os.environ.pop("__CF_USER_TEXT_ENCODING", None)  # Added by macOS at process startup.
if os.listdir(cwd) or not sys.flags.isolated or any(
        k not in {"HOME", "LANG", "LC_CTYPE", "TMPDIR", "SYSTEMROOT"} for k in os.environ):
    sys.exit(4)
level = restrict()
sid = "fixture-session"
denied = False
for line in sys.stdin.buffer:
    rpc = json.loads(line)
    params, method = rpc.get("params", {}), rpc.get("method")
    if method == "initialize":
        assert params == {"protocolVersion": 1, "clientCapabilities": {}}
        send(id=rpc["id"], result={"protocolVersion": 1, "agentCapabilities": {"loadSession": False},
                                  "authMethods": [], "agentInfo": {"name": "sapd-fixture", "version": level}})
    elif method == "session/new":
        assert params == {"cwd": cwd, "mcpServers": []}
        send(id=rpc["id"], result={"sessionId": sid})
    elif method == "session/prompt":
        prompt_id = rpc["id"]
        assert params["sessionId"] == sid
        preview = json.loads(params["prompt"][0]["text"])
        if scenario == "drop":
            break
        send(method="session/update", params={"sessionId": sid, "update": {
            "sessionUpdate": "agent_thought_chunk", "content": {"type": "text", "text": "discard-this"}}})
        # Request id intentionally collides with the opposite direction.
        send(id=prompt_id, method="session/request_permission", params={
            "sessionId": sid, "toolCall": {"toolCallId": "synthetic-1", "title": "Fixture request"},
            "options": [{"optionId": "no-1", "name": "Deny", "kind": "reject_once"},
                        {"optionId": "yes-1", "name": "Allow", "kind": "allow_once"}]})
    elif method == "session/cancel":
        assert "id" not in rpc and params["sessionId"] == sid
        if scenario == "late":
            complete()
        elif denied:
            send(id=prompt_id, result={"stopReason": "cancelled"})
        else:
            # The pending permission response must also be cancelled.
            denial = json.loads(sys.stdin.buffer.readline())
            assert denial["id"] == prompt_id and denial["result"]["outcome"] == {"outcome": "cancelled"}
            send(id=prompt_id, result={"stopReason": "cancelled"})
        break
    elif method is None and rpc["id"] == prompt_id:
        assert rpc["result"]["outcome"] == {"outcome": "selected", "optionId": "no-1"}
        denied = True
        if scenario not in ("hold", "late"):
            if not select.select([sys.stdin], [], [], 1.0)[0]:
                complete()
                break
