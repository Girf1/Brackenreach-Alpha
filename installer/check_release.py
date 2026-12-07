"""Check Brackenreach source and build artifacts for accidental private data."""

import argparse
import ipaddress
import os
from pathlib import Path
import re
import stat
import struct


ROOT = Path(__file__).resolve().parents[1]
LOCAL_DIRS = {
    ".agents", ".aws", ".codex", ".git", ".runtime", ".venv", "__pycache__", "data",
}
TEXT_EXTENSIONS = {
    ".cmd", ".css", ".html", ".iss", ".js", ".json", ".md", ".ps1", ".py",
    ".toml", ".txt", ".yaml", ".yml",
}
TEXT_NAMES = {".gitattributes", ".gitignore", "license", "notice"}
STUDIO_SOURCE = {"graphics/unreal/BrackenreachStudio.uproject", "graphics/unreal/Config/DefaultEngine.ini"}
STUDIO_GENERATED = {"binaries", "content/brackenreachstudio", "deriveddatacache", "intermediate", "saved"}
PRIVATE_EXTENSIONS = {
    ".db", ".db-shm", ".db-wal", ".gguf", ".key", ".log", ".pem", ".pfx",
    ".pyc", ".sqlite", ".sqlite3", ".sqlite3-shm", ".sqlite3-wal",
}
PATTERNS = {
    "personal filesystem path": re.compile(
        r"[A-Z]:[\\/]+(?:Users|Documents and Settings)[\\/]+[^\s\"'<>]+|"
        r"(?<!\w)/(?:home|Users)/[^\s/\"'<>]+",
        re.IGNORECASE,
    ),
    "email address": re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
    "Windows device name": re.compile(r"\b(?:DESKTOP|LAPTOP)-[A-Z0-9]{5,15}\b", re.IGNORECASE),
    "hardware address": re.compile(r"\b(?:[A-F0-9]{2}[:-]){5}[A-F0-9]{2}\b", re.IGNORECASE),
    "credential-shaped text": re.compile(
        r"(?:-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|"
        r"gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|"
        r"(?:AKIA|ASIA)[A-Z0-9]{16}|sk-(?:proj-)?[A-Za-z0-9_-]{30,}|"
        r"(?i:Bearer) [A-Za-z0-9._-]{24,})"
    ),
}
IPV4 = re.compile(r"(?<![\w.])(?:[0-9]{1,3}\.){3}[0-9]{1,3}(?![\w.])")
IPV6 = re.compile(r"(?<![\w:.])(?:[0-9A-Fa-f]{0,4}:){2,}[0-9A-Fa-f:.%]+(?![\w:.])")
DOCUMENTATION_NETWORKS = tuple(ipaddress.ip_network(network) for network in (
    "192.0.2.0/24", "198.51.100.0/24", "203.0.113.0/24", "2001:db8::/32",
))
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
PNG_VISUAL_CHUNKS = {
    b"IHDR", b"PLTE", b"IDAT", b"IEND", b"tRNS", b"cHRM", b"gAMA", b"sBIT",
    b"sRGB", b"bKGD", b"pHYs",
}


def machine_patterns():
    names = [os.environ.get(key, "") for key in ("USERNAME", "COMPUTERNAME")]
    paths = [os.environ.get("USERPROFILE", ""), str(ROOT)]
    patterns = [rf"\b{re.escape(name)}\b" for name in names if len(name) >= 4]
    patterns += [re.escape(path) for path in paths if path]
    patterns += [re.escape(path.replace("\\", "/")) for path in paths if "\\" in path]
    return re.compile("|".join(patterns), re.IGNORECASE)


def text_findings(value, machine):
    for kind, pattern in PATTERNS.items():
        if pattern.search(value):
            yield kind
    if machine.search(value):
        yield "local machine identifier"
    for pattern in (IPV4, IPV6):
        for match in pattern.finditer(value):
            try:
                address = ipaddress.ip_address(match.group())
            except ValueError:
                continue
            if not (address.is_loopback or any(address in network for network in DOCUMENTATION_NETWORKS)):
                yield "non-loopback IP address"
                return


def is_link(path):
    attributes = getattr(path.lstat(), "st_file_attributes", 0)
    return path.is_symlink() or bool(attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT)


