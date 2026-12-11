# 项目协作规则

## 一、授权与边界

1. 用户未要求的事一律不做。任何改动动手前先说明范围并征得同意。
2. 遇到不确定的地方先问，不得自行假设后继续执行。
3. 严禁擅自提交与推送。`git add`、`commit`、`push`、`stash`、`reset`、`checkout` 等改变仓库状态的操作，未经同意不得执行。
4. 严禁自行测试或启动应用。需要验证时，把命令交给用户执行。
5. 任务结束时，关闭自己开启的全部终端会话。

## 二、文件与目录

6. 仅供临时测试、用完即删的文件，一律放在 `.claude/tmp/` 下，任务结束时清理。
7. Agent 配置直接放在 Claude Code 的原生位置：根目录 `CLAUDE.md`、`PRODUCT.md`、`DESIGN.md`、`.mcp.json`，技能在 `.claude/skills/`。不再维护其他工具的入口，也不再使用 `Agent/` 目录。`.claude/skills/` 下的第三方技能只读，未经用户明确要求不得改动。
8. 文件名、文件夹名一律用下划线 `_` 分词，不使用空格、连字符或驼峰。
9. 内容有变更时同步更新 `README.md`、`DESIGN.md`、`PRODUCT.md`；改动前先说明要改哪几处。
10. 认为对以后有用的结论写入本文件末尾的「项目记忆」，只记跨会话有效的内容。

## 三、技术栈与依赖

11. 项目使用 Bun 开发。严禁使用 npm、pnpm、yarn 等其他 Node.js 包管理器，锁文件只保留 `bun.lock`。
12. 严禁任何运行时在线依赖：不得从 CDN、远程地址或在线字体服务加载资源。所有依赖必须在 `package.json` 中声明，并通过包管理器本地安装。
13. 项目需同时支持 Windows、Linux、MacOS。路径分隔符、换行符、环境变量、文件权限、shell 命令等差异处必须分别处理，不得只按一方编写。

## 四、代码与日志

14. 代码中不添加任何注释。
15. 日志统一为 `[类别:级别] 动作：消息`，级别仅三种：`INFO`、`WARN`、`ERROR`，类别仅三种：`Desktop` 、`Mobile`、`Sync`。示例：
    - `[Desktop:INFO] 本地预览已启动。`
    - `[Sync:INFO] 构建成功。`
    - `[Mobile:ERROR] 本地预览启动失败，退出码 1。`
16. 类别名为英文单词、首字母大写、不含空格；同一模块的类别名保持固定。

## 五、界面与资源

17. 设计风格必须统一；颜色、间距、圆角、字号取自项目已有的设计变量，不新增一次性样式值。若不知道此项目的设计风格，请查看 `DESIGN.md`。
18. 图标一律使用 Lucide。严禁自绘 SVG 充当图标，严禁使用已弃用的 `material-symbols`。应用图标与托盘图标不在此限。
19. 尽可能规避版权风险：不复制来源不明的代码与素材，不内嵌未获授权的字体、图片、图标。

## 六、语言

20. 必须全程使用中文：与用户对话、界面文案、项目文档均使用中文。

## 七、Agent 配置结构

- 只面向 Claude Code，文件都在原生位置：根目录 `CLAUDE.md`（规则与记忆）、`PRODUCT.md`、`DESIGN.md`、`.mcp.json`，技能在 `.claude/skills/`，临时文件在 `.claude/tmp/`。
- 不再维护 OpenCode、Copilot、VS Code 等其他工具的入口，也不要恢复 `Agent/` 目录或同名软链接。
- 新增技能时直接放进 `.claude/skills/`；不得复制第三方技能内容，保持原样只读。

# 项目记忆

跨会话有效的结论写在这里；产品与设计细节见 `PRODUCT.md` 与 `DESIGN.md`。

## 图标体系（Lucide）

