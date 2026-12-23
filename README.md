# 薇信 · 私人阅读室

一款聊天界面的 macOS 阅读器。左侧书架按联系人排列，右侧每章显示为一条消息。滚动到章节末段会加载下一章，也可点「发送」继续阅读。右键图书可从书架移除。

## 安装

在 [GitHub Releases](https://github.com/h5517538/weixin-reader/releases/latest) 下载 arm64 DMG，打开后将「薇信」拖入「应用程序」。请先退出旧版。适用于 Apple 芯片 Mac，系统版本需为 macOS 13 或以上。当前安装包仅有本地临时签名，未经 Apple 公证，系统可能阻止首次打开。

1.2.0 起使用 Rust 本地服务与系统 WebKit。升级时请退出旧版，再用新 DMG 替换应用。书旗搜索与阅读另需本机安装 Google Chrome。搜索词会发送到相应书源，章节可用性取决于原站。请遵守原站使用条款和作品授权范围。

书架、导入和阅读进度保存在本机 WebKit 数据中。桌面版将正文缓存与界面更新存放在 `~/Library/Application Support/WeixinReader/`。本地服务仅监听 127.0.0.1 的 18763 端口。请保留导入文件原件。

## 更新

启动后自动检查 GitHub 最新正式版本，也可在「薇信」菜单点「检查更新…」。兼容的界面更新经 Ed25519 验签和用户确认后刷新生效。更新包仅包含 web 目录顶层的 HTML、CSS、JS 和 SVG 文件。原生程序、运行时和服务变更需重新安装 DMG。

## 从源码构建

使用 Apple 芯片 Mac、Xcode 命令行工具和 Rust 稳定版（已测试 1.94.1）。首次构建需要联网获取 Cargo.lock 中的依赖。

```sh
cargo test --locked
bash packaging/build.sh
```

产物位于 dist。仅调试网页可运行 `cargo run --release --locked`，以 Control+C 停止服务。

维护者用 `swift packaging/sign.swift 1.2.1 7 dist/reader-update.json` 为界面更新签名。参数依次为新版本号、最低兼容构建号、输出文件。将签名包与兼容的 DMG 和校验文件一起放入最新正式 Release。独立分支维护者需用 `swift packaging/sign.swift init` 创建自己的密钥，将输出的公钥和自己的发布地址写入 Updater.swift 后重新构建。请离线备份私钥，切勿提交。

## 数据与依赖

- 书目来自 [Project Gutenberg](https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv)，各作品保留原有版权及使用说明。
- 诗文来自 [chinese-poetry](https://github.com/chinese-poetry/chinese-poetry)，许可见 data/LICENSE。繁简字表来自 [OpenCC](https://github.com/BYVoid/OpenCC)，许可见 data/opencc-LICENSE。
- 窗口和界面更新由 Swift、AppKit 和 WebKit 实现。Rust 服务负责书目、正文、缓存和本地 HTTP 接口。依赖许可见 packaging/Rust-LICENSES.txt。
- 书旗适配器通过私有管道与独立的 Chrome 临时配置通信，不使用日常浏览器的登录信息。请将 Google Chrome 安装在 /Applications 下。

本项目是独立阅读器，与微信及各书源平台无隶属关系。
