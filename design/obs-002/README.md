# OBS-002 Phase A · 观测台研究工作区设计

设计轮的成果，不是正式产品。这里的文件不进入观测台、网站或 npm 包，也不会被部署。

- [report.zh-CN.md](report.zh-CN.md)：设计报告（现状分析、参考调研、两套信息架构、推荐、渐进披露、布局规格、能力对照、Core 接口提案、实施拆分、风险、待决问题）。
- [prototype/](prototype/)：方案 B（研究档案式）的可操作原型。
- [checks/](checks/)：跑原型检查的脚本（全部页面冒烟、六条任务路径、六档宽度、CLS / 键盘 / 结构化无障碍、关键截图）。
- [tools/make-package.mjs](tools/make-package.mjs)：生成可以单独打开的原型副本（把下面 8 个文件复制进 `vendor/`）。

## 打开原型

用 Chrome 或 Edge 直接打开 `design/obs-002/prototype/index.html`（`file://`，双击即可）。不需要安装、网络或本地助手。

原型从 `tools/premium-dashboard/` 原样读取正式观测台的 4 个纯模块和 4 份合成示例：
`model.js`、`instruments.js`、`workbench.js`、`quota.js`、`sample/sample-data.js`、`sample/instruments-sample.js`、`sample/workbench-sample.js`、`sample/quota-sample.js`。
这些文件没有被修改。原型里看到的全部是合成数据；原型不调用任何模型，页面的 CSP 是 `connect-src 'none'`。

图版右上角的戳：「已有」= Core 或观测台现在就有；「部分」= 只有一部分；「提案」= 还没有，只演示交互。设置（目录底部“来源与设置”）里可以关掉戳、打开性能读数、切换到容器滚动做对照。

## 跑检查

检查脚本需要 Playwright（不是本仓库的依赖，装在 Node 能找到的任何地方即可）：

```
node design/obs-002/checks/smoke.mjs design/obs-002/prototype
node design/obs-002/checks/paths.mjs design/obs-002/prototype <输出目录> zh 1
node design/obs-002/checks/widths.mjs design/obs-002/prototype <输出目录> zh
node design/obs-002/checks/checks.mjs design/obs-002/prototype <输出文件.json>
node design/obs-002/checks/keyshots.mjs design/obs-002/prototype <输出目录> zh
```

## English

Design-round output for OBS-002 Phase A (Observatory research workspace). Not product code: nothing here ships
with the Observatory, the website or the npm package. Open `prototype/index.html` from a checkout; it reads the
Observatory's own pure modules and synthetic samples from `tools/premium-dashboard/`, unchanged, and calls no model.
