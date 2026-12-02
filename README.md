# 嗡嗡桌宠

打字或移动鼠标时，桌宠会在桌面上跟着操作。首次启动默认显示嗡嗡，右键点击桌宠，在「外观」里可切换到八百、肥仔、阿泽或「新桌宠」。新桌宠随 v5.1.5 加入。

## 下载与安装

从 [GitHub Releases](https://github.com/lrwin-zhou/wengweng-desktop-pet/releases/latest) 下载对应系统的安装包。

| 系统 | 文件 | 安装方法 |
| --- | --- | --- |
| macOS，Apple 芯片 | `WengwengPet-5.1.5-macOS-arm64.zip` | 解压后将「嗡嗡桌宠.app」拖到「应用程序」，再打开 |
| Windows 10 / 11，x64 | `WengwengPet-5.1.5-Windows-x64-setup.exe` | 运行安装程序，按提示完成安装 |

macOS 安装包使用本地签名，未做 Apple 公证。Windows 安装包未签名，已在构建机完成解包校验，尚未在 Windows 实机安装验证。Windows 版依赖 Microsoft Edge WebView2 Runtime。系统缺少运行时，安装程序会尝试联网获取。[Tauri 安装前提](https://v2.tauri.app/start/prerequisites/)

### macOS 键鼠权限

鼠标能动但打字没有反应时，在「系统设置」→「隐私与安全性」下检查「输入监控」和「辅助功能」，为「嗡嗡桌宠」启用权限后退出并重新打开应用。也可以右键点击桌宠，在「系统」中查看键盘监听与权限诊断。[Apple 输入监控说明](https://support.apple.com/zh-cn/guide/mac-help/mchl4cedafb6/mac)

## 日常使用

- **切换角色**　右键点击桌宠，在「外观」中选择嗡嗡、八百、肥仔、阿泽或「新桌宠」。
- **键鼠联动**　打字时，小键盘会高亮对应键位并弹出键名。移动、点击和滚动鼠标时，小鼠标会做出相应动作。嗡嗡打字时抬眼，只移动鼠标时保持笑脸。阿泽打字时露齿笑，平时和只动鼠标时会翻白眼。新桌宠动鼠标时眯眼吐舌，打字时侧眼露齿笑，键鼠同时操作时优先显示打字表情。
- **休息和唤醒**　键盘和鼠标闲置 5 秒时，桌宠会闭眼并显示 Zzz。再次输入就会唤醒。
- **移动和调整**　拖动桌宠可改位置。右键菜单的「外观」可调尺寸和透明度，「系统」可重置位置或切换置顶。
- **音效和退出**　可通过状态栏或系统托盘的「陪伴与互动」调整键鼠音效。右键菜单底部有「退出」。

「嗡嗡桌宠」使用自己的应用标识和设置目录，可以和之前的四宠版并存。

## 从源码构建

安装 Node.js、Rust 和当前系统的 [Tauri 构建依赖](https://v2.tauri.app/start/prerequisites/)，在仓库根目录执行 `npm ci`。

在 Apple 芯片 Mac 上构建 `.app`。

```sh
npm run build:wengweng -- --bundles app
```

在 Windows x64 上构建 NSIS 安装包。

```powershell
npm run build:wengweng -- --target x86_64-pc-windows-msvc --bundles nsis
```

macOS 产物位于 `src-tauri/target/release/bundle/macos/`，Windows 产物位于 `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`。

## 项目来源

桌宠渲染和键鼠联动基于 [KuroCat](https://github.com/qianyiai/KuroCat)。仓库保留上游 [MIT 许可证](LICENSE)。
