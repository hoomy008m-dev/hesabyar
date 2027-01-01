#!/usr/bin/env python3
"""Static inventory of Hesabyar industry profiles, modules, UI wiring and tests.

This is an audit aid, not a production-readiness certification. Run:
  python3 scripts/audit-industry-panels.py
  python3 scripts/audit-industry-panels.py --json
"""
from __future__ import annotations
import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROFILE_FILE = ROOT / "industry-profile.js"
WORKSPACE_FILE = ROOT / "industry-workspaces.js"
HTML_FILE = ROOT / "index.html"

MODULES = {
    "restaurant": ["cafe-core.js", "cafe-pos.js", "cafe-checkout.js", "restaurant-core.js", "restaurant-ops.js", "restaurant-escpos.js"],
    "retail": ["retail-shifts.js", "apparel-variants.js"],
    "manufacturing": ["production-planning.js"],
    "services": ["service-workorders.js", "contracting-progress.js"],
    "clinic": ["clinic-appointments.js"],
    "education": ["education-tuition.js"],
    "apparel": ["apparel-variants.js"],
    "watch": [], "mobile": [], "supermarket": [], "autoparts": [],
    "general": ["app-core.js", "financial-reports.js", "financial-posting.js"],
}
TEST_HINTS = {
    "restaurant": ["restaurant", "cafe"],
    "retail": ["retail", "apparel"],
    "manufacturing": ["production"],
    "services": ["service", "contracting"],
    "clinic": ["clinic"],
    "education": ["education"],
    "apparel": ["apparel"],
    "watch": [], "mobile": [], "supermarket": [], "autoparts": [],
    "general": ["financial", "tenant", "workspace"],
}

def read(path: Path) -> str:
    return path.read_text(encoding="utf-8") if path.exists() else ""

def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", action="store_true", help="emit machine-readable JSON")
    args = parser.parse_args()
    profile_src, workspace_src, html_src = map(read, (PROFILE_FILE, WORKSPACE_FILE, HTML_FILE))
    profile_match = re.search(r"const\s+PROFILES\s*=\s*\[([^]]*)\]", profile_src, re.S)
    profiles = re.findall(r"['\"]([a-z_]+)['\"]", profile_match.group(1)) if profile_match else []
    workspace_match = re.search(r"const\s+WORKSPACES\s*=\s*Object\.freeze\(\{(.*?)\n\s*\}\);", workspace_src, re.S)
    workspaces = re.findall(r"^\s*([a-z_]+)\s*:", workspace_match.group(1), re.M) if workspace_match else []
    scripts = set(re.findall(r'<script[^>]+src=["\']([^"\']+)', html_src))
    test_files = [p.name for p in (ROOT / "tests").glob("*.test.cjs")] + [p.name for p in (ROOT / "tests" / "e2e").glob("*.spec.cjs") if p.parent.exists()]
    rows = []
    for industry in profiles:
        modules = MODULES.get(industry, [])
        wired = [m for m in modules if m in scripts]
        test_tokens = TEST_HINTS.get(industry, [])
        matching_tests = [name for name in test_files if any(t in name.lower() for t in test_tokens)]
        rows.append({
            "industry": industry,
            "profile_exists": True,
            "workspace_tab_config_exists": industry in workspaces,
            "modules_expected": modules,
            "modules_script_wired": wired,
            "module_wiring_complete_by_inventory": len(wired) == len(modules),
            "matching_test_files": matching_tests,
            "dedicated_shell_verified": False,
            "tenant_isolation_verified_per_industry": False,
            "note": "Static file-name evidence only; inspect routes, runtime wiring, RLS and E2E behavior before claiming readiness."
        })
    report = {
        "scope": "static repository inventory; not a readiness certification",
        "profile_count": len(profiles),
        "workspace_config_count": len(workspaces),
        "industries": rows,
        "limitations": [
            "A script tag does not prove the feature is reachable or complete.",
            "A matching test filename does not prove coverage passes.",
            "Dedicated shells and tenant isolation require runtime and database tests."
        ]
    }
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print("Hesabyar industry inventory (static evidence only)")
        print(f"Profiles: {len(profiles)} | workspace tab configs: {len(workspaces)}")
        for row in rows:
            print(f"- {row['industry']}: modules {len(row['modules_script_wired'])}/{len(row['modules_expected'])} wired; "
                  f"workspace tabs={'yes' if row['workspace_tab_config_exists'] else 'no'}; "
                  f"matching tests={len(row['matching_test_files'])}; dedicated shell=UNVERIFIED; tenant isolation=UNVERIFIED")
        print("WARNING: this report does not certify production readiness.")

if __name__ == "__main__":
    main()
