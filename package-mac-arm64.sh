#!/bin/bash
# 在隔离副本中构建插件管理界面和 macOS ARM64 安装包，保留工作区及既有产物。
# 此脚本使用已有依赖，不安装依赖、不发布，也不使用开发者证书签名。
set -euo pipefail

# 根据脚本位置确定项目目录，避免从其他目录运行时误用路径。
project_dir="$(cd "$(dirname "$0")" && pwd -P)"
if [ "$(uname -s)" != 'Darwin' ] || [ "$(uname -m)" != 'arm64' ]; then
  printf '此脚本需要在 Apple 芯片的 macOS 上运行。\n' >&2
  exit 1
fi

# 优先使用项目约定的 Node 版本，避免旧版构建工具与新版本不兼容。
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # nvm 脚本依赖未定义变量，加载时暂时放宽该检查。
  set +u
  . "$HOME/.nvm/nvm.sh"
  nvm use 16.20.2
  set -u
fi
if ! command -v node >/dev/null 2>&1 || [ "$(node -p 'process.versions.node')" != '16.20.2' ]; then
  printf '请先安装并启用 Node.js 16.20.2。\n' >&2
  exit 1
fi
if ! command -v corepack >/dev/null 2>&1; then
  printf '未找到 Corepack，请先配置 Yarn 1。\n' >&2
  exit 1
fi
case "$(corepack yarn --version)" in
  1.*) ;;
  *) printf '项目需要使用 Yarn 1。\n' >&2; exit 1 ;;
esac
if [ ! -x "$project_dir/node_modules/.bin/vue-cli-service" ] || [ ! -x "$project_dir/feature/node_modules/.bin/vue-cli-service" ]; then
  printf '缺少项目或 feature 的依赖，请先安装两处依赖。\n' >&2
  exit 1
fi

# 使用兼容旧版 node-gyp 的 Python；系统 Python 不满足时可通过 PYTHON 指定。
python_bin="${PYTHON:-/usr/bin/python3}"
if ! "$python_bin" -c 'import sys; sys.exit(not (sys.version_info[:2] >= (3, 6) and sys.version_info[:2] <= (3, 10)))'; then
  printf '请通过 PYTHON 指定 Python 3.6 至 3.10 的可执行文件。\n' >&2
  exit 1
fi

# 把源码、未提交改动及依赖复制到独立目录，避免构建清理工作区文件。
work_dir="$(mktemp -d /private/tmp/rubick-mac-pack-XXXXXXXX)"
printf '隔离构建目录：%s\n' "$work_dir"
rsync -a --exclude '/.git/' --exclude '/.idea/' --exclude '/dist/' \
  --exclude '/dist_electron/' --exclude '/build/' \
  --exclude '/guide/node_modules/' --exclude '/detach/node_modules/' \
  --exclude '/tpl/node_modules/' "$project_dir/" "$work_dir/"
if [ -d "$project_dir/build/icons" ]; then
  mkdir -p "$work_dir/build"
  rsync -a "$project_dir/build/icons" "$work_dir/build/"
fi

# 校验副本后再构建，保留隔离目录作为此次构建和恢复依据。
differences="$(rsync -acni --exclude '/.git/' --exclude '/.idea/' --exclude '/dist/' \
  --exclude '/dist_electron/' --exclude '/build/' \
  --exclude '/guide/node_modules/' --exclude '/detach/node_modules/' \
  --exclude '/tpl/node_modules/' "$project_dir/" "$work_dir/")"
if [ -n "$differences" ]; then
  printf '隔离副本校验失败，请检查原目录是否在复制期间发生变化。\n' >&2
  exit 1
fi

# 先生成最新的插件管理界面，再只构建本机所需的 ARM64 DMG。
cd "$work_dir/feature"
corepack yarn build
cd "$work_dir"
env -u CSC_NAME -u CSC_LINK -u CSC_KEYCHAIN \
  CSC_IDENTITY_AUTO_DISCOVERY=false PYTHON="$python_bin" \
  npm_config_python="$python_bin" NODE_GYP_FORCE_PYTHON="$python_bin" \
  corepack yarn electron:build --mac dmg:arm64 --publish never

# 使用独占创建和哈希校验输出安装包，避免覆盖同名文件。
version="$(node -p 'require("./package.json").version')"
mkdir -p "$project_dir/build"
"$python_bin" - "$work_dir/build/rubick-$version-arm64.dmg" "$project_dir/build" "$version" <<'PY'
import hashlib
import os
import shutil
import sys
import uuid

source, output_dir, version = sys.argv[1:]
destination = os.path.join(output_dir, 'rubick-{}-arm64-{}.dmg'.format(version, uuid.uuid4().hex[:8]))
with open(source, 'rb') as source_file, open(destination, 'xb') as destination_file:
    shutil.copyfileobj(source_file, destination_file, 1024 * 1024)

def sha256(path):
    """计算安装包摘要，核对交付文件与构建结果一致。"""
    digest = hashlib.sha256()
    with open(path, 'rb') as file:
        for block in iter(lambda: file.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()

if sha256(source) != sha256(destination):
    raise SystemExit('安装包校验失败，已保留文件供检查：' + destination)
print('打包完成：' + destination)
print('SHA256：' + sha256(destination))
print('提示：安装包未使用开发者证书签名。')
PY
