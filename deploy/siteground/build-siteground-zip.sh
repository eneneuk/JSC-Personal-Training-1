#!/usr/bin/env bash
set -euo pipefail

# Verifies both the Vite frontend and compiled Node.js server build cleanly,
# then creates a clean ZIP archive ready for SiteGround's Node.js Projects ZIP Upload
# (excludes node_modules, dist, server.js, local secrets, caches, and local test data
# so SiteGround runs a clean `npm install` + `npm run build` with your live env vars).

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ZIP_NAME="collett-pt-siteground-release.zip"
OUTPUT_PATH="/tmp/$ZIP_NAME"

cd "$ROOT_DIR"

echo "==> Verifying production build (npm run build)..."
npm run build

echo "==> Creating clean SiteGround ZIP archive: $ZIP_NAME"
python3 - "$ROOT_DIR" "$OUTPUT_PATH" <<'PYEOF'
import os
import shutil
import sys
import zipfile

root_dir = os.path.abspath(sys.argv[1])
output_path = os.path.abspath(sys.argv[2])
tmp_path = "/tmp/" + os.path.basename(output_path)

excluded_dirs = {
    ".git",
    ".aistudio",
    ".gmp_cache",
    "node_modules",
    "dist",
    "logs",
    "coverage",
    "build",
    "deploy/ionos",
}

excluded_files = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    "server.js",
    "bun.lock",
    "data/auth-users.json",
    "data/fair-usage-quotas.json",
}

if os.path.exists(tmp_path):
    os.remove(tmp_path)

file_count = 0
with zipfile.ZipFile(tmp_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for dirpath, dirnames, filenames in os.walk(root_dir):
        rel_dir = os.path.relpath(dirpath, root_dir).replace("\\", "/")
        if rel_dir == ".":
            rel_dir = ""

        # Prune excluded directories
        pruned = []
        for d in list(dirnames):
            rel_sub = f"{rel_dir}/{d}" if rel_dir else d
            if d in excluded_dirs or rel_sub in excluded_dirs or rel_sub == "data/dish-images":
                continue
            pruned.append(d)
        dirnames[:] = sorted(pruned)

        for filename in sorted(filenames):
            rel_file = f"{rel_dir}/{filename}" if rel_dir else filename
            if (
                filename in excluded_files
                or rel_file in excluded_files
                or filename.endswith(".log")
                or filename.endswith(".zip")
                or filename.endswith(".tar.gz")
                or filename == ".DS_Store"
            ):
                continue
            full_path = os.path.join(dirpath, filename)
            zf.write(full_path, rel_file)
            file_count += 1

shutil.move(tmp_path, output_path)
size_mb = os.path.getsize(output_path) / (1024 * 1024)
print(f"==> Package ready: {output_path} ({file_count} files, {size_mb:.1f} MB)")
PYEOF
