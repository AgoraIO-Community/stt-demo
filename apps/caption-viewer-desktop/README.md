# Desktop Caption Viewer

这是 STT Demo V1.1.0 悬浮字幕桌面插件的 Electron 实现。它只负责桌面壳、本地 WebSocket listener、preload IPC 和字幕展示 UI；`apps/web` 仍然是 STT、RTC、RTM、语言选择和字幕业务逻辑的唯一主体。

## 本地开发

```bash
bun run dev:desktop -- --host 127.0.0.1 --port 5173
```

该命令启动 renderer 的 Vite dev server。另开一个终端启动 Electron：

```bash
CAPTION_VIEWER_DEV_SERVER_URL=http://127.0.0.1:5173 bunx electron apps/caption-viewer-desktop
```

`CAPTION_VIEWER_DEV_SERVER_URL` 只属于 Electron main process 的本地开发路径，不是 Web 产品环境变量。桌面插件运行时监听 `127.0.0.1` 的 `17379-17389` 端口范围；Web `/app` 是 WebSocket client，会在用户输入插件配对码后连接本机插件并推送当前房间字幕。这里没有云端 WebSocket relay，也不依赖服务端长连接。

桌面插件默认允许本地开发 Origin，以及 `apps/web/deploy/helm/values*.yaml` 中全部 STT Demo Ingress host 对应的 HTTPS Origin。内置列表位于 `src/main/allowed-origins.ts`；Helm host 变化时需要同步更新该列表。临时增加其他精确 Origin 时，可以用逗号分隔的 `CAPTION_VIEWER_ALLOWED_ORIGINS` 环境变量追加，环境变量不会覆盖内置 Origin：

```bash
CAPTION_VIEWER_ALLOWED_ORIGINS=https://preview.example.com bunx electron apps/caption-viewer-desktop
```

Origin 校验不支持域名通配符，且 listener 仍然只绑定本机 `127.0.0.1`。

## 品牌 Edition

桌面插件的构建期品牌由 `edition.json` 固定，仓库默认值为 `cn`：

- `cn`：`声网实时转录翻译`
- `global`：`Agora Realtime Transcription`

窗口标题、Electron 应用名、安装包名和平台产物路径都通过 `branding.cjs` 使用同一产品名。`bun run export:runtime --edition cn|global` 会在对应导出目录中写入匹配的桌面 edition，因此不要通过运行时语言或手工修改单个打包脚本切换品牌。

## 构建与打包

```bash
bun run build:desktop
```

`build:desktop` 只生成 Electron 运行所需的 Vite bundle，输出在：

```text
apps/caption-viewer-desktop/dist/
```

如果需要真正的桌面应用目录，运行：

```bash
bun run pack:desktop
```

该命令会先执行 `build:desktop`，再用 `electron-builder --dir` 生成未压缩应用目录，输出在：

```text
apps/caption-viewer-desktop/release/
```

本机 macOS 安装包可以运行：

```bash
bun run dist:desktop:mac
```

当前本地 macOS 打包默认关闭证书自动发现，产物输出到 `apps/caption-viewer-desktop/release/`，用于本地验证 `.app` 和 `.zip` 结构。该命令不是对外分发入口。

## TestFlight 外部分发

TestFlight 构建使用 Bundle ID `io.agora.stt-demo.caption-viewer`，生成同时包含
Apple Silicon (`arm64`) 和 Intel (`x86_64`) 的 Universal Mac App Store `.pkg`。
该流程在发布 Mac 本机完成，不把证书、私钥、Provisioning Profile 或 App Store
Connect 凭据写入仓库。

### Apple 后台准备

1. 在 Apple Developer 的 Identifiers 中创建显式 macOS App Identifier，Bundle
   ID 填写 `io.agora.stt-demo.caption-viewer`。
2. 准备 `Apple Distribution` 证书及对应私钥，用于签名 `.app`。如果团队已达到
   证书数量上限，应复用团队现有有效证书，不要直接撤销正在使用的证书。
3. 创建 `Mac Installer Distribution` 证书及对应私钥，用于签名上传的 `.pkg`。
   钥匙串中它可能显示为 `3rd Party Mac Developer Installer`。
4. 创建与上述 Bundle ID、团队和分发证书匹配的 Mac App Store Distribution
   Provisioning Profile，并下载到发布 Mac 的受控目录。
