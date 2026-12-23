[English](./README.md) | 简体中文


<div align= "center">
<img align="center" width=200 src="./public/logo.png" />
</div>

<div align="center">
    <h1>Rubick</h1>
    <img alt="累计下载数" src="https://img.shields.io/github/downloads/rubickCenter/rubick/total" />
    <a href="https://github.com/rubickCenter/rubick/releases"><img alt="最新发布版本" src="https://img.shields.io/github/package-json/v/rubickCenter/rubick" /></a>
    <a href="https://github.com/rubickCenter/rubick/actions"><img alt="github action 构建" src="https://img.shields.io/github/actions/workflow/status/rubickCenter/rubick/main.yml" /></a>
    <a href="https://github.com/rubickCenter/rubick/blob/master/LICENSE"><img alt="许可证" src="https://img.shields.io/github/license/rubickCenter/rubick" /></a>
    <a href="https://github.com/rubickCenter/rubick/stargazers"><img alt="github 收藏数" src="https://img.shields.io/github/stars/rubickCenter/rubick?style=social" /></a>
    <a href="https://gitee.com/monkeyWang/rubick"><img alt="gitee 镜像源" src="https://img.shields.io/badge/Gitee--yellow.svg?style=social&logo=data:image/svg+xml;base64,PHN2ZyB0PSIxNTc0ODM3MTM4ODM3IiBjbGFzcz0iaWNvbiIgdmlld0JveD0iMCAwIDEwMjQgMTAyNCIgdmVyc2lvbj0iMS4xIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHAtaWQ9IjE3NzAiICAgICB3aWR0aD0iMTYiIGhlaWdodD0iMTYiPiAgICA8cGF0aCBkPSJNODkxIDQyOC44SDQ2NS44Yy0yMC40IDAtMzcgMTYuNS0zNyAzN3Y5Mi40YzAgMjAuNCAxNi41IDM3IDM3IDM3aDI1OC45YzIwLjQgMCAzNyAxNi42IDM3IDM3djE4LjRjMCA2MS4zLTQ5LjcgMTEwLjktMTEwLjkgMTEwLjlIMjk5LjRjLTIwLjQgMC0zNy0xNi42LTM3LTM3VjM3My4yYzAtNjEuMyA0OS43LTExMC45IDExMC45LTExMC45aDUxNy42YzIwLjQgMCAzNy0xNi41IDM3LTM3bDAuMS05Mi4zYzAtMjAuNC0xNi41LTM3LTM3LTM3SDM3My4zQzIyMC4yIDk2IDk2IDIyMC4yIDk2IDM3My4zVjg5MWMwIDIwLjQgMTYuNiAzNyAzNyAzN2g1NDUuNEM4MTYuMiA5MjggOTI4IDgxNi4zIDkyOCA2NzguNFY0NjUuOGMwLTIwLjQtMTYuNi0zNy0zNy0zN3oiICAgICAgICAgIGZpbGw9IiNkODFlMDYiIHAtaWQ9IjE3NzEiPjwvcGF0aD48L3N2Zz4=" /></a>
</div>

<div align= "center">
<img align="center" src="https://picx.zhimg.com/80/v2-f8fe09ef125dac5fdcbef3fe00f92b21_720w.png" />
</div>

开源的插件化桌面端效率工具箱。插件是基于 npm 进行安装和卸载，非常轻便。插件数据支持 webdav 多端同步，非常安全。支持内网部署，可二次定制化开发，非常灵活。

## 获取 rubick
下载最新的安装包：