def png_findings(blob, machine):
    if not blob.startswith(PNG_SIGNATURE):
        yield "invalid PNG signature"
        return
    offset = len(PNG_SIGNATURE)
    while offset + 12 <= len(blob):
        size, kind = struct.unpack_from(">I4s", blob, offset)
        end = offset + 12 + size
        if end > len(blob):
            break
        if kind == b"caBX":
            # Preserve the artwork's signed content credentials. Inspect their readable metadata.
            credential = blob[offset + 8:end - 4].decode("utf-8", errors="replace")
            yield from text_findings(credential, machine)
        elif kind not in PNG_VISUAL_CHUNKS:
            yield "unreviewed PNG metadata chunk"
        if kind == b"IEND":
            if size == 0 and end == len(blob):
                return
            break
        offset = end
    yield "invalid PNG ending or trailing content"


def private_name(name):
    lower = name.lower()
    return (lower in LOCAL_DIRS or lower == ".env" or lower.startswith(".env.") or
            Path(lower).suffix in PRIVATE_EXTENSIONS)


def check_tree(root, machine, strict):
    findings = []
    count = 0
    for directory, subdirs, names in os.walk(root):
        folder = Path(directory)
        for name in subdirs[:]:
            path = folder / name
            studio_dir = path.relative_to(root).as_posix().lower()
            if is_link(path):
                subdirs.remove(name)
                findings.append((path, "linked directory"))
            elif name.lower() in LOCAL_DIRS or any(studio_dir == "graphics/unreal/" + d for d in STUDIO_GENERATED):
                subdirs.remove(name)
                if strict:
                    findings.append((path, "local-only directory"))
            elif any(text_findings(name, machine)):
                findings.append((path, "private-looking directory name"))
        for name in names:
            path = folder / name
            count += 1
            if any(text_findings(name, machine)):
                findings.append((path, "private-looking filename"))
            if is_link(path):
                problems = ["linked file"]
            elif private_name(name):
                problems = ["private or generated file"]
            elif path.suffix.lower() == ".png":
                problems = png_findings(path.read_bytes(), machine)
            elif (path.suffix.lower() in TEXT_EXTENSIONS or name.lower() in TEXT_NAMES
                  or path.relative_to(root).as_posix() in STUDIO_SOURCE):
                try:
                    problems = list(text_findings(path.read_text(encoding="utf-8-sig"), machine))
                except UnicodeError:
                    problems = ["source is not UTF-8 text"]
            else:
                problems = ["unreviewed file type"]
            findings.extend((path, problem) for problem in set(problems))
    return count, findings


def installer_findings(path, machine):
    data = path.read_bytes()
    if not data.startswith(b"MZ"):
        yield "installer is not a Windows executable"
    # Check readable checkout details and credential strings in the executable.
    for encoding, offset in (("latin-1", 0), ("utf-16le", 0), ("utf-16le", 1)):
        text = data[offset:].decode(encoding, errors="replace")
        for kind, pattern in PATTERNS.items():
            if kind != "email address" and pattern.search(text):
                yield kind
        if machine.search(text):
            yield "local machine identifier"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tree", type=Path, default=ROOT, help="Source or staged source to check.")
    parser.add_argument("--strict-tree", action="store_true", help="Reject local-only folders in clean copies.")
    parser.add_argument("--installer", type=Path, help="Also check readable content in a built installer.")
    args = parser.parse_args()
    tree = args.tree.resolve()
    if not tree.is_dir():
        parser.error("The source tree must be a directory.")
    machine = machine_patterns()
    try:
        count, issues = check_tree(tree, machine, args.strict_tree)
        if args.installer:
            issues += [(args.installer, problem) for problem in set(installer_findings(args.installer, machine))]
    except OSError:
        print("Release check failed while reading a file. Verify that the candidate files are accessible.")
        return 1
    if count == 0:
        print("Release check failed because the source tree is empty.")
        return 1
    if issues:
        for path, reason in sorted(issues):
            label = str(path.relative_to(tree)) if path.is_relative_to(tree) else path.name
            if any(text_findings(label, machine)):
                label = "[filename withheld]"
            print(f"{label} | {reason}")
        return 1
    artifact = " and readable installer content" if args.installer else ""
    print(f"Release check passed for {count} files{artifact}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
