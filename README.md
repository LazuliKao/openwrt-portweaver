# LuCI PortWeaver UI - TypeScript Source

This directory contains the TypeScript source code for the LuCI PortWeaver UI.

## Structure

```
components/     # UI component modules
modules/        # Business logic modules
types/          # TypeScript type definitions
utils/          # Utility functions
main.tsx        # Main entry point
```

## Development

This package is managed from the project root directory.
Run dependency installation in the project root:

```bash
pnpm install
```

### Local Development
```bash
pnpm dev
```

### Remote Development (Auto-upload to OpenWrt)

1. Copy `.env.example` to `.env` and configure SSH settings:
```bash
cp .env.example .env
```

2. Edit `.env`:
```env
SSH_HOST=192.168.1.1
SSH_PORT=22
SSH_USERNAME=root
SSH_PASSWORD=your_password
# Or use SSH key: SSH_PRIVATE_KEY_PATH=~/.ssh/id_rsa
SSH_REMOTE_PATH=/www/luci-static/resources/view/portweaver
LOCAL_DIST_PATH=dist/luci
```

3. Start remote development:
```bash
pnpm dev:remote
```

This will auto-compile and upload changes to your OpenWrt device.

### Build
```bash
pnpm build
```

## Build an OpenWrt Package

### Use the generated feed

The `package` branch contains both backend recipes and the prebuilt LuCI assets, so you can build with the OpenWrt SDK without Node.js. Add this line to `feeds.conf` alongside the SDK's standard feeds, including `luci`:

```text
src-git portweaver https://github.com/LazuliKao/openwrt-portweaver.git;package
```

```sh
./scripts/feeds update -a
./scripts/feeds install -p portweaver portweaver luci-app-portweaver
make defconfig
make package/portweaver/compile V=s
make package/luci-app-portweaver/compile V=s
```

For the lite variant, replace the backend package name and build target with `portweaver-lite`. The feed name after `-p` stays `portweaver`.

### Build from a source checkout

`pnpm build` writes `config.js` and its Taplo worker to `dist/luci/`. Run it before `pnpm i18n:export` to extract messages from the current bundle. If you already have a `.env` for remote development, set `LOCAL_DIST_PATH=dist/luci` there as well.

To generate a source package for the OpenWrt SDK:

```bash
pnpm install --frozen-lockfile
pnpm package:generate
```

Copy `dist/package/luci-app-portweaver/` into your SDK's `package/` directory, with the LuCI feed available, then run `make package/luci-app-portweaver/compile V=s` from the SDK root. The generated directory includes the Makefile, fresh web assets, LuCI menu and permissions, UCI defaults, and translations. Nightly and tagged CI builds use the same source-package generation step before building IPK/APK files.