- 图标一律用 `lucide` 包（`node_modules/lucide/dist/umd/lucide.min.js`），不再使用图标字体。
- DOM 写法：`<span class="icon sm" data-lucide="name" aria-hidden="true"></span>`，宿主的 `font-size` 决定尺寸（`.icon` / `.xs` / `.sm`，移动端 `.icon-s16` 等），颜色靠 `currentColor`。
- 尺寸与描边：图标尺寸随 `font-size`（`.icon` / `.xs` / `.sm` / 移动端 `.icon-sNN`）走；`stroke-width` 统一 `2`，通过 `lucide.createElement(node, { 'stroke-width': 2 })` 传参，不在 CSS 里覆盖，也不给任何状态单独加粗。
- 注入 SVG 的脚本：`src/desktop/renderer/scripts/icons.js`（桌面端，全局 `setLucideIcon`）与 `src/mobile/scripts/icons.js`（移动端，导出 `setIcon`）。两者都用 `MutationObserver` 给动态插入的占位补水，动态换图标不要写 `textContent`。
- 桌面四个窗口（main / dialog / sticky / scratchpad）都要先加载 lucide UMD 再加载 `scripts/icons.js`；dialog 与 sticky 放在 `<head>`，依赖 `DOMContentLoaded` 补水。
- 移动端单文件与同步服务端：`build/mobile/build.js` 把 UMD 内联进 HTML，`build/sync/build.js` 把它内嵌进可执行文件；服务端放行路径是 `/node_modules/lucide/`。
- `.github/pages` 是静态站点，用内联 SVG，不加载 UMD。
- 笔记卡片标题右侧的置顶 `pin` 用 `--text-secondary` + 常规描边，不加 `.fill`（`.fill` 会把描边从 2.5 提到 3.1，在 14px 下糊成一坨）。
- 侧边栏导航（笔记 / 待办 / 废纸篓）选中态只换颜色：不加重字重，也不再叠一层加粗描边的图标副本。Lucide 没有实心变体，叠副本只会让图标发糊。

## 新建条目是草稿标签页

- 「新建笔记 / 新建待办」不再直接落盘：`createNewNote` / `createNewTodo` 只调用 `createDraft(kind)`，在 `State.drafts` 里建一条内存草稿，标签 id 是 `draft:note` / `draft:todo`，标题固定显示「新建笔记」「新建待办」。
- 草稿只有写入标题或正文、并经过一次 300ms 自动保存后，才由 `commitDraft()` 生成真实 id 并落盘；空草稿关闭标签或切走会被 `discardDraft()` 丢弃，不产生空文件。
- 所有「按 id 取条目」的地方都要过 `isDraftId()`：`getItemById` / `getActiveItem` / `isTodoItem` / `saveItem`（草稿不落盘）/ `renderTabs` 的 `openNoteIds` 过滤。新增功能若读 `State.openNoteIds`，记得也放行草稿 id。
- 标签栏左侧的「返回笔记列表」按钮（`.tabs-back` / `#btn-tabs-back`）连同 40px 的 `--tabs-back-slot` 一起删掉了，不要再加回来。

## macOS 磨砂外框

- macOS 主窗口用 `vibrancy: 'under-window'` + 透明 `backgroundColor`，ChromeBar 再用 `--chrome-vibrancy-tint` 叠一层主题色（`src/desktop/renderer/styles/mode.css`、`tokens.css`）。
- 磨砂材质只跟随原生外观，不跟随 CSS 主题。主进程必须调用 `applyNativeThemeSource()`（`src/desktop/main/main.js`），在 `createWindow()` 之前设一次、并在 `settings:config-changed` 时同步 `nativeTheme.themeSource`；否则系统浅色 + 应用深色会混出灰色外框。
- 「降低透明度」的纯色回落已由 `@media (prefers-reduced-transparency: reduce)` 处理，不需要额外 JS。

## 编辑器工具栏与 Markdown 渲染

