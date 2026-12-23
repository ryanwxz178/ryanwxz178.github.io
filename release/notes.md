小件工坊 1.1.0 使用 Rust 和 GPUI Kit 绘制原生界面。包含 76 个工具、56 款本地游戏和独立窗口的 [PhotoCraft 0.24.6](https://github.com/storytold/photocraft/releases/tag/v0.24.6) 图片编辑器。无需注册、浏览器或本地服务器。中文、英文界面可在设置中切换。两个中文专用工具仅在中文界面显示。

### 新增

- 游戏厅新增「鱼了个鱼」与「合成大西瓜」两款原生游戏，分别提供六档难度和水果合成玩法。两款中文游戏现在与网站同名，全部 56 款游戏均可离线游玩。
- 启动时自动读取公开更新清单。发现新版本后，窗口顶部会显示版本号和更新说明，并提供当前平台安装包的「下载新版本」按钮；「更新说明」打开正式发布页。
- 设置页新增「软件更新」，应用菜单新增「检查更新…」，可随时手动检查。检查只读取公开清单，不上传个人数据；新安装包由系统浏览器下载，不会在后台静默安装。
- Linux 修订包支持原生 Wayland 与 X11，可使用 Vulkan、OpenGL 或 Mesa 软件渲染；Windows 打包流程加入可选的代码签名校验。

[工具首页](https://github.com/ryanwxz178/ryanwxz178.github.io/blob/codex/workshop-desktop/docs/home.png) · [图片编辑入口](https://github.com/ryanwxz178/ryanwxz178.github.io/blob/codex/workshop-desktop/docs/photocraft.png) · [游戏厅](https://github.com/ryanwxz178/ryanwxz178.github.io/blob/codex/workshop-desktop/docs/arcade.png)

### 安装

| 平台 | 安装包 | 操作 |
| --- | --- | --- |
| Windows 10（1703 起）/ 11 x64 | [EXE](https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v1.1.0/LittleWorkshop-1.1.0-windows-x64-setup.exe) | 双击安装到当前账户。安装程序未签名，SmartScreen 可能提示未知发布者。 |
| macOS 15 或更高版本 | [DMG](https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v1.1.0/LittleWorkshop-1.1.0-macos-universal.dmg) | 支持 Apple 芯片和 Intel。打开磁盘映像，把小件工坊拖到“应用程序”。已用 Developer ID 签名并通过 Apple 公证。 |
| Ubuntu 24.04 x86_64 | [DEB](https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v1.1.0/LittleWorkshop-1.1.0-linux-amd64.deb) | 用应用中心安装，或在下载目录运行下方命令。 |
| Fedora 44 x86_64 | [RPM](https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v1.1.0/LittleWorkshop-1.1.0-linux-x86_64.rpm) | 用软件中心安装，或在下载目录运行下方命令。 |

Linux 支持 Wayland 或 X11，可使用 Vulkan、OpenGL 或 Mesa 软件渲染。请按发行版选择一条命令；系统会安装所需的 Mesa 组件。

```sh
# Ubuntu 24.04
sudo apt install ./LittleWorkshop-1.1.0-linux-amd64.deb
# Fedora 44
sudo dnf install ./LittleWorkshop-1.1.0-linux-x86_64.rpm
```

从 Release 附件下载 `SHA256SUMS.txt` 核对安装包。在 Windows 上运行 `Get-FileHash .\LittleWorkshop-1.1.0-windows-x64-setup.exe`，在 macOS 上运行 `shasum -a 256 LittleWorkshop-1.1.0-macos-universal.dmg`，在 Linux 上运行 `sha256sum --ignore-missing -c SHA256SUMS.txt`。已有 1.0.0 可直接运行新安装包升级。

### 使用

- 用 Ctrl+K 搜索工具，Ctrl+Enter 处理，Ctrl+S 另存。Mac 使用 Command 键。PhotoCraft 从图片编辑工具内启动。它默认向 GitHub 检查更新，可在编辑器偏好设置的「常规」中关闭自动检查。更新内置编辑器时请安装新版小件工坊。
- 文件、文档、视频和游戏在本机运行。视频编辑主要支持 H.264 MP4。两款网页原版仍可在[网站](https://ryanwxz178.github.io/games.html)游玩；桌面版也收录了同名的原生游戏。
- 没有硬件图形加速时，PhotoCraft 可能提示切换到 CPU 渲染。选择“继续使用 CPU”即可编辑。
- 在线试穿自选图片会先取得确认，再发送至 Hugging Face 的 FASHN 服务。读取 GitHub 目录也需要确认。VideoLingo 可导出任务文件，翻译与配音需另备运行环境。
- [原生源码](https://github.com/ryanwxz178/ryanwxz178.github.io/tree/workshop-v1.1.0) · [网页版工具箱](https://ryanwxz178.github.io/)

### Little Workshop 1.1.0

The desktop app has native GPUI controls, 74 English tools, two additional Chinese tools, 56 games and the native PhotoCraft editor. No browser or local server is required. **YuLeGeYu** and **DaXiGua** now join the offline native arcade with six difficulty presets and fruit merging.

At launch, Little Workshop reads a public update manifest. When a newer version exists, a banner shows its version and notes with a **Download update** button for this platform's installer; **Release notes** opens the GitHub release. **Settings → Software update** and the app menu's **Check for updates…** check immediately. Only the public manifest is requested; no personal data is sent. The installer opens in your browser and is never installed silently.

Linux packages support Wayland and X11 with Vulkan, OpenGL or Mesa software rendering. Choose the Windows 10 (1703+) or 11 x64 setup (unsigned, so SmartScreen may warn), the signed and notarized macOS 15+ universal DMG (drag the app to Applications), or an x86_64 package for Ubuntu 24.04 or Fedora 44. Compare your download to `SHA256SUMS.txt`.