* [Rubick Mac OS](https://github.com/rubickCenter/rubick/releases)
* [Rubick Windows](https://github.com/rubickCenter/rubick/releases)
* [Rubick Linux](https://github.com/rubickCenter/rubick/releases)

## 使用文档

[Rubick 官网](https://rubick.vip)

[Rubick Docs](https://rubickCenter.github.io/rubick/)

## 如何使用 rubick

安装后，默认按 Alt/Option+R 呼出 Rubick。输入关键词可查找应用和插件功能；按 ↑ / ↓ 选择，回车打开，或按 macOS 的 ⌘1–9（Windows / Linux 的 Ctrl+1–9）直接打开前 9 项。打开插件后，可按 ⌘D / Ctrl+D 分离为独立窗口。

搜索框内按空格可继续输入多词短语。「偏好设置 → 基本设置 → 高级」可切换「图标模式 / 列表模式」、修改分离快捷键，以及选择是否显示最近使用。也可从启动器的三点菜单「运行设置 → 搜索框模式」快速切换。点击右上角 Rubick 图标打开管理中心。

## 支持能力
- [x] 基于 npm 包模式的插件管理，安装插件和安装 npm 包一样简单
- [x] 支持 webdav 多端数据同步，真正的数据安全同步
- [x] 独一无二的系统插件模式，让插件成为 rubick 的一部分
- [x] 支持快速启动本地 app、文件、文件夹
- [x] 支持企业化内网部署
- [x] 支持多语言


## 核心功能展示
### 1. 搜索系统应用
支持拼音和缩写来搜索系统安装应用：

![](https://pic1.zhimg.com/80/v2-70c105ff7fb1e955fc67ffa5a5564092_720w.gif)

### 2. UI类插件安装
点击搜索框右侧 `rubick` 图标，进入插件市场，选择所需插件，点击下载按钮即可下载，下载完成后在已安装 tab 下可以找到安装插件。
安装完成后，输入插件呼起命令即可使用对应插件：

![](https://pic1.zhimg.com/80/v2-5906bba20fe0a67f9e7a5a8c11341305_720w.gif)

### 3. 系统类插件安装
系统插件安装方式和UI类一样，在插件市场选择`系统分类`，寻找适合自己的系统插件安装即可。

```
系统插件安装成功后，需要重启 rubick 才能生效
```

### 4. 基于 webdav 的多端数据同步
在 `rubick` 内搜索`偏好设置` 进入 `账户和设置` -> `多端数据同步`；即可对 `rubick` 插件使用数据进行 `导出` 和 `导入`。

![](https://pic1.zhimg.com/80/v2-ff85793741e4dff82a729d3eb3d41551_720w.png)

### 5. 插件管理、导入和前往文件夹

点击启动器右上角的 Rubick 图标进入管理中心。在左侧选择「插件市场」浏览分类，也可以直接查看已安装插件和「所有功能」。

在左侧打开「从其他软件导入」，Rubick 会扫描本机的 uTools 插件。勾选要导入的插件，或使用「全选可导入插件」，再点击「导入所选插件」。uTools 开发者工具会自动忽略，无法识别的插件不能选择。已导入的插件可以重新勾选：Rubick 会删除并重新安装自己的旧副本，不会清空 Rubick 数据库中的插件数据；如果替换失败会恢复原副本。导入不修改 uTools 原文件，也不会迁移其账号或插件数据。部分依赖 uBrowser、AI、账号服务或原生模块的功能可能无法运行。

在启动器输入以 `/` 开头的路径（如 `/Applications`），即可选择「前往文件夹」。也可从右上角的「… → 前往文件夹…」手动选择目录。要查看某个插件的安装位置，在插件详情中点击「前往文件夹」。

- **macOS 多桌面**：用快捷键或菜单栏唤出时，启动器会在鼠标所在显示器的当前桌面显示，包括全屏应用所在的空间。分离的插件窗口仍留在各自的桌面，无需更改「调度中心」设置。
- **启动器动效**：唤出时淡入并轻微放大，收起时反向退出。「偏好设置 → 基本设置 → 高级」可关闭拖动窗口的惯性与边缘回弹。系统开启「减少动态效果」时，启动器保留淡入淡出，不做缩放，窗口拖动也不带惯性。
- **快捷启动**：在插件里开启快捷启动后，可从启动器「… → 快捷启动」运行，也可以搜索插件设置的唤醒词。重新导入同一个插件时，会保留它已注册且未与新版清单冲突的快捷指令。
- **在光标处插入**：在 macOS 上，先将光标放在目标输入框，再唤出 Rubick 运行「随机生成虚假数据」的快捷指令。Rubick 会在焦点回到原应用后粘贴结果。自动粘贴需要在「系统设置 → 隐私与安全性 → 辅助功能」中允许 Rubick；若焦点没有回到原应用、缺少权限，或在分离窗口运行，可手动粘贴剪贴板中的结果。
- **分类筛选**：输入关键词后，可在搜索框下切换「全部、应用、文件、文件夹、插件」。文件和文件夹来自「偏好设置 → 本地启动」中添加的项目，不扫描整块磁盘。方向键、回车和数字快捷键均以当前分类的结果为准。
- **搜索排序**：应用名称和插件指令按完全匹配、名称开头、单词开头、词中包含、拼音匹配排序；仅能处理输入文本的插件排在名称匹配之后。例如输入 `ter` 时，`Terminal` 会排在 `Print Center` 和 `Digital Color Meter` 前面。
- **记住上次搜索**：隐藏启动器后，默认在 30 秒内再次唤出会恢复搜索词，不会被剪贴板自动填入覆盖。搜索词只暂存在内存中，不包括插件输入和剪贴板内容。在「偏好设置 → 基本设置 → 高级」可单独关闭或调整保留时长，与剪贴板填入时限互不影响。
- **处理剪贴板文本**：在空的启动器搜索框粘贴文本后，原文显示为左侧标签，右侧可筛选能处理它的插件。点标签上的编辑图标可调整原文；修改只用于这次处理，不会覆盖系统剪贴板。在 macOS 或 Windows 上，可在「偏好设置 → 基本设置 → 高级」开启「自动填入剪贴板内容」并选择时限（5 秒至 10 分钟，默认 30 秒）。Rubick 只在打开启动器时读取符合时限的内容，不保存剪贴板历史，也不会把开启前已有的内容当作新复制。手动粘贴不受时限限制。
- **变量命名**：已适配 uTools「变量命名方式兼大小写转换」v1.0.2。搜索「变量」后输入变量名，或粘贴原文后选择「将变量名转换为」。用 ↑/↓ 和 Enter 选择结果。macOS 会在确认焦点回到原应用且有辅助功能权限时自动粘贴，否则可以手动粘贴。
- **uTools 宿主兼容**：对已核对版本的聚合翻译、批量重命名、Markdown 笔记、计算稿纸、备忘快贴和网页快开提供启动版本适配。Rubick 提供本地异步数据库、文件图标与拖出、屏幕取色等接口；依赖 uTools 账号、云端 OCR、AI、前台文件管理器触发、媒体原生模块或完整 uBrowser 自动化的功能不等同于原环境。

## 关联仓库

[Rubick 插件仓库](https://gitee.com/rubick-center)

[Rubick 插件数据库](https://gitcode.net/rubickcenter/rubick-database)

[Rubick Plugin CLI](https://github.com/rubickCenter/rubick-plugin-cli)

## 赞助
### 1. 加入知识星球
我们在知识星球积累了大量的关于 rubick 的知识和常见问题，您可以付费加入我们的知识星球来一起讨论。我们将随时解答！

<img width=400 src=https://picx.zhimg.com/80/v2-6deabf65175d18080439ef813102d18c_720w.png />

### 2. 打赏喝杯咖啡
如果项目对你有帮助，可以请我喝杯咖啡赞赏！

<div align= "left">
<img width="180" src="https://picx.zhimg.com/80/v2-911d249dc454f3460451a4e1ecceeb14_720w.png">
<img width="180" src="https://picx.zhimg.com/80/v2-3160247d6099053405e6cd2cb6afb5e5_720w.png">
</div>

## 反馈
对本项目有兴趣或者想要交流学习的同学可以扫码加下面的微信，备注 rubick，帮助我们更好的成长：

![image](https://user-images.githubusercontent.com/21073039/127327603-9796f246-ee4b-4950-a69d-ce3205ec9569.png)

## 贡献
This project exists thanks to all the people who contribute. [[Contribute](https://github.com/rubickCenter/rubick/graphs/contributors)]. <a href="https://github.com/rubickCenter/rubick/graphs/contributors"><img src="https://opencollective.com/rubick/contributors.svg?width=890&button=false" /></a>

## License
This project is licensed under the MIT License - see the [LICENSE](https://github.com/rubickCenter/rubick/blob/master/LICENSE) file for details.

