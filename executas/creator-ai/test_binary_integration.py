"""Exercise the packaged Executa binary through its real JSON-RPC/stdin protocol.

The harness acts as the Anna host: it answers sampling/createMessage requests with
deterministic fixtures, so CI needs no API key, paid model, or network access.
"""
import json
import queue
import subprocess
import sys
import threading
from pathlib import Path


TIMEOUT_SECONDS = 30


class PackagedTool:
    def __init__(self, binary):
        self.process = subprocess.Popen(
            [str(binary)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
        )
        self.lines = queue.Queue()

        def read_stdout():
            for line in self.process.stdout:
                self.lines.put(line)
            self.lines.put(None)

        self.reader = threading.Thread(target=read_stdout, daemon=True)
        self.reader.start()
        self.next_id = 200
        self.sampling_prompts = []

    def close(self):
        if self.process.poll() is None:
            self.process.stdin.close()
            try:
                self.process.wait(timeout=TIMEOUT_SECONDS)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait(timeout=5)
                raise AssertionError("Packaged tool did not exit after stdin EOF.")
        if self.process.returncode != 0:
            stderr = self.process.stderr.read()[-4000:]
            raise AssertionError(
                f"Packaged tool exited {self.process.returncode}: {stderr}"
            )

    def _sampling_fixture(self, prompt):
        self.sampling_prompts.append(prompt)
        if "question-style hook" in prompt:
            return "Curious about Handmade bags?"
        if "DRAFT TO REVIEW:" in prompt:
            return (
                "Maya started a small notebook to organize her ideas. "
                "She kept writing and reviewing her plans."
            )
        if "careful editor for Pocket Creator AI" in prompt:
            return (
                "Maya began with a notebook and organized her ideas. "
                "She reviewed her plans each day."
            )
        return (
            "Maya started a small notebook to organize her ideas. "
            "She wrote down a plan and reviewed it each day."
        )

    def rpc(self, method, params=None):
        self.next_id += 1
        request_id = self.next_id
        request = {
            "jsonrpc": "2.0",
            "id": request_id,
            "method": method,
            "params": params or {},
        }
        self.process.stdin.write(json.dumps(request) + "\n")
        self.process.stdin.flush()

        while True:
            try:
                line = self.lines.get(timeout=TIMEOUT_SECONDS)
            except queue.Empty as exc:
                raise AssertionError(
                    f"Timed out waiting for {method} response."
                ) from exc

            if line is None:
                raise AssertionError(
                    f"Packaged tool closed stdout before answering {method}."
                )

            try:
                message = json.loads(line)
            except json.JSONDecodeError as exc:
                raise AssertionError(
                    f"Tool emitted non-JSON stdout: {line!r}"
                ) from exc

            if message.get("method") == "sampling/createMessage":
                prompt = (
                    message.get("params", {})
                    .get("messages", [{}])[0]
                    .get("content", {})
                    .get("text", "")
                )
                answer = self._sampling_fixture(prompt)
                sampling_response = {
                    "jsonrpc": "2.0",
                    "id": message.get("id"),
                    "result": {
                        "content": {"type": "text", "text": answer}
                    },
                }
                self.process.stdin.write(json.dumps(sampling_response) + "\n")
                self.process.stdin.flush()
                continue

            if message.get("id") != request_id:
                raise AssertionError(
                    f"Unexpected JSON-RPC response ID: {message.get('id')!r}"
                )
            if "error" in message:
                raise AssertionError(
                    f"{method} returned RPC error: {message['error']}"
                )
            if "result" not in message:
                raise AssertionError(f"{method} response has no result.")
            return message["result"]


def assert_success(result, label):
    if not isinstance(result, dict) or result.get("success") is not True:
        raise AssertionError(f"{label} did not return success: {result!r}")
    if not isinstance(result.get("data"), dict):
        raise AssertionError(f"{label} returned no data object.")
    return result["data"]


def main():
    if len(sys.argv) != 2:
        raise SystemExit(
            "Usage: python test_binary_integration.py /path/to/packaged-binary"
        )

    binary = Path(sys.argv[1]).resolve()
    if not binary.is_file():
        raise SystemExit(f"Packaged executable not found: {binary}")

    tool = PackagedTool(binary)
    try:
        ping = assert_success(
            tool.rpc("invoke", {"tool": "ping", "arguments": {}}),
            "ping",
        )
        if ping.get("data", {}).get("pong") is not True:
            raise AssertionError(f"Unexpected ping response: {ping!r}")
        print("PASS: packaged ping invocation")

        promo_business = "Available in black and brown."
        promo = assert_success(
            tool.rpc("invoke", {
                "tool": "generate",
                "arguments": {
                    "topic": "Handmade bags",
                    "kind": "promo",
                    "tone": "friendly",
                    "business": promo_business,
                    "platform": "general",
                },
            }),
            "promotional generate",
        )
        promo_text = promo.get("data", {}).get("content", "")
        if promo.get("data", {}).get("provider") != "anna-llm":
            raise AssertionError("Promotional generation provider is incorrect.")
        if promo_business not in promo_text:
            raise AssertionError("Promotional generation lost supplied business facts.")
        if "Curious about Handmade bags?" not in promo_text:
            raise AssertionError("Promotional generation did not validate/use the hook.")
        if "#HandmadeBags" not in promo_text:
            raise AssertionError("Promotional generation omitted topic-derived hashtags.")
        print("PASS: packaged promotional generate with deterministic sampling")

        story = assert_success(
            tool.rpc("invoke", {
                "tool": "generate",
                "arguments": {
                    "topic": "Planning a creative project",
                    "kind": "story",
                    "tone": "clear",
                },
            }),
            "story generate",
        )
        if story.get("data", {}).get("provider") != "anna-llm":
            raise AssertionError("Story generation provider is incorrect.")
        if "Maya" not in story.get("data", {}).get("content", ""):
            raise AssertionError("Story generation returned no fixture content.")
        print("PASS: packaged non-promotional generate (initial + review sampling)")

        refined_story = assert_success(
            tool.rpc("invoke", {
                "tool": "refine",
                "arguments": {
                    "content": story["data"]["content"],
                    "action": "clarity",
                    "topic": "Planning a creative project",
                    "kind": "story",
                    "tone": "clear",
                },
            }),
            "story refine",
        )
        if refined_story.get("provider") != "anna-llm":
            raise AssertionError("Non-promotional refinement did not use Anna sampling.")
        if "reviewed her plans" not in refined_story.get("content", ""):
            raise AssertionError("Non-promotional refinement fixture was not applied.")
        print("PASS: packaged non-promotional refine with deterministic sampling")

        refined_promo = assert_success(
            tool.rpc("invoke", {
                "tool": "refine",
                "arguments": {
                    "content": (
                        "**Curious about Handmade bags?**\n\n"
                        + promo_business
                        + "\n\nHashtags:\n#HandmadeBags #Handmade #Bags"
                    ),
                    "action": "clarity",
                    "topic": "Handmade bags",
                    "kind": "promo",
                    "business": promo_business,
                },
            }),
            "promotional refine",
        )
        refined_promo_text = refined_promo.get("content", "")
        if refined_promo.get("provider") != "safe-local-refinement":
            raise AssertionError("Promotional refinement did not use the safe local path.")
        if promo_business not in refined_promo_text:
            raise AssertionError("Promotional refinement lost supplied business facts.")
        if "#HandmadeBags" not in refined_promo_text:
            raise AssertionError("Promotional refinement lost its existing hashtags.")
        if len(tool.sampling_prompts) != 4:
            raise AssertionError(
                "Unexpected model-sampling calls; promotional refine must not call "
                f"the model. Observed {len(tool.sampling_prompts)}."
            )
        print("PASS: packaged promotional refine stays on safe local path")
        print("PASS: model sampling was handled by the test host; no external API used")
    finally:
        tool.close()


if __name__ == "__main__":
    main()
