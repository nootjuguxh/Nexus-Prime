"""Fail CI when documented version or test counts drift from the tree."""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def main() -> int:
    errors: list[str] = []
    version = read(ROOT / "VERSION").strip()
    cmake = read(ROOT / "CMakeLists.txt")
    tests_readme = read(ROOT / "tests" / "README.md")
    testing_doc = read(ROOT / "docs" / "TESTING.md")
    setup_doc = read(ROOT / "docs" / "V6_SETUP.md")

    if version != "6.0.0-dev":
        errors.append(f"VERSION is {version!r}, expected '6.0.0-dev'")

    if "NexusEngineV5" not in cmake and "NexusEngineV6" not in cmake:
        errors.append("CMakeLists.txt is missing the Nexus engine project name")

    ctest_targets = len(re.findall(r"^add_test\(", cmake, flags=re.M))
    if ctest_targets != 7:
        errors.append(f"CMakeLists.txt defines {ctest_targets} CTest targets, expected 7")

    for label, text in (
        ("tests/README.md", tests_readme),
        ("docs/TESTING.md", testing_doc),
        ("docs/V6_SETUP.md", setup_doc),
    ):
        if "7/7" not in text and "Seven CTest" not in text and "seven CTest" not in text:
            errors.append(f"{label} does not document the 7-target CTest suite")

    if version not in setup_doc:
        errors.append("docs/V6_SETUP.md does not mention the current VERSION")

    if errors:
        print("docs consistency failed:")
        for item in errors:
            print(f"  - {item}")
        return 1

    print(f"docs consistency ok: version {version}, {ctest_targets} CTest targets")
    return 0


if __name__ == "__main__":
    sys.exit(main())
