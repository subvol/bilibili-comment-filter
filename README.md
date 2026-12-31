# 🛡 B站评论区关键词屏蔽（可视化设置·桌面版）

[![Version](https://img.shields.io/badge/version-5.1-fb7299)](./release-notes/v5.1.md)
[![Tampermonkey](https://img.shields.io/badge/Tampermonkey-Required-blue)](https://www.tampermonkey.net/)

一个用于屏蔽 B 站（bilibili.com）评论区指定关键词/用户的油猴脚本。
无论你是不想看AI大肥鱼还是纯@这类污染评论，这里都能满足你

##README可能有缺陷，Wiki页会有解释。如有缺漏欢迎提Issue!
本项目可能会有不足，详见[关于作者](#-关于作者)

深度穿透新版评论区 Shadow DOM 结构，图形界面管理屏蔽词，支持自定义主题配色与图标、分词作用域、TXT 导入导出。

## ✨ 功能特性

### 屏蔽功能
- **深度 Shadow DOM 穿透**：适配新版 B 站评论区（`bili-comments` / `bili-comment-thread-renderer` 组件），逐层递归扫描
- **两种屏蔽方式**：直接隐藏 / 模糊显示（点击模糊评论可临时查看原文）
- **每词独立作用域**：每条屏蔽词可单独设置为「全部 / 仅评论内容 / 仅用户名」
- **滚动加载适配**：MutationObserver + 定时补扫，翻页/展开楼中楼的新评论自动处理

### 管理界面
- **图形化设置面板**：左上角 🛡 悬浮按钮，点按钮打开面板
- **TXT 导入 / 导出**：一键备份/迁移屏蔽词列表
- **配置持久化**：刷新/重启浏览器不丢失

### 🎨 自定义
- **主题配色**：主色 / 面板背景 / 文字颜色自由搭配，取色器拖动实时预览
- **自定义图标**：悬浮按钮支持 base64 图片（`data:image/...`）或任意 emoji

## 📦 安装

### 前置要求
- 桌面版浏览器：Chrome / Edge / Firefox
- 已安装 [Tampermonkey](https://www.tampermonkey.net/) 扩展

### 方式一：一键安装（推荐）
👉 [点击安装最新版](https://github.com/subvol/bilibili-comment-filter/releases/latest)

> Chrome/Edge 若无法直接跳转安装：扩展管理 → Tampermonkey → 详情 → 允许访问 raw.githubusercontent.com；或开启浏览器开发者模式后重试。

### 方式二：手动安装
1. 打开 最新版本的仓库文件夹，复制版本.user.js全部代码
2. Tampermonkey → 添加新脚本 → 粘贴 → `Ctrl+S` 保存
3. 打开任意 B 站视频页，左上角出现 🛡 按钮即安装成功

> ⚠️ 升级时直接覆盖旧版脚本代码即可，配置无缝继承（旧版数据自动迁移）。

## 🚀 使用说明

### 添加屏蔽词
1. 点击左上角 🛡 按钮 → 「屏蔽词」页
2. 输入关键词，选择作用域（全部 / 仅内容 / 仅用户名），回车或点「添加」
3. 列表中每条词的下拉框可随时修改作用域，即时生效

### 导入 / 导出
- **导出**：点「导出 TXT」，得到 `bili_block_words.txt`，每行格式 `关键词|scope`（scope 为 `both` / `content` / `user`）
- **导入**：点「导入 TXT」选择文件；兼容纯关键词行（默认「全部」），自动去重

### 自定义主题
切换到「主题」页：取色器调配色实时生效；图标框粘贴 base64 图片地址或输入 emoji，点「应用图标」。

## 📸 效果预览

| 屏蔽效果 | 屏蔽效果 |
|:---:|:---:|
| ![屏蔽效果1](./docs/screenshots/blocked-1.png) | ![屏蔽效果2](./docs/screenshots/blocked-2.png) |

| 设置界面 | 设置界面 |
|:---:|:---:|
| ![屏蔽词管理](./docs/screenshots/panel-keywords.png) | ![自定义主题](./docs/screenshots/panel-theme.png) |

## 🤝 反馈与贡献

- **发现问题**：评论没被屏蔽、按钮消失、面板异常等，请先在控制台运行 `bwDebug()`，
  把输出连同**出问题的视频链接**一起发到 [Issues](https://github.com/subvol/bilibili-comment-filter/issues)，
  有这些信息一般一次就能定位
- **功能建议 / 使用交流**：欢迎开 [Discussions](https://github.com/subvol/bilibili-comment-filter/discussions)，
  想加新功能、新站点适配都可以聊
- **欢迎 PR**：修复、新功能、文档改进都接受，提交前简单说明改动动机即可

### 🙋 关于作者

我是一名广州初三学生，在校住宿，临近中考，空闲时间很少（基本只有周末能上线），
所以 Issue / PR 的回复和合并可能延迟几天，请不要着急，看到会第一时间处理。

另外说明：本脚本的代码主要由 GLM 开发编写，我负责提需求、测试和迭代方向——
如果你发现代码里有写得不妥的地方，欢迎直接提 PR 改进，或者开 Issue 指出来 🙏


## 🛠 技术实现（给开发者）

B 站新版评论区是多层嵌套的 Shadow DOM（Web Components）：

```
bili-comments
└── #shadow-root
    └── bili-comment-thread-renderer   ← 屏蔽目标（display:none）
        └── #shadow-root
            ├── bili-comment-user-info
            │   └── #shadow-root → #user-name        ← 用户名文本
            └── bili-comment-renderer
                └── #shadow-root
                    └── bili-rich-text
                        └── #shadow-root → #contents ← 评论正文
```

| 模块 | 实现 |
|------|------|
| 深度遍历 | `deepCollect` / `deepQuery` 递归进入每一层 `el.shadowRoot` |
| 文本提取 | 按固定组件路径读取正文（`#contents`）与用户名（`#user-name`） |
| 屏蔽执行 | 对 thread-renderer host 设置 `display:none` |
| 变化监听 | MutationObserver（主文档）+ 1.5s 定时全量补扫 |

### 调试
评论区加载后，控制台输入 `bwDebug()`，输出评论组件数、命中数与样本文本。

## 📋 更新日志

见 [release-notes](./release-notes) 目录。

## ❓ FAQ

**Q：按钮出现了但评论没被屏蔽？**
A：先滚动到评论区让评论加载出来。仍不生效则控制台运行 `bwDebug()`，把输出发到 Issues。

~~**Q：「仅用户名」屏蔽不生效？**~~
~~A：……可临时把该词改为「全部」范围兜底。~~

**Q：屏蔽词加了但评论没消失？**
A：先滚动到评论区让评论加载出来；仍不生效则控制台运行 `bwDebug()`，
把输出发到 Issues（重点看「首个评论文本样本」是否有内容）。


**Q：手机能用吗？**
A：当前只适配桌面版网页，未做移动端专项适配。

**Q：支持正则吗？**
A：暂不支持，当前为子串匹配。有需求欢迎提 Issue。

## 📝 许可证
[MIT + No Capture License (MITNC-1.1)](./LICENSE)

**声明**：本脚本仅供个人学习和使用，请勿用于违反 B 站社区规则或法律法规的用途。B 站相关商标归其权利人所有。
