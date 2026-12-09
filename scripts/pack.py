"""Build browser-specific unpacked extensions and ZIPs from one source."""
from argparse import ArgumentParser
from pathlib import Path
import json
import shutil
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent.parent
source = root / "extension"
parser = ArgumentParser()
parser.add_argument("--browser", choices=["chrome", "firefox", "all"], default="all")
args = parser.parse_args()

for browser in (["chrome", "firefox"] if args.browser == "all" else [args.browser]):
    manifest = json.loads((source / "manifest.json").read_text())
    if browser == "firefox":
        manifest["background"] = {"scripts": ["background.js"]}
        manifest["browser_specific_settings"] = {
            "gecko": {
                "id": "chatgpt-sweep@jonathan-is-working.github.io",
                "strict_min_version": "140.0",
                "data_collection_permissions": {"required": ["none"]},
            }
        }
    destination = root / "dist" / browser
    if destination.exists():
        shutil.rmtree(destination)
    destination.mkdir(parents=True, exist_ok=True)
    files = [file for file in sorted(source.rglob("*")) if file.is_file()]
    for file in files:
        target = destination / file.relative_to(source)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(file, target)
    (destination / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    shutil.copyfile(root / "README.md", destination / "README.md")
    required = [file for entry in manifest["content_scripts"] for file in entry["js"]]
    required += manifest["background"].get("scripts", [])
    if "service_worker" in manifest["background"]:
        required.append(manifest["background"]["service_worker"])
    required += list(manifest["icons"].values())
    assert all((destination / file).is_file() for file in required)
    archive = root / ("chatgpt-sweep-firefox.zip" if browser == "firefox" else "chatgpt-sweep.zip")
    with ZipFile(archive, "w", ZIP_DEFLATED) as output:
        for file in files:
            relative = file.relative_to(source)
            output.write(destination / relative, relative)
        output.write(destination / "README.md", "README.md")
    print(f"{archive} ({archive.stat().st_size:,} bytes) - dir: {destination}")
