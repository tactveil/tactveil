#!/usr/bin/env bash
# Publishes each standalone component of this monorepo to its own repository, keeping that folder's history.
#   scripts/sync-repos.sh            # after pushing main
# Needs GITHUB_TOKEN (read from .env.local if not set). The token is passed through a one-shot credential
# helper and never written to git config or a remote URL.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

COMPONENTS=(
  "programs/tactveil-authorization:tactveil-program"
  "packages/sdk:tactveil-sdk"
  "packages/server:tactveil-server"
  "packages/solana:tactveil-solana"
)

: "${GITHUB_TOKEN:=$(grep '^GITHUB_TOKEN=' .env.local | tail -1 | cut -d= -f2- | tr -d '" ')}"
export GITHUB_TOKEN
helper='!f() { echo username=x-access-token; echo "password=$GITHUB_TOKEN"; }; f'

for entry in "${COMPONENTS[@]}"; do
  prefix="${entry%%:*}"
  repo="${entry##*:}"
  branch="split/${repo}"
  # Deterministic: the same main history always yields the same split commits, so every push fast-forwards.
  git subtree split --quiet --prefix="$prefix" -b "$branch"
  git -c credential.helper= -c "credential.helper=$helper" push --quiet "https://github.com/tactveil/${repo}.git" "${branch}:main"
  git branch -D "$branch" >/dev/null
  echo "synced ${prefix} -> tactveil/${repo}"
done
