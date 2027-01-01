# 千恋＊万花 · 小米手环移植版

> 📦 [hezdaaa 的 gal 移植合集](https://github.com/hezdaaa/hezdaaa-gal-ports) · [下载 Releases](https://github.com/hezdaaa/hezdaaa-gal-ports/releases) · [通用移植指南](https://github.com/hezdaaa/hezdaaa-gal-ports/blob/main/移植指南.md)

## 版本选择

| 版本 | 分支 | 说明 |
|---|---|---|
| **新版（推荐）** | [`new`](https://github.com/hezdaaa/qlwh-mibandported/tree/new) | 重制播放器：分块加载、存读档、流程图、CG/立绘鉴赏、后日谈、快进快退 |
| **旧版** | `main`（当前） | 早期播放器与转换工具；为兼容已有链接保留，不再更新 |

新版源码在 `new` 分支；当前 `main` 保留旧版源码、转换工具和旧版安装包。两版的构建方式相同：

```bash
npm install
npx aiot build
npx aiot release
```

## 数据（新版）

| 项目 | 值 |
|---|---|
| 剧本 | 55,861 页 / 112 个分块 |
| 路线 | 6 位女主 + 各自后日谈 |
| 包体 | release 约 23.5 MB |

## 下载

安装包统一发布在合集的 [Releases](https://github.com/hezdaaa/hezdaaa-gal-ports/releases)。

## 说明

通用移植方法、踩坑记录、新作 checklist 统一放在合集仓库的 [移植指南](https://github.com/hezdaaa/hezdaaa-gal-ports/blob/main/移植指南.md)，本仓库只保留本作品相关源码。

## ⚠️ 免责声明

个人学习/技术研究用途的非官方移植，与原作公司/发行方无关。游戏素材版权归原权利人所有；仓库内图片为手环分辨率/压缩后的测试资源，禁止商业用途、公开传播与再分发获利。请确保已合法购买正版原作。侵权请联系 **hezdaaa@gmail.com** / **307045479@qq.com**，作者会第一时间处理。

## 📄 许可

- **代码**采用 [MIT License](./LICENSE)。
- **游戏素材**版权归制作公司/发行方，不在 MIT 许可范围内，仅作个人学习/测试用途。
