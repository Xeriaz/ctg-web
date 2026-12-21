#!/usr/bin/env bash
set -euo pipefail

# Default deployment branch is 'prod'.
# Override via environment variable or first CLI argument:
#   DEPLOY_BRANCH=gh-pages npm run deploy
#   npm run deploy -- gh-pages
# Set SKIP_PUSH=1 to update the local deployment branch without pushing.
DEPLOY_BRANCH="${1:-${DEPLOY_BRANCH:-prod}}"
DEPLOY_REMOTE="${DEPLOY_REMOTE:-origin}"
DIST_DIR="${DIST_DIR:-dist}"
SKIP_PUSH="${SKIP_PUSH:-0}"

if [ ! -d "$DIST_DIR" ]; then
  echo "Error: Build directory '$DIST_DIR' does not exist. Run 'npm run build' first." >&2
  exit 1
fi

SOURCE_SHA="$(git rev-parse --short HEAD 2>/dev/null || echo 'initial')"
TMP_WORKTREE="$(mktemp -d "${TMPDIR:-/tmp}/ctg-web-deploy.XXXXXX")"

cleanup() {
  git worktree remove --force "$TMP_WORKTREE" >/dev/null 2>&1 || true
  rm -rf "$TMP_WORKTREE"
  git worktree prune >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

echo "==> Preparing detached worktree at $TMP_WORKTREE for branch '$DEPLOY_BRANCH'..."
if git rev-parse --verify HEAD >/dev/null 2>&1; then
  git worktree add --detach "$TMP_WORKTREE" HEAD
else
  git worktree add --detach --orphan "$TMP_WORKTREE"
fi

# Clear all existing files inside the detached worktree except the .git pointer
find "$TMP_WORKTREE" -mindepth 1 -maxdepth 1 ! -name '.git' -exec rm -rf {} +

# Copy built production assets from dist/ into the worktree
cp -R "$DIST_DIR"/. "$TMP_WORKTREE"/

# Include .nojekyll so static hosts serve all files unaltered
touch "$TMP_WORKTREE/.nojekyll"

(
  cd "$TMP_WORKTREE"
  git add -A
  if git diff --cached --quiet; then
    echo "==> No changes to commit in '$DIST_DIR'."
  else
    git commit -m "Deploy Catch The Glime build (${SOURCE_SHA})"
  fi

  git branch -f "$DEPLOY_BRANCH" HEAD

  if [ "$SKIP_PUSH" = "1" ]; then
    echo "==> SKIP_PUSH=1 set; updated local branch '${DEPLOY_BRANCH}' without pushing."
  elif git remote get-url "$DEPLOY_REMOTE" >/dev/null 2>&1; then
    echo "==> Force-pushing build output to ${DEPLOY_REMOTE} ${DEPLOY_BRANCH}..."
    git push --force "$DEPLOY_REMOTE" "HEAD:refs/heads/${DEPLOY_BRANCH}"
    echo "==> Deployed successfully to ${DEPLOY_REMOTE}/${DEPLOY_BRANCH}!"
  else
    echo "==> Local branch '${DEPLOY_BRANCH}' updated, but git remote '${DEPLOY_REMOTE}' is not configured yet."
    echo "    To publish to GitHub Pages, configure your remote and push both branches:"
    echo "      git remote add ${DEPLOY_REMOTE} <your-repo-url>"
    echo "      git push -u ${DEPLOY_REMOTE} master"
    echo "      git push -u ${DEPLOY_REMOTE} ${DEPLOY_BRANCH}"
  fi
)
