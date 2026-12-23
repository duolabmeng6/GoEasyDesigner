"""Stage verified desktop assets. Never publish a release or replace an asset."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from zipfile import ZipFile

REPO = os.environ["GITHUB_REPOSITORY"]
PLATFORMS = {
    "Windows-X64": "win32-x64",
    "macOS-ARM64": "darwin-arm64",
    "macOS-X64": "darwin-x64",
    "Linux-X64": "linux-x64",
}


def api(path):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{path}"]))


def digest(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def packages(run, draft):
    if not draft["draft"] or draft["target_commitish"] != run["head_sha"]:
        raise ValueError("Draft must target the exact build SHA")
    if (run["conclusion"] != "success" or run["event"] not in ("workflow_dispatch", "push")
            or run["head_repository"]["full_name"] != REPO):
        raise ValueError("Expected a successful build from this repository")
    tag = draft["tag_name"]
    workflow = run["head_branch"], run["path"]
    if workflow == ("main", ".github/workflows/debug.yml") and re.fullmatch(r"v\d+\.\d+\.\d+", tag):
        return {
            "Windows": ["GoEasyDesigner.exe"],
            "macOS": ["GoEasyDesigner_MacOS.zip", f"GoEasyDesigner-{tag}.dmg"],
            "Linux": ["GoEasyDesigner-linux-amd64.tar.gz"],
        }
    if (workflow == ("ElectronDesigner", ".github/workflows/electron-desktop.yml")
            and re.fullmatch(r"electron-v\d+\.\d+\.\d+", tag)):
        return {
            "ElectronDesigner-" + key: [
                f"{product}-{suffix}.zip" for product in ("ElectronDesigner", "HelloWindow", "OnePageLedger")
            ] for key, suffix in PLATFORMS.items()
        }
    raise ValueError("Build branch, workflow and release tag do not match")


def collect(artifact, files, folder):
    archive = folder / "artifact.zip"
    path = f"repos/{REPO}/actions/artifacts/{artifact['id']}/zip"
    with archive.open("wb") as output:
        subprocess.run(["gh", "api", path], stdout=output, check=True)
    if "sha256:" + digest(archive) != artifact["digest"]:
        raise ValueError(f"Unexpected artifact checksum for {artifact['name']}")
    # Copy only expected filenames, never execute artifacts or use archive paths.
    with ZipFile(archive) as bundle:
        for name in files:
            if bundle.namelist().count(name) != 1 or not bundle.getinfo(name).file_size:
                raise ValueError(f"Missing, duplicate or empty asset: {name}")
            with bundle.open(name) as source, (folder / name).open("xb") as output:
                shutil.copyfileobj(source, output)
            print("Verified", name, flush=True)
    archive.unlink()


def main():
    run_id = os.environ["BUILD_RUN"]
    draft_id = os.environ["DRAFT_ID"]
    if not re.fullmatch("[0-9]+", run_id) or not re.fullmatch("[0-9]+", draft_id):
        raise ValueError("Expected numeric run and draft IDs")
    run = api(f"actions/runs/{run_id}")
    release_path = f"releases/{draft_id}"
    draft = api(release_path)
    expected = packages(run, draft)
    artifacts = api(f"actions/runs/{run_id}/artifacts?per_page=100")["artifacts"]
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        for name, filenames in expected.items():
            artifact, = [a for a in artifacts if a["name"] == name and not a["expired"]]
            collect(artifact, filenames, folder)
        sums = {p.name: digest(p) for p in sorted(folder.iterdir())}
        manifest = folder / "SHA256SUMS.txt"
        manifest.write_text("".join(f"{value}  {name}\n" for name, value in sums.items()), encoding="ascii")
        sums[manifest.name] = digest(manifest)

        def assets():
            current = api(release_path)
            if not current["draft"] or current["tag_name"] != draft["tag_name"] or current["target_commitish"] != run["head_sha"]:
                raise ValueError("Draft changed while staging")
            return {a["name"]: a["digest"] for a in current["assets"] if a["state"] == "uploaded"}

        present = assets()
        wanted = {name: "sha256:" + value for name, value in sums.items()}
        if not present.items() <= wanted.items():
            raise ValueError("Refusing to replace existing assets")
        for name in sums:
            if name not in present:
                print("Attaching", name, flush=True)
                subprocess.run(["gh", "release", "upload", draft["tag_name"], str(folder / name),
                                "--repo", REPO], check=True)
        if assets() != wanted:
            raise ValueError("Uploaded assets do not match checksums")
        print("Verified draft", draft_id, "with", len(wanted), "assets")


if __name__ == "__main__":
    main()
