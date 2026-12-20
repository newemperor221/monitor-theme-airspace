# monitor-theme-airspace

[monitor](https://github.com/monitor-probe/monitor) 的现代航电玻璃座舱风格主题（`short: airspace`）。

## 特性

- **高清交互式全球航点雷达图（Natural Earth 50m）**：内置高精度矢量海岸线、真实岛屿与细腻国界线，支持 `GLOBAL / ASIA / EUROPE / AMERICAS` 一键区域聚焦缩放与分组自动联动、真实球面大圆航路弧线、常驻枢纽呼号与**卡片 ↔ 雷达双向目标锁定高亮**。
- **航电 PFD 汇总栏 & EICAS 刻度卡片**：右侧 4 组遥测仪表含多段集群健康刻条、峰值负载刻条与示波参考网格；节点列表支持**应答机条带卡片（内置 JetBrains Mono 等宽字体、EICAS 刻度条、三网延迟胶囊直出与悬停取景角标）**与**可排序紧凑航迹表**一键切换，点击卡片上的三网延迟条可一键直达详情页延迟图。
- **零依赖航电 SVG 遥测图表**：完整支持 CPU/内存/硬盘窗口均值与峰值摘要、对数坐标网络速率（含峰值带）、三网中位延迟/丢包摘要条、Smokeping 抖动带、Hampel 削峰与拖拽缩放。
- **座舱暗夜 / 日间航电双色模式**：支持后台设置默认外观，且不锁死 `/admin/` 同源主题偏好。
- **完整后台可配置项**（`theme.json`）：可控制雷达图开关、汇总区开关、航路汇聚中心、默认视图、默认配色、中文字体（零外链系统字体 / 可选思源黑体分片加载）、卡片三网延迟开关、公开备注（NOTAM）与续费信息显示。
- **轻量高效**：无重型图表库依赖，列表卡片采用视口外暂停渲染策略，200+ 节点保持流畅。

## 安装到 Hub

1. **手动安装**：将构建好的 `theme.tar.gz` 解压到 Hub 的 `--themes` 目录下的 `airspace/`（例如 `/opt/monitor/data/themes/airspace/`），然后在后台「主题」页启用，无需重启。
2. **从 GitHub 安装**：在 Hub 面板「主题」页点击「从 GitHub 安装」，粘贴 `https://github.com/newemperor221/monitor-theme-airspace` 即可一键安装和更新。

## 本地开发

```bash
npm install

# 方式一：使用内置官方兼容 Mock Hub 预览（无需运行真实 Hub，含 30 个模拟节点）
npm run dev:mock

# 方式二：代理到真实运行中的 Hub
MONITOR_HUB=https://hub.example.com npm run dev
```

构建与测试：

```bash
npm test
npm run build
```

## 许可

MIT
