"""CLI entrypoint for the evaluation harness."""

import argparse
import json
import sys
from pathlib import Path

from assistant.config import get_runs_dir
from harness.runner import compare_versions, run_suite


def main() -> int:
    parser = argparse.ArgumentParser(prog="harness", description="AI Assistant Evaluation Harness")
    sub = parser.add_subparsers(dest="cmd", required=True)

    run_p = sub.add_parser("run", help="Run an evaluation suite against an assistant version")
    run_p.add_argument("--suite", default="core", help="Suite name under harness/suites/")
    run_p.add_argument("--version", default="v2", help="Assistant version from config.yaml")
    run_p.add_argument("--threshold", type=float, default=85.0, help="Minimum pass rate %%")
    run_p.add_argument("--baseline", default=None, help="Optional baseline version to check <=3pt drop")
    run_p.add_argument("--api-url", default=None, help="Optional live Assistant API URL")

    cmp_p = sub.add_parser("compare", help="Compare two stored evaluation runs")
    cmp_p.add_argument("v1")
    cmp_p.add_argument("v2")

    args = parser.parse_args()

    if args.cmd == "run":
        result = run_suite(args.suite, args.version, api_url=args.api_url)
        print(f"Suite: {result['suite']} | Version: {result['version']} | Pass rate: {result['pass_rate']}% ({result['passed_cases']}/{result['total_cases']})")
        for name, val in result["metrics"].items():
            print(f"  - {name}: {val}%")

        if result["pass_rate"] < args.threshold:
            print(f"FAIL: pass rate {result['pass_rate']}% is below threshold {args.threshold}%", file=sys.stderr)
            return 1

        if args.baseline:
            base_path = Path(get_runs_dir()) / f"{args.baseline}.json"
            if base_path.exists():
                base = json.loads(base_path.read_text(encoding="utf-8"))
                drop = base["pass_rate"] - result["pass_rate"]
                if drop > 3.0:
                    print(f"FAIL: pass rate dropped {drop:.2f} points vs {args.baseline} (max 3.0)", file=sys.stderr)
                    return 1
        return 0

    if args.cmd == "compare":
        cmp = compare_versions(args.v1, args.v2)
        print(f"Compare {cmp['v1']} ({cmp['v1_pass_rate']}%) -> {cmp['v2']} ({cmp['v2_pass_rate']}%) | Delta: {cmp['pass_rate_delta']:+.2f}%")
        for m, info in cmp["metrics"].items():
            print(f"  - {m}: {info[cmp['v1']]}% -> {info[cmp['v2']]}% ({info['delta']:+.2f}%)")
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