- `formatMarkdown` 对标题 / 列表 / 引用等行级语法按整行处理：多行选区逐行加前缀，先剥掉同族旧标记；插入后把选区或光标放回新内容，不再跳到文末。
- 列表由 `markdown.js` 的 `renderListBlocks` 按缩进解析，支持嵌套与空行分隔；链接和图片的 URL 允许一层成对括号。
- 工具栏最终形态：标题下拉（只有 H1–H6，排最前）+ 行内 5 个图标 + 列表与引用 4 个图标 + 插入下拉（代码块 / 表格 / 分割线 / 图片或文件）+ 文件管理器，共 12 个控件；下拉复用 `dropdown.js` 的 `<select>` 升级机制，选完把 `value` 重置为空，占位项用 `data-placeholder` 标记、不进菜单。
- macOS 下所有下拉（含 `<select>`）与右键菜单都必须走 `nativeMenuBridge.popup` 的系统 NSMenu；Windows / Linux 才用自绘菜单。`nativeSelectEntries` 负责把 `<select>` 选项转成菜单项。
- 外观设置新增 `backgroundBlur`（默认开）：关闭时移除 `mac-vibrancy` 类，主进程用 `applyWindowSurface` 把窗口 `vibrancy` 置空并设成主题底色。
- 系统设置新增 `backgroundRunning`（默认开，仅 macOS）：关闭后 `window-all-closed` 与三个 `handle*Closed` 不再在 macOS 提前 return，关闭主窗口即退出。
- 预览模式下工具栏只置灰会改正文的按钮与下拉，文件管理器仍可用。
- 新日志格式为 `[类别:级别] 动作：消息`，类别只用 `Desktop` / `Mobile` / `Sync`；构建脚本的自定义 `log()` 也要按此输出。

## Flatpak

