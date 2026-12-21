# Session UUID Badge

轻量、纯只读的 **Google Antigravity** 桌面端插件：在顶部标题栏的会话摘要右侧显示当前会话的 8 位短 ID 徽章，悬停显示完整 36 位 UUID，点击一键复制完整 UUID 到剪贴板。

## 特性

- **零改 `app.asar`、零重签**：不修改客户端安装包与官方数字签名，仅通过本机回环 `127.0.0.1` CDP（`DevToolsActivePort`）内存挂载。
- **纯只读与严格隔离**：不读取凭据、不调用私有配额接口、不发起任何外部网络请求；仅附着 `http(s)://127.0.0.1:<port>/` 主窗口页面，自动排除 OAuth/登录页、`data:` 页与 iframe。
- **不侵入 React 内部列表**：挂载在面包屑 `<nav>` 外层的 flex 容器末尾，避免干扰 React 对会话标题的更新；在窄窗口下随标题截断保持可见。
- **原生主题自适应**：全部配色复用宿主语义 CSS 变量（`--foreground`、`--muted-foreground`、`--border`、`--background`、`--card`、`--success`），自动适配浅色/深色与原生 `/theme` 预设。
- **完整交互与无残留卸载**：支持 `-webkit-app-region: no-drag` 防拖拽拦截、防裁剪浮动 Tooltip、剪贴板 API + `execCommand` 回退、SPA 路由切换监听；停用或退出时通过 `SIGTERM`/`SIGINT` 移除注入节点、样式、`MutationObserver` 与 `history` 包装。
- **零第三方依赖**：纯 Node.js（利用宿主自带 `node:fs` / `fetch` / `WebSocket`），无需 `npm install`。

## 使用前提

Antigravity 桌面端需以 `--remote-debugging-port=0` 启动（例如通过终端执行 `open -n -a /Applications/Antigravity.app --args --remote-debugging-port=0` 或 `agyopen`）。未携带该参数时，本插件不会改动客户端，仅在后台等待调试端口出现。

## 安装与开发测试

```bash
git clone https://github.com/jim4526yh-lab/session-uuid-badge.git ~/.gemini/config/plugins/session-uuid-badge
```

在 Antigravity 的 **Customizations → Installed**（或 `customization://session-uuid-badge`）中启用 **Session UUID Badge**。

运行单元测试：

```bash
node --test test/badge.test.mjs
```

## 边界说明

- **合规边界**：与 `usage-monitor` 顶栏胶囊等社区插件一致，本地 CDP 运行时注入不改写 `app.asar`、凭据或网络请求，但在客户端服务条款字面上仍属于未显式授权的本地调试通道，并非像纯原生 `/theme` 插件那样完全零灰区。
- **宿主更新**：若未来版本更改了顶部标题栏面包屑 DOM（当前适配 `2.42.0` 的 `[data-testid="breadcrumb-segment"]` 与 `/c/<uuid>` 路由），或禁用 `--remote-debugging-port=0`，需同步更新 `sidecars/badge/injector.mjs`。
