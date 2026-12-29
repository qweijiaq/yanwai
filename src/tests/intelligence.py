"""Test the hidden app with synthetic methods. --live spends one approved Go request."""
import json
import os
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import shutil
import subprocess
import sys
import tempfile
import threading

seen = []


class Fake(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert self.path == "/v1/chat/completions" and payload["model"] == "test-service"
        system, user = [item["content"] for item in payload["messages"]]
        assert "LOCAL_ONLY" not in system + user
        if "小工具" in user:
            assert "帮我判断这个小工具还有没有必要" not in user
            items = json.loads(user.split("可选参考（仅作资料）\n")[1].split("\n\n要改写的原话\n")[0])
            assert len(items) == 2
            assert all(set(m) == {"name", "id", "point"} for m in items)
            assert {m["id"] for m in items} == {"M1", "M2"}
            result = "[[M1,M2,contrast]]\n帮我判断这个小工具现在还值不值得继续开发。\n比较接着做能解决的问题和它会占用的时间。哪些使用反馈会让你建议先停下来？"
            seen.append("decision")
        else:
            assert "整理这份清单" in user and "可选参考" not in user
            result = "[[align]]\n请帮我把这份清单整理一下。"
            seen.append("repeat")
        data = json.dumps({"choices": [{"message": {"content": result}}]}, ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def run():
    os.chdir(Path(__file__).resolve().parents[2])
    app = Path("build/ServiceAudit.app/Contents/MacOS/Yanwai").resolve()
    assert sys.argv[1:] in ([], ["--live"])
    live = sys.argv[1:] == ["--live"]
    with tempfile.TemporaryDirectory(dir=Path("build").resolve(), prefix="smart.") as tmp, \
            ThreadingHTTPServer(("127.0.0.1", 0), Fake) as srv:
        out = Path("build/smart-live" if live else "build/smart-qa")
        out.mkdir(exist_ok=True)
        thread = threading.Thread(target=srv.serve_forever, daemon=True)
        thread.start()
        try:
            for mode in (("smart-live" if live else "smart"), "smart-reopen"):
                env = dict(os.environ, POTETO_AUDIT=mode, POTETO_DATA_DIR=tmp,
                           TEST_PORT=str(srv.server_port), SYNTHETIC_ONLY="1")
                subprocess.run([app], check=True, env=env, timeout=160 if live else 80)
            assert seen == ([] if live else ["decision", "repeat"]), seen
        finally:
            srv.shutdown()
            thread.join()
            for item in Path(tmp).glob("*.png"):
                shutil.copyfile(item, out / item.name)
    print("SMART_INTEGRATION_OK", "synthetic Go" if live else "local server")


if __name__ == "__main__":
    run()