- 运行态判断：`src/desktop/main/flatpak.js` 导出 `FLATPAK_ARG` 与 `isFlatpakRun()`（Linux 下检查 `FLATPAK_ID` 或 `/.flatpak-info`）；主进程把 `--esprin-nemo-flatpak` 传给渲染进程，`boot.js` 据此定义全局 `IS_FLATPAK_RUN`。不要只用 `process.platform` 判断 Flatpak。
- Flathub 优先：Flatpak 只通过 Flathub 分发，GitHub Releases 不再附带 `.flatpak`。`build/flatpak/` 是仓库内的清单、元数据与本地开发脚本；`flathub/` 是 Flathub 应用仓库的本地副本（已被 `.gitignore` 忽略），根目录放提交清单、`.desktop`、`.metainfo.xml`、图标、`flathub.json` 与每周更新工作流。提交清单额外带 `x-checker-data`，发版时把 `build/flatpak/` 的内容同步过去。
- App ID 是 `io.github.theoninesixy.EsprinNemo`，`package.json` 的 `build.appId` 也用它。Flathub 会用 app ID 反推 `github.com/<owner>/<repo>`，最后一段必须与 GitHub 仓库名一致；旧的 `esprin_nemo` 反推地址是 404，会被 `appid-url-not-reachable` 拒绝。
- 清单：`org.freedesktop.Platform` / `org.freedesktop.Sdk` / `org.electronjs.Electron2.BaseApp` 26.08；Electron 官方 zip、lucide npm 包与源码 tag tarball 都带固定 sha256。启动走 `type: script` 生成的 `electron-wrapper`（`zypak-wrapper /app/main/esprinnemo`），应用文件放在 `/app/main/resources/app`。
- 本地开发命令：`bun run flatpak:install` 用工作区源码把清单改成 `type: dir` 并安装 `.dev` 常驻版（应用菜单可见）；`bun run flatpak:start` 以 `.src` 为 ID 生成带 `NoDisplay=true` 的桌面入口，安装后启动，应用退出即卸载；两者的生成物放在 `dist/cache/flatpak/<dev|src>/`。`bun run flatpak:update` 按 `package.json` 与 `node_modules` 中 electron / lucide 的版本更新清单 URL，只对地址变化的条目重新下载计算 sha256，不碰其他内容。
- 桌面 socket 用 `--socket=wayland` + `--socket=fallback-x11` + `--share=ipc`，不要用裸 `--socket=x11`。
- 沙箱权限：只直接开放 `xdg-documents`；其他目录靠 Electron 在沙箱内自动使用 XDG 文件选择器门户，门户路径重启后可能需要重新选择。不要给 `xdg-config/autostart` 权限。
- 自启：Flatpak 下 `auto_launch.js` 的 `supportInfo()` 返回 `supported: false`，渲染层禁用开关并提示到系统设置里配置；其他平台不受影响。
- 更新：Flatpak 下 `updater.js` 完全停用检查与下载（`ensureCurrentRelease` / `checkForUpdates` / `update:get-info` / `update:check` 直接返回 `flatpak` 状态，`startDownload` 也有兜底）；渲染进程隐藏自动更新行、gh-proxy 行与检查 / 下载 / 安装按钮，只显示通过 Flathub 更新的说明。
- Flathub 提审前置：界面与元数据必须有英文（界面已是中文 / English 双语并默认跟随系统语言，词典在 `src/desktop/i18n/en_us.js`；metainfo 保持英文基准 + `zh-CN` 翻译，不再声明只有中文）；截图需为 Linux 原生、英文界面、不超过 1000×700（HiDPI 2000×1400）；仓库最早提交为 2026-09-25，开发历史过短可能被审核质疑。
- 字体：Flatpak 沙箱里的宿主字体在 `/run/host/fonts` 与 `/run/host/user-fonts`，已加入 `font_list.js`。
- 发版：清单的源码包必须指向包含当次改动的 tag，并同步 `sha256` 与 metainfo 的 `<releases>`；否则 Flathub 构建出来的版本会缺少运行适配。
- 旧 ID 升级兼容：app ID 从 `io.github.theoninesixy.esprin_nemo` 改为 `io.github.theoninesixy.EsprinNemo` 后，`package.json` 的 `build.nsis.guid` 固定为旧 ID 算出的 `217344c0-9180-5833-ac0e-9deb340ac19e`。NSIS 的 `APP_GUID` 默认是 `UUID.v5(appId, 50e065bc-3134-11e6-9bab-38c9862bdaf3)`，不固定就会让新安装包读不到旧 `Software\<GUID>` 注册表键，`$hasPerMachineInstallation` 判成 0，把原本的「所有用户」安装强制改成「仅当前用户」并装出第二份。固定 GUID 后安装目录、卸载项、升级判定跨 appId 连续；新版安装器会先调旧卸载器清掉旧文件与旧 AUMID 键再覆盖。改动 `guid` 等于放弃对更早版本的升级兼容，不要动它。
- 数据目录不受 app ID 影响：`data_path.js` 用硬编码的 `esprin_nemo`（Windows / macOS）与非 Flatpak 的 Linux `EsprinNemo`，`userData` 取 `productName`（未变），密钥也走同一配置目录；改 app ID 不需要迁移数据。
- Flatpak 数据目录：沙箱里 `$XDG_DATA_HOME` 就是 `~/.var/app/io.github.theoninesixy.EsprinNemo/data`，`getAppDataConfigDir()` 与 `getDefaultDataDir()` 在 `isFlatpakRun()` 为真时直接返回它，不再拼 `EsprinNemo` 与 `data` 两层，配置（`data_path.json`、`sync_state.json`、密钥）与笔记同层。不要给这两个函数加回非 Flatpak 的目录名拼接。

<!-- CODEGRAPH_START -->
## CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.

OpenCode puts the MCP server's key in front of each tool's name, so it lists this tool as `codegraph_codegraph_explore` where other agents list `codegraph_explore`; if the server is registered under another key, that key replaces the first `codegraph_`.
<!-- CODEGRAPH_END -->
