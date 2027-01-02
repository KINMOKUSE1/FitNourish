"""Publish bounded CI failure summaries using only the stdlib."""

import json
import os
import sys
from pathlib import Path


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


def main() -> None:
    if sys.argv[1] == "summary":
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
        raise SystemExit("Use summary")


if __name__ == "__main__":
    main()
