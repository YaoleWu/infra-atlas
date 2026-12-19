"""The staged gitlinks are the single source of truth for course versions."""
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SYSTEM = "aisystem-docs"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def sources():
    result = {}
    for name in ("InfraTech", "AIInfra", SYSTEM, "ai-infra-hpc"):
        path = f"sources/{name}"
        mode, rev, _, _ = git("ls-files", "--stage", "--", path).split()
        url = git("config", "-f", ".gitmodules", f"submodule.{path}.url")
        match = re.fullmatch(r"https://github\.com/([\w.-]+/[\w.-]+)\.git", url)
        if mode != "160000" or not match:
            raise ValueError(f"Expected a GitHub submodule at {path}")
        result[name] = {"repo": match[1], "rev": rev, "prefix": "_sources/" if name == SYSTEM else ""}
    return result
