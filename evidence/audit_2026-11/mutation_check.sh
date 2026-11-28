#!/usr/bin/env bash
# Audit 2026-11: re-run the mutants that passed the whole CI net before the audit.
# Usage (Git Bash, Node 22 on PATH, from the repo root):
#   bash evidence/audit_2026-11/mutation_check.sh <COMMIT>
# It makes a throwaway git worktree of <COMMIT> in a temp folder, runs `npm ci` there, and for each
# mutant applies one sed edit, runs vitest + validate:phase1..5 + verify:deployed, and restores.
# The real working tree is never touched. At d0c0785 the first nine mutants pass everything
# (vitest exit 0, phases 00000, verify 0); the last two (M9a, M7e) were caught only weakly (M9a by
# the mirror code in src/ui/spectrum.ts, M7e by the phase-4 pin test). From 087e687 on,
# test/auditGuards.test.ts fails for each of the eleven. Output: mutation_check.out.txt.
set -u
COMMIT=${1:-HEAD}
WT="$(mktemp -d)/wt"
git worktree add --detach "$WT" "$COMMIT" >/dev/null
pushd "$WT" >/dev/null || exit 1
npm ci --prefer-offline >/dev/null 2>&1 || { echo "npm ci failed"; exit 1; }

run() {
  local name=$1 file=$2 expr=$3
  sed -i "$expr" "$file"
  if git diff --quiet; then
    echo "$name: PATTERN NOT APPLIED"
    return
  fi
  npx vitest run --reporter=json --outputFile=.vt.json >/dev/null 2>&1
  local vt=$?
  local fails
  fails=$(node -e "console.log(require('./.vt.json').numFailedTests)")
  local ph=""
  for i in 1 2 3 4 5; do
    npx tsx "src/validation/runPhase$i.ts" >/dev/null 2>&1
    ph="$ph$?"
  done
  npx tsx src/validation/verifyDeployed.ts >/dev/null 2>&1
  local vf=$?
  printf '%-34s vitest exit %s (%s failed)  phase1..5 %s  verify %s\n' "$name" "$vt" "$fails" "$ph" "$vf"
  git checkout -- src data
}

run "M10a Bradt-Peters r0 1.35->1.30" src/physics/fragmentation.ts 's/^const R0_FM = 1.35;/const R0_FM = 1.30;/'
run "M10b Bradt-Peters b 0.83->0.5" src/physics/fragmentation.ts 's/^const B_OVERLAP = 0.83;/const B_OVERLAP = 0.5;/'
run "M4a Barkas 125->130" src/physics/effectiveCharge.ts 's/-125 \* beta/-130 * beta/'
run "M4b Barkas Z^-2/3 -> Z^-1/3" src/physics/effectiveCharge.ts 's|Math.pow(Z, -2 / 3)|Math.pow(Z, -1 / 3)|'
run "M3b T_max drop 2*gamma*me/M" src/physics/stoppingPower.ts 's|(1 + 2 \* gamma \* r + r \* r)|(1 + r * r)|'
run "M12c RAD measured D 0.458->0.50" data/rad/zeitlin2013.ts 's/  doseRate_mGy_day: 0.458,/  doseRate_mGy_day: 0.50,/'
run "M12d RAD measured Q 3.82->3.5" data/rad/zeitlin2013.ts 's/  meanQ: 3.82,/  meanQ: 3.5,/'
run "M12f PSTAR water 100 MeV +1%" data/pstar/water.ts 's/{ T_MeV: 100, electronic: 7.286e0/{ T_MeV: 100, electronic: 7.359e0/'
run "M8d spectrum floor 10->12 MeV/n" src/dose/shieldedDose.ts 's/^const SPECTRUM_FLOOR = 10;/const SPECTRUM_FLOOR = 12;/'
run "M9a layer loop reversed" src/dose/multiLayerDose.ts 's/for (let i = active.length - 1; i >= 0; i--) {/for (let i = 0; i < active.length; i++) {/'
run "M7e cruise W -> 45" data/gcr/matthia2013.ts 's/^export const W_CRUISE_2012 = .*/export const W_CRUISE_2012 = 45;/'

popd >/dev/null
git worktree remove --force "$WT"
