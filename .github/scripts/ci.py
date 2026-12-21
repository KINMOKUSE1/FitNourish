"""Select CI jobs and publish bounded failure summaries using only the stdlib."""

import json
import os
import subprocess
import sys
from pathlib import Path


def select_checks(paths: list[str]) -> dict[str, bool]:
    paths = [path for path in paths if not path.endswith(".md")]
    shared = any(
        path.startswith(".github/")
        or path in {".editorconfig", ".pre-commit-config.yaml"}
        for path in paths
    )
    backend = shared or any(path.startswith("backend/") for path in paths)
    frontend = backend or any(path.startswith("frontend/") for path in paths)
    e2e = frontend or any(path.startswith("e2e/") for path in paths)
    return {"backend": backend, "frontend": frontend, "e2e": e2e}


def render_summary(steps: dict, logs: dict[str, str]) -> str:
    lines = ["## Check results", "", "| Check | Outcome |", "| --- | --- |"]
    for name, result in steps.items():
        lines.append(f"| {name} | {result['outcome']} |")
    for name, result in steps.items():
        if result["outcome"] != "failure":
            continue
        tail = "\n".join(
            logs.get(name, "See the failed step for setup errors.").splitlines()[-40:]
        )
        tail = tail[-4000:].replace("```", "'''")
        lines.extend(["", f"### Failed: {name}", "", "```text", tail, "```"])
    lines.extend(
        [
            "",
            "Read this summary first. Download artifacts or inspect the failed "
            "step only when needed.",
            "",
        ]
    )
    return "\n".join(lines)


def changed_checks() -> dict[str, bool]:
    event = json.loads(
        Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8")
    )
    event_name = os.environ["GITHUB_EVENT_NAME"]
    if (
        event_name == "workflow_dispatch"
        or os.environ["GITHUB_REF"] == "refs/heads/Reconstruct"
    ):
        return dict.fromkeys(("backend", "frontend", "e2e"), True)
    try:
        if event_name == "pull_request":
            base = event["pull_request"]["base"]["sha"]
        else:
            # Compare the entire feature branch, not just the latest push. A
            # canceled earlier run may not have checked its changed modules.
            base = subprocess.check_output(
                ["git", "merge-base", "HEAD", "origin/Reconstruct"], text=True
            ).strip()
        paths = (
            subprocess.check_output(
                ["git", "diff", "--name-only", "--no-renames", "-z", base, "HEAD"]
            )
            .decode("utf-8")
            .strip("\0")
            .split("\0")
        )
        return select_checks(paths)
    except subprocess.CalledProcessError:
        print("Base unavailable; running all checks.", file=sys.stderr)
        return dict.fromkeys(("backend", "frontend", "e2e"), True)


def main() -> None:
    if sys.argv[1] == "changes":
        checks = changed_checks()
        with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as output:
            output.writelines(
                f"{name}={str(enabled).lower()}\n" for name, enabled in checks.items()
            )
        print(json.dumps(checks))
    elif sys.argv[1] == "summary":
        steps = json.loads(os.environ["CI_STEPS_JSON"])
        logs = {}
        for name in steps:
            log = Path("ci-results") / f"{name}.log"
            if log.exists():
                with log.open("rb") as source:
                    source.seek(max(0, log.stat().st_size - 16000))
                    logs[name] = source.read().decode("utf-8", errors="replace")
        with Path(os.environ["GITHUB_STEP_SUMMARY"]).open(
            "a", encoding="utf-8"
        ) as output:
            output.write(render_summary(steps, logs))
    else:
        raise SystemExit("Use changes or summary")


if __name__ == "__main__":
    main()
