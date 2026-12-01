# Changelog

## 0.1.0 — 2026-12-01

- 首个版本：本机五路探测（国内站点 ×3、出口 IP、DNS 解析来源、指定代理端口）。
- 结果分为 `已观测 / 未观测 / 超时 / 跳过`，不产出「分流通过」结论。
- 提供 `conversation.view` 面板、自包含结果卡 `/dsh-exit-proof/card`、原始 JSON `/dsh-exit-proof/report.json`。
- 结果卡默认脱敏出口 IP、DNS 解析器与系统 DNS 服务器；本机 `?full=1` 可看完整值。
- 零依赖构建；`node --test` 覆盖探测纯函数、host 路由、结果卡转义与卸载。