5. 在 App Store Connect 创建 macOS App，选择同一 Bundle ID，并准备 TestFlight
   测试信息、出口合规信息和外部测试组。
6. 从 Mac App Store 安装 Apple Transporter。

可先确认钥匙串同时包含应用和安装包签名身份：

```bash
security find-identity -v
```

### 本机构建

在 App Store Connect 中查看已上传的最新 build number，为本次上传选择一个更大的
正整数，然后运行：

```bash
CAPTION_VIEWER_BUILD_NUMBER=1 \
CAPTION_VIEWER_MAS_PROFILE="/absolute/path/STT_Caption_Viewer.provisionprofile" \
bun run dist:desktop:testflight
```

TestFlight 构建默认从 `https://npmmirror.com/mirrors/electron/` 下载 Electron
运行时；发布环境可以通过 `ELECTRON_MIRROR` 覆盖该地址。

命令会依次完成以下检查和构建：

- 校验 build number 和 Profile 文件路径；
- 用系统 `security`/`plutil` 解码 Profile，核对 Bundle ID，并要求实际使用的
  `Apple Distribution` identity 存在于 Profile 的 `DeveloperCertificates`；
- 核对 `Apple Distribution` 和 `Mac Installer Distribution` 身份；
- 执行现有 renderer、main 和 preload 构建；
- 使用 Electron Builder `mas` distribution 目标生成 Universal `.pkg`；
- 验证 `.app`、`.pkg` 签名、App Sandbox、`network.server`、
  `files.user-selected.read-write` 和双架构。

主应用申请 App Sandbox、`network.server` 和 `files.user-selected.read-write`，
分别用于沙盒运行、监听 `127.0.0.1:17379-17389` 和读取用户选择的活动标志、配置文件及保存导出配置；
文件读写权限限于用户通过系统对话框选择的文件。当前版本不申请 `network.client`。构建产物位于
`apps/caption-viewer-desktop/release/`。

### 上传和公开邀请链接

1. 在 Transporter 中登录有上传权限的 App Store Connect 账号。
2. 选择构建生成的 `.pkg`，执行验证并交付。
3. 等待 App Store Connect 处理构建，将其加入外部测试组。
4. 提交首次外部构建的 Beta App Review。
5. 审核通过后，在外部测试组中启用公开链接并设置测试人数上限。
6. 用户先从 Mac App Store 安装 TestFlight，再打开公开链接安装插件。

每个 TestFlight 构建只有 90 天有效期。发布负责人必须在当前构建到期前上传 build
number 更高的新构建。正式签名的 MAS distribution `.app` 不作为本地运行验收对象；
运行时验收必须使用从 TestFlight 安装的版本，并验证浏览器连接、字幕推送、置顶、
复制和重连。TestFlight/Mac App Store 路线不使用 Developer ID 公证；未来官网
`.dmg` 直下仍需单独接入 Developer ID 签名和 notarization。

Windows 产物入口为：

```bash
bun run dist:desktop:win
```

标准入口只生成 Windows x64 Portable 免安装包，不生成 NSIS 安装包，也不跟随 Apple
Silicon 宿主机误用 `arm64`。Electron 运行时默认从
`https://npmmirror.com/mirrors/electron/` 下载；发布环境可以通过
`ELECTRON_MIRROR` 覆盖下载源。产物名包含 `x64-portable`，脚本还会读取
`win-unpacked/<当前 edition 产品名>.exe` 的 PE machine 并拒绝非 x86-64 载荷。

建议放到 Windows CI 或具备 Wine/相关依赖的打包环境执行；macOS 本机交叉打包 Windows
产物不作为当前必达验证。Windows ARM64 不是默认交付目标，只有在建立独立产物名和对应
设备验收后才能作为补充构建加入。

## 边界约束

- 不在这里复制或分叉 `apps/web` 的 STT、RTC、RTM、viewerToken、语言选择、字幕 reducer 业务逻辑。
- 这个应用只承载桌面壳相关能力，例如窗口、置顶、透明度、安装包、签名、公证和更新。
- `ws` 会被打进 Electron main bundle，避免打包产物只包含 `dist/` 时运行期缺少 WebSocket server 依赖。
- Electron main 使用 Node SSR bundle；preload 单独输出为 `dist/preload/index.cjs`。不要把 preload 合并回 ESM `.js`，否则 sandboxed preload 不会暴露 `window.captionViewer`。
