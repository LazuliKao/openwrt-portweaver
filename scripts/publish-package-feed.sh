#!/usr/bin/env bash
set -euo pipefail

archive=${1:?Usage: publish-package-feed.sh <luci-app-portweaver.tar.gz>}
source_sha=$(git rev-parse HEAD)
feed_ref=refs/heads/package
git_dir=$(git rev-parse --absolute-git-dir)

main_ref=$(git ls-remote --exit-code --refs origin refs/heads/main)
read -r main_sha _ <<< "$main_ref"
if [[ $source_sha != "$main_sha" ]]; then
  echo "Skipping feed publication: $source_sha is no longer the tip of main."
  exit 0
fi

parent=()
remote_feed=$(git ls-remote --refs origin "$feed_ref")
if [[ -n $remote_feed ]]; then
  git fetch --no-tags origin "$feed_ref"
  previous=$(git rev-parse FETCH_HEAD)
  if ! git show "$previous:.source-revision" 2>/dev/null | grep -Ex '[0-9a-f]{40}' >/dev/null; then
    echo "Refusing to replace a package branch without generated feed metadata." >&2
    exit 1
  fi
  parent=(-p "$previous")
fi

stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
feed="$stage/feed"
mkdir -p "$feed"
# Packages must sit at the feed root: OpenWrt's scripts/feeds only supports
# "url;branch" src locations, so the feed root is the branch root.
git archive "$source_sha" package/portweaver package/portweaver-lite | tar -x --strip-components=1 -C "$feed"
tar -xzf "$archive" -C "$feed" luci-app-portweaver
printf '%s\n' "$source_sha" > "$feed/.source-revision"
cat > "$feed/README.md" <<EOF
# PortWeaver OpenWrt source feed

This branch is generated from source commit \`$source_sha\`.
Add the following line to your SDK's \`feeds.conf\`:

\`\`\`text
src-git portweaver https://github.com/LazuliKao/openwrt-portweaver.git;package
\`\`\`

See the [build instructions on main](https://github.com/LazuliKao/openwrt-portweaver#build-an-openwrt-package).
EOF

# Build the snapshot with a separate index, leaving the source checkout intact.
tree=$(
  export GIT_INDEX_FILE="$stage/index"
  git --git-dir="$git_dir" --work-tree="$feed" read-tree --empty
  git -C "$feed" --git-dir="$git_dir" --work-tree="$feed" add --force -- .source-revision README.md portweaver portweaver-lite luci-app-portweaver
  git --git-dir="$git_dir" --work-tree="$feed" write-tree
)
if [[ ${#parent[@]} -gt 0 && $tree == "$(git rev-parse "$previous^{tree}")" ]]; then
  echo "Feed is already up to date."
  exit 0
fi

commit=$(git -c user.name='github-actions[bot]' \
  -c user.email='github-actions[bot]@users.noreply.github.com' \
  commit-tree "$tree" "${parent[@]}" -m "build: publish OpenWrt feed from $source_sha")
git push origin "$commit:$feed_ref"
