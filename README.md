<p align="center">
  <img src="assets/logo.svg" width="84" alt="Antigravity UUID Badge logo" />
</p>

<h1 align="center">Antigravity UUID Badge</h1>

<p align="center">
  Lightweight, read-only titlebar UUID badge for <strong>Google Antigravity</strong> on macOS &amp; Windows.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-0078D6" alt="macOS | Windows" />
  <img src="https://img.shields.io/badge/dependencies-zero-2ea44f" alt="Zero Dependencies" />
  <a href="https://github.com/jim4526yh-lab/antigravity-uuid-badge/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/jim4526yh-lab/antigravity-uuid-badge/test.yml?label=tests" alt="Tests" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MITNC--1.1-red.svg" alt="License: MITNC-1.1" /></a>
</p>

<p align="center">
  <a href="#english">English</a> · <a href="#简体中文">简体中文</a>
</p>

---

## English

Displays the active conversation's 8-character short UUID next to the titlebar breadcrumb in **Google Antigravity** (macOS & Windows). Hover to inspect the full 36-character UUID; click to copy.

> **Platform:** macOS & Windows. Zero `app.asar` patching, zero third-party dependencies, loopback-only (`127.0.0.1`) CDP.

### Quick Start

1. **Install the plugin**

   **macOS:**
   ```bash
   git clone https://github.com/jim4526yh-lab/antigravity-uuid-badge.git \
     ~/.gemini/config/plugins/antigravity-uuid-badge
   ```

   **Windows (PowerShell):**
   ```powershell
   git clone https://github.com/jim4526yh-lab/antigravity-uuid-badge.git `
     "$env:USERPROFILE\.gemini\config\plugins\antigravity-uuid-badge"
   ```

2. **Launch Antigravity with local CDP enabled**

   **macOS:** Quit any running Antigravity instance first (`Cmd + Q`), then launch:
   ```bash
   open -n -a /Applications/Antigravity.app --args --remote-debugging-port=0
   ```
   *(Optional: add a shell alias in `~/.zshrc`, e.g. `alias agy-cdp='open -n -a /Applications/Antigravity.app --args --remote-debugging-port=0'`.)*

   **Windows (PowerShell):** Quit any running Antigravity instance first, then launch:
   ```powershell
   & "$env:LOCALAPPDATA\Programs\antigravity\Antigravity.exe" --remote-debugging-port=0
   ```
   *(Optional: append `--remote-debugging-port=0` to the **Target** field of your Antigravity shortcut or Dock pin arguments.)*

3. **Enable the plugin**
   Open **Customizations → Installed** (or `customization://antigravity-uuid-badge`) in Antigravity and enable **Session UUID Badge**.

### Highlights

- **Read-only & non-invasive:** No `app.asar` modification or re-signing; attaches only to loopback `127.0.0.1` hub pages (excludes OAuth, `data:`, and iframes).
- **Follows Antigravity's UI language:** Automatically matches Antigravity's active locale across all 30+ supported UI languages (plus common regional/RTL locales), updates live when you switch languages in Settings without restarting, and preserves LTR UUID formatting in RTL layouts.
- **Theme-aware UI:** Uses native host CSS variables, supports light/dark & custom `/theme` presets, and cleans up DOM/listeners on disable.
- **Zero dependencies:** Runs on Node.js built-ins (`node:fs`, `fetch`, `WebSocket`).

### Test

```bash
node --test test/badge.test.mjs
```

On Windows without a global `node` in `PATH`, you can run tests with Antigravity's bundled runtime:

```powershell
& "$env:APPDATA\Antigravity\bin\agy-node.cmd" --test test/badge.test.mjs
```

### Notes

- If Antigravity is launched without `--remote-debugging-port=0`, the sidecar stays idle without modifying the client.
- Tested on Antigravity `2.42.0`–`2.43.1` (`/c/<uuid>` routes, `[data-testid="breadcrumb-segment"]`, and `<html lang>` / `chrome.i18n.getUILanguage()`). Future UI updates may require adjusting `sidecars/badge/injector.mjs`.

