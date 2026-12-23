小件工坊 1.0.0 使用 Rust 和 GPUI Kit 绘制原生界面。包含 76 个工具、54 款本地游戏和独立窗口的 [PhotoCraft 0.24.6](https://github.com/storytold/photocraft/releases/tag/v0.24.6) 图片编辑器。无需注册、浏览器或本地服务器。中文、英文界面可在设置中切换。两个中文专用工具仅在中文界面显示。

[工具首页](https://github.com/ryanwxz178/ryanwxz178.github.io/blob/codex/workshop-desktop/docs/home.png) · [图片编辑入口](https://github.com/ryanwxz178/ryanwxz178.github.io/blob/codex/workshop-desktop/docs/photocraft.png) · [游戏厅](https://github.com/ryanwxz178/ryanwxz178.github.io/blob/codex/workshop-desktop/docs/arcade.png)

### 安装

| 平台 | 安装包 | 操作 |
| --- | --- | --- |
| Windows 10（1703 起）/ 11 x64 | [EXE](https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v1.0.0/LittleWorkshop-1.0.0-windows-x64-setup.exe) | 双击安装到当前账户。安装程序未签名，SmartScreen 可能提示未知发布者。 |
| macOS 15 或更高版本 | [DMG](https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v1.0.0/LittleWorkshop-1.0.0-macos-universal.dmg) | 支持 Apple 芯片和 Intel。打开磁盘映像，把小件工坊拖到“应用程序”。已用 Developer ID 签名并通过 Apple 公证。 |
| Ubuntu 24.04 x86_64 | [DEB](https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v1.0.0/LittleWorkshop-1.0.0-linux-amd64.deb) | 用应用中心安装，或在下载目录运行下方命令。 |
| Fedora 44 x86_64 | [RPM](https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v1.0.0/LittleWorkshop-1.0.0-linux-x86_64.rpm) | 用软件中心安装，或在下载目录运行下方命令。 |

Linux 需要 X11 或 XWayland 以及可用的 Vulkan 驱动。请按发行版选择一条命令，让系统包管理器安装依赖。

```sh
# Ubuntu 24.04
sudo apt install ./LittleWorkshop-1.0.0-linux-amd64.deb
# Fedora 44
sudo dnf install ./LittleWorkshop-1.0.0-linux-x86_64.rpm
```

从下方下载 `SHA256SUMS.txt` 核对安装包。在 Windows 上运行 `Get-FileHash .\LittleWorkshop-1.0.0-windows-x64-setup.exe`，在 macOS 上运行 `shasum -a 256 LittleWorkshop-1.0.0-macos-universal.dmg`，在 Linux 上运行 `sha256sum --ignore-missing -c SHA256SUMS.txt`。

### 使用

- 用 Ctrl+K 搜索工具，Ctrl+Enter 处理，Ctrl+S 另存。Mac 使用 Command 键。PhotoCraft 从图片编辑工具内启动。它默认向 GitHub 检查更新，可在编辑器偏好设置的「常规」中关闭自动检查。更新内置编辑器时请安装新版小件工坊。
- 文件、文档、视频和游戏在本机运行。视频编辑主要支持 H.264 MP4。两个仅提供网页原版的第三方游戏保留在[网站](https://ryanwxz178.github.io/games.html)。
- 没有硬件图形加速时，PhotoCraft 可能提示切换到 CPU 渲染。选择“继续使用 CPU”即可编辑。
- 在线试穿自选图片会先取得确认，再发送至 Hugging Face 的 FASHN 服务。读取 GitHub 目录也需要确认。VideoLingo 可导出任务文件，翻译与配音需另备运行环境。
- [原生源码](https://github.com/ryanwxz178/ryanwxz178.github.io/tree/workshop-v1.0.0) · [网页版工具箱](https://ryanwxz178.github.io/)

### Little Workshop 1.0.0

The desktop app has native GPUI controls, 74 English tools, two additional Chinese tools, 54 games and the native PhotoCraft editor. No browser or local server is required. Use Ctrl+K or Command+K to search. PhotoCraft checks GitHub for updates by default. You can turn this off under **Preferences → General → Automatically Check for Updates**. On a software graphics adapter, select **Keep Using CPU** to continue editing. Local files stay on your computer unless you confirm an online fitting request for selected photos. Reading public GitHub repositories also asks first. VideoLingo exports a job for a separately configured environment.

Choose the Windows 10 (1703+) or 11 x64 setup (unsigned, so SmartScreen may warn), the signed and notarized macOS 15+ universal DMG (drag the app to Applications), or an x86_64 package for Ubuntu 24.04 or Fedora 44. Linux requires X11 or XWayland and a Vulkan driver. Use the commands above for your distribution. Compare your download to `SHA256SUMS.txt`.
