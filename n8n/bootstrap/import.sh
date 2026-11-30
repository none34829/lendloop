#!/bin/sh
# Runs once, before n8n starts, in a throwaway container. It loads the signing
# secrets into n8n's encrypted credential store and imports the workflows, so
# the long-running n8n process never has those secrets in its environment.
set -eu

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

node /lendloop/bootstrap/render.mjs --workflows "$work/workflows" --credentials "$work/credentials.json"

n8n import:credentials --input="$work/credentials.json"
n8n import:workflow --separate --input="$work/workflows"

# n8n 2.x only invokes a published error workflow, so publish all three.
for id in llLoanEvents0001 llOverdueRemind1 llErrorHandler01; do
  n8n publish:workflow --id="$id"
done

echo "LendLoop workflows are imported and published."