### Authors

Co-developed by [@jim4526yh-lab](https://github.com/jim4526yh-lab) & **Gemini**.

---

## 简体中文

轻量、纯只读的 **Google Antigravity**（macOS & Windows）顶部标题栏插件：在会话面包屑右侧显示当前会话的 8 位短 UUID，悬停查看完整 36 位 UUID，点击一键复制。

> **支持平台：** macOS 与 Windows。零修改 `app.asar`、零第三方依赖、仅通过本机回环 `127.0.0.1` CDP 内存挂载。

### 快速上手

1. **克隆到插件目录**

   **macOS：**
   ```bash
   git clone https://github.com/jim4526yh-lab/antigravity-uuid-badge.git \
     ~/.gemini/config/plugins/antigravity-uuid-badge
   ```

   **Windows（PowerShell）：**
   ```powershell
   git clone https://github.com/jim4526yh-lab/antigravity-uuid-badge.git `
     "$env:USERPROFILE\.gemini\config\plugins\antigravity-uuid-badge"
   ```

2. **带本地调试端口启动 Antigravity**

   **macOS：** 先彻底退出已打开的 Antigravity（`Cmd + Q`），再在终端运行：
   ```bash
   open -n -a /Applications/Antigravity.app --args --remote-debugging-port=0
   ```
   *（可选：在 `~/.zshrc` 中加一行快捷命令，例如 `alias agy-cdp='open -n -a /Applications/Antigravity.app --args --remote-debugging-port=0'`。）*

   **Windows（PowerShell）：** 先彻底退出已打开的 Antigravity，再运行：
   ```powershell
   & "$env:LOCALAPPDATA\Programs\antigravity\Antigravity.exe" --remote-debugging-port=0
   ```
   *（可选：在 Antigravity 快捷方式属性「目标」末尾或 Dock 固定项启动参数中加上 `--remote-debugging-port=0`。）*

3. **启用插件**
   在 Antigravity 中进入 **Customizations → Installed**（或访问 `customization://antigravity-uuid-badge`），开启 **Session UUID Badge** 即可生效。

### 核心特性

- **纯只读与零侵入**：不改 `app.asar`、不破坏签名、不发外网请求；仅附着本机 `127.0.0.1` 主窗口，自动排除登录页、`data:` 与 iframe。
- **自动跟随 Antigravity 语言**：原生覆盖 Antigravity 支持的全部 30+ 种界面语言（并兼容常见地区变体与 RTL 布局），在设置中切换语言时无需重启即可实时更新提示文字与无障碍标签。
- **原生主题自适应与无残留卸载**：复用宿主语义 CSS 变量，自动适配浅色/深色与 `/theme`；停用或退出时自动清理注入节点与监听。
- **零第三方依赖**：仅依赖 Node.js 内置能力，无需 `npm install`。

### 运行测试

```bash
node --test test/badge.test.mjs
```

如果 Windows 上未安装全局 `node`，也可以直接使用 Antigravity 自带的运行时执行测试：

```powershell
& "$env:APPDATA\Antigravity\bin\agy-node.cmd" --test test/badge.test.mjs
```

### 说明

- 未使用 `--remote-debugging-port=0` 启动时，后台 sidecar 会保持静默等待，不对客户端做任何改动。
- 当前适配 Antigravity `2.42.0`–`2.43.1` 标题栏 DOM（`[data-testid="breadcrumb-segment"]`、`/c/<uuid>` 路由与 `<html lang>` / `chrome.i18n.getUILanguage()`）；若未来版本结构变更，需同步调整 `sidecars/badge/injector.mjs`。

### 开发者

由 [@jim4526yh-lab](https://github.com/jim4526yh-lab) 与 **Gemini** 共同开发。
