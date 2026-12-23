"""One-off: swap getRequestMetadata for buildAuditMetadata at audit call sites."""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "src" / "app" / "api"

IMPORT_OLD = re.compile(
    r"import\s*\{([^}]*)\}\s*from\s*[\"']@/lib/audit[\"'];", re.M
)


def patch_imports(content: str) -> str:
    def repl(m: re.Match[str]) -> str:
        items = [x.strip() for x in m.group(1).split(",") if x.strip()]
        if "getRequestMetadata" not in items:
            return m.group(0)
        items = [i for i in items if i != "getRequestMetadata"]
        for need in ("buildAuditMetadata", "tenantAuditContext"):
            if need not in items:
                items.append(need)
        return f'import {{ {", ".join(items)} }} from "@/lib/audit";'

    return IMPORT_OLD.sub(repl, content)


def patch_calls(content: str) -> str:
    content = content.replace(
        "const metadata = getRequestMetadata(request);",
        "const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));",
    )
    # rawMetadata patterns -> metadata with branch
    content = re.sub(
        r"const rawMetadata = getRequestMetadata\(request\);\s*"
        r"const metadata = \{\s*"
        r"ipAddress: rawMetadata\.ipAddress \?\? undefined,\s*"
        r"userAgent: rawMetadata\.userAgent \?\? undefined,\s*"
        r"\};",
        "const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));",
        content,
        flags=re.M,
    )
    return content


def main() -> None:
    for path in ROOT.rglob("*.ts"):
        text = path.read_text(encoding="utf-8")
        if "getRequestMetadata" not in text:
            continue
        updated = patch_calls(patch_imports(text))
        if updated != text:
            path.write_text(updated, encoding="utf-8")
            print(path.relative_to(ROOT.parents[1]))


if __name__ == "__main__":
    main()