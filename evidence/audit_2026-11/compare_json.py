"""Field-by-field comparison of two reproduce_paper1.ts outputs (audit 2026-11).

    python evidence/audit_2026-11/compare_json.py NEW.json OLD.json

Compares every leaf with exact equality (no tolerance). Prints the number of leaves,
every difference, and the count of differences outside `provenance` (expected: 0).
Exit code 1 if any non-provenance field differs.
"""
import json
import sys


def walk(x, y, path, diffs):
    if isinstance(x, dict) and isinstance(y, dict):
        for k in sorted(set(x) | set(y)):
            if k not in x or k not in y:
                diffs.append((path + '/' + k, 'missing in one file'))
            else:
                walk(x[k], y[k], path + '/' + k, diffs)
    elif isinstance(x, list) and isinstance(y, list):
        if len(x) != len(y):
            diffs.append((path, f'length {len(x)} vs {len(y)}'))
            return
        for i, (u, v) in enumerate(zip(x, y)):
            walk(u, v, f'{path}/{i}', diffs)
    elif x != y:
        diffs.append((path, x, y))


def leaves(x):
    if isinstance(x, dict):
        return sum(leaves(v) for v in x.values())
    if isinstance(x, list):
        return sum(leaves(v) for v in x)
    return 1


a = json.load(open(sys.argv[1], encoding='utf-8'))
b = json.load(open(sys.argv[2], encoding='utf-8'))
diffs = []
walk(a, b, '', diffs)
print('leaf fields:', leaves(a), 'differences:', len(diffs))
for d in diffs:
    print(' ', d)
other = [d for d in diffs if not d[0].startswith('/provenance')]
print('non-provenance differences:', len(other))
sys.exit(1 if other else 0)
