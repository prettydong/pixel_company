import argparse
import os
import subprocess
import sys
import time

import uvicorn

from app.config import get_settings


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run the local multi-agent console.")
    parser.add_argument(
        "--mode",
        choices=("single", "api", "web", "dev"),
        default="single",
        help="Run bundled app, API only, web dev server only, or both dev servers.",
    )
    parser.add_argument("--host", default=None, help="Host for the local server.")
    parser.add_argument("--port", type=int, default=None, help="Port for the local server.")
    parser.add_argument("--web-host", default="127.0.0.1", help="Host for the frontend dev server.")
    parser.add_argument("--web-port", type=int, default=3000, help="Port for the frontend dev server.")
    parser.add_argument("--api-base", default=None, help="API base URL for the frontend dev server.")
    parser.add_argument(
        "--reload",
        action="store_true",
        help="Enable uvicorn reload mode for single/api/web modes.",
    )
    parser.add_argument(
        "--mock",
        action="store_true",
        help="Force mock runner mode for local UI testing.",
    )
    parser.add_argument(
        "--real",
        action="store_true",
        help="Force CrewAI runner mode.",
    )
    return parser.parse_args()


def build_uvicorn_command(app_path: str, host: str, port: int, *, reload: bool) -> list[str]:
    command = [
        sys.executable,
        "-m",
        "uvicorn",
        app_path,
        "--host",
        host,
        "--port",
        str(port),
        "--log-level",
        "info",
    ]
    if reload:
        command.append("--reload")
    return command


def run_dev_servers(args: argparse.Namespace, settings) -> None:
    api_host = args.host or settings.host
    api_port = args.port or settings.port
    web_host = args.web_host
    web_port = args.web_port
    api_base = args.api_base or f"http://127.0.0.1:{api_port}"

    base_env = os.environ.copy()
    base_env["WEB_DEV_API_BASE"] = api_base
    base_env["WEB_DEV_URL"] = f"http://{web_host}:{web_port}"

    # The web dev server already injects a file watcher for frontend hot reload.
    # Running both dev servers behind uvicorn --reload has been unstable here and can
    # leave the ports half-alive but non-responsive. Keep dev mode lean and stable.
    api_command = build_uvicorn_command("app.api_server:app", api_host, api_port, reload=False)
    web_command = build_uvicorn_command("app.web_dev_server:app", web_host, web_port, reload=False)

    api_process = subprocess.Popen(api_command, env=base_env)
    web_process = subprocess.Popen(web_command, env=base_env)

    print(f"API server: {api_base}")
    print(f"Web dev server: http://{web_host}:{web_port}")

    processes = [api_process, web_process]

    try:
        while True:
            for process in processes:
                exit_code = process.poll()
                if exit_code is not None:
                    raise SystemExit(exit_code)
            time.sleep(0.5)
    except KeyboardInterrupt:
        for process in processes:
            if process.poll() is None:
                process.terminate()
        for process in processes:
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
        raise SystemExit(0) from None


def run_single_server(app_path: str, host: str, port: int, *, reload: bool) -> None:
    uvicorn.run(
        app_path,
        host=host,
        port=port,
        reload=reload,
        log_level="info",
    )


def main() -> None:
    args = parse_args()

    if args.mock and args.real:
        raise SystemExit("Choose either --mock or --real, not both.")

    if args.mock:
        os.environ["USE_MOCK_RUNNER"] = "true"
    elif args.real:
        os.environ["USE_MOCK_RUNNER"] = "false"

    settings = get_settings()

    if args.mode == "dev":
        run_dev_servers(args, settings)
        return

    if args.mode == "api":
        run_single_server(
            "app.api_server:app",
            args.host or settings.host,
            args.port or settings.port,
            reload=args.reload,
        )
        return

    if args.mode == "web":
        os.environ["WEB_DEV_API_BASE"] = args.api_base or f"http://127.0.0.1:{settings.port}"
        run_single_server(
            "app.web_dev_server:app",
            args.host or args.web_host,
            args.port or args.web_port,
            reload=args.reload,
        )
        return

    run_single_server(
        "app.server:app",
        args.host or settings.host,
        args.port or settings.port,
        reload=args.reload,
    )


if __name__ == "__main__":
    main()
