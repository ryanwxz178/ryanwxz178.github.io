# 小件工坊 · Little Workshop

这是 [小件工坊](https://ryanwxz178.github.io/) 的独立桌面客户端分支。应用使用 Rust 与 [GPUI Kit](https://github.com/longbridge/gpui-kit) 绘制原生界面。按钮、选项、表单、预览与反馈沿用 Ant Design 的交互习惯。启动及所有内置示例均可离线使用，无需本地服务器、浏览器或 Node.js。依赖审计会拒绝引入 WebView 组件。

## 下载

[小件工坊桌面版 1.0.0](https://github.com/ryanwxz178/ryanwxz178.github.io/releases/tag/workshop-v1.0.0) 支持 Windows 10（1703 起）/ 11 x64、macOS 15+ 的 Apple 芯片或 Intel 处理器、Ubuntu 24.04 与 Fedora 44 的 x86_64 桌面。在发布页查看安装步骤与 SHA-256 校验值。Windows 安装程序未签名，系统可能显示未知发布者提示。

![小件工坊的原生工具首页](docs/home.png)

[PhotoCraft 图片编辑入口](docs/photocraft.png) · [游戏厅](docs/arcade.png)

## 工具

在搜索框输入关键词，按回车打开第一项。使用 Ctrl+K 搜索、Ctrl+Enter 处理、Ctrl+S 另存结果，macOS 上用 Command 替换 Ctrl。拖入文件或加载内置示例。另存操作遇到同名文件会生成新副本。

- 文件、文档、图片、二维码、字幕、时间、文本、数据处理在本机完成。视频编辑支持 H.264 MP4，视频修补支持保留 AAC 音轨。受保护 PDF 需要提供正确密码。
- 3D 数字人在 CPU 上运行关键点检测、形状拟合和纹理投影，可导出动画 GLB、头像、动图、视频和表情包。
- 桌面目录含 76 个工具和 54 款游戏。游戏厅的画面由 Rust 直接绘制，包含独立的三维相机、深度缓冲、物理模拟和本地合成音效。按 P 暂停和继续，R 重来，M 切换声音。网站另收录的两款第三方网页原版仅在浏览器提供。
- Game-Anything 游戏创作可以在原生界面内试玩、保存和重新打开游戏 ZIP。ZIP 内含项目配置、关卡和可单独编译的 Rust 命令行版。
- 安装包内含 [PhotoCraft 0.24.6](https://github.com/storytold/photocraft/releases/tag/v0.24.6) 的原生编辑器与 CLI。启动编辑器会打开独立的本机窗口，退出编辑器不影响其他工具。PhotoCraft 有自己的偏好设置，默认会向 GitHub 检查更新，可在编辑器偏好设置的「常规」中关闭。内置编辑器随小件工坊一起升级。
- AI 类工具中的提示词、配置和任务文件由本机生成。VideoLingo 翻译配音任务需要在已配置好的外部环境运行。
- 自选图片试衣需要逐次确认后将所选图片发至 Hugging Face 上的 FASHN 试衣服务。内置样片完全离线。读取公开 GitHub 仓库目录需要单次确认，仅读取指定仓库信息。本机文件不会作为仓库请求发送。
- 内置偏好只保存语言、显示选项、收藏和最近使用的工具 ID。可以在设置里关闭最近使用记录。

## 从源代码构建

使用 `rust-toolchain.toml` 指定的 Rust 工具链及平台原生编译器。macOS 构建使用完整 Xcode，运行主窗口需要支持 Metal 的图形设备，Windows 需要 MSVC 和 Windows SDK，Linux 的开发库与显示服务见 [原生构建工作流](.github/workflows/desktop.yml)。

```sh
cargo test --release --locked --lib --bins
cargo build --release --locked
python3 scripts/native-licenses.py
python3 tests/native.py target/release/little-workshop --binary-only
```

`--binary-only` 检查独立的主程序。打包时 `scripts/companion.py` 从上游发布页获取 PhotoCraft，根据 `packaging/photocraft.json` 核对文件大小和 SHA-256，再解包到应用目录。检查安装结果时去掉 `--binary-only`，测试会额外验证 PhotoCraft 的 PNG → PSD → PNG 往返。Windows 安装脚本为 `scripts/windows.ps1`，Linux 分别使用 `scripts/linux.sh` 和 `scripts/fedora.sh`。macOS 的两个架构使用同一版本的 SDK 构建。Intel 构建机同时编译 Apple 芯片版与其测试程序，本机 Apple 芯片运行原生测试。`scripts/macos.sh` 合并两个架构，收集两个目标的许可，在本地签名并公证。

## 回归测试与发布

[发布工作流](.github/workflows/release.yml) 只接受仓库维护者提交的 `release/approved.json`。先核对原生构建的四个平台结果、安装包摘要与本机 Mac 公证结果。给源码提交创建 `workshop-v版本号` 轻量标签，并将签名磁盘映像按文件名顺序拆成临时传输分支的 `disk.part-aa`、`disk.part-ab` 等小于 50 MiB 的文件。清单记录原生构建编号、源码提交、传输提交和四个安装包的 SHA-256。工作流拼回磁盘映像，在草稿中上传安装包并核对 GitHub 返回的所有摘要后发布。下载复核完成后即可移除传输分支。后续发布须使用新版本号。

在 macOS 上可使用 `cargo run --features visual-tests -- --self-test out/ui.json` 渲染仅含内置样本的窗口截图。请使用未占用的报告名。加入 `WORKSHOP_TEST_COMPACT=1` 可验证紧凑窗口。该测试功能在分发版中关闭。

游戏封面通过 `cargo run --release --example frames -- --all --covers` 和同一命令追加 `--en` 获得。`--bench` 输出单次模拟、绘图的平均耗时，不包含窗口合成。

## 第三方组件

Google GNM 与 MediaPipe 模型的来源、变更和许可见 [NOTICE](assets/face/NOTICE) 和 [Apache 2.0](assets/face/LICENSE)。其他依赖的版本及许可证随应用附带，PhotoCraft 原生分发包保留上游声明。
