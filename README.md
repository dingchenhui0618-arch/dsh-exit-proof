# dsh-exit-proof

[![CI](https://github.com/dingchenhui0618-arch/dsh-exit-proof/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/dingchenhui0618-arch/dsh-exit-proof/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

给 DeepSeek Harness 的**本机出口证据卡**：在当前机器上跑一组可复现的探测——国内站点连通性、出口 IP、DNS 解析来源、指定代理端口——把结果渲染成一张能贴进对话、能截图、能下载 JSON 的证据卡。

**它只写「本机这一次看到了什么」，不写「手机侧分流已生效」。**

> 用着还行的话，点个 ⭐ 就够了——插件市场的「搜插件」按 GitHub star 排序。

## 先看边界

| 这张卡能说明 | 这张卡不能说明 |
|---|---|
| 这一次，本机到几个国内站点有没有拿到 HTTP 响应 | 手机连上同一个 Wi-Fi 后会不会走同一条路径 |
| 公开端点看到的本机出口 IP、地理回显 | 路由器上的分流规则有没有命中 |
| DNS 解析链末端回显的解析器地址 | 上游没有 DoH、代理或 TUN 改写 |
| 指定代理端口是否接受 TCP、能否完成 CONNECT | 某个域名一定走了代理 |

证据卡顶部有一句硬性声明：**仅代表本机，不代表手机侧分流已生效。** 这句话不是免责装饰，而是这个插件的产品边界——它刻意不产出「分流通过 / 分流失败」的结论。

## 为什么做

手机连家里的 Wi-Fi 之后，「自动分流」平时只能靠手感：开个网站看卡不卡、查个 IP 落在哪。规则一多，没人能说清哪个域名到底命中了哪条规则。生态里已有 **读取 Clash / Mihomo 配置做静态推演** 的工具（例如 `dsh-split-check`、`dsh-split-proof`），它们回答「按配置应该走哪条路」；但配置正确不等于运行时路径正确，而且它们明确不联网、不访问手机。

这个插件补的是另一半：**从本机真的发请求、真的连端口、真的解析域名，只记录观测值。** 它不读别人的配置，也不替用户猜规则。

> 方向来源：`dsh-plugin-daily` 里提出过这个设想，当时标注为「无直接证据」。本仓库交付的是一次可复现实现与自检，**不把这条提案写成已经验证的生态需求**。

## 四类探测

| 组 | 做什么 | 证据字段 |
|---|---|---|
| 国内站点 | 对 3 个目标各发一次 HTTPS GET（默认百度 / 淘宝 / 腾讯） | HTTP 状态码、耗时 |
| 出口 IP | 依次尝试 `myip.ipip.net` → `api.ipify.org` → `ipinfo.io`，取第一个可解析结果 | IP、地理回显、来源端点、每次尝试 |
| DNS 解析来源 | 查询 `whoami.akamai.net`，并解析目标域名；c-ares 被本机 DNS 拒绝时回退到 OS `lookup` | 解析链末端回显、系统 DNS 服务器、逐域名结果、使用的方法 |
| 代理端口 | TCP 连配置的 `host:port`（默认 `127.0.0.1:7890`），可选发一次 HTTP CONNECT 到 `www.baidu.com:443` | TCP 结果、CONNECT 状态码 |

每个结果的状态只有 `已观测 / 未观测 / 超时 / 跳过`。**「未观测」不等于「分流失败」**，它只表示这次没拿到那一项证据。

## 截图

结果卡（真实运行，默认脱敏；出口 IP、解析器、系统 DNS 只显示首段）：

![结果卡：一次真实本机探测](docs/card.png)

对话视图 →「出口」Tab（同一个 host 状态，面板随宿主主题）：

![出口面板：一次真实本机探测](docs/panel.png)

截图中代理端口显示「不可达」，因为截图这台机器当时没有代理监听 `127.0.0.1:7890`。这恰好是卡片想表达的：**端口没开是一个可核对的事实，不是一句「应该没问题」。**

## 安装

已发布到 GitHub（未发布到 npm）。预构建的 `lib/` 已入库，安装时不需要授权构建脚本：

```sh
dsh plugin --profile <你的 profile> add github:dingchenhui0618-arch/dsh-exit-proof
```

也可以从本地链接开发：

```sh
dsh plugin --profile <你的 profile> add link:D:/Projects/dsh-exit-proof
```

桌面端在应用内安装插件，profile 由应用管理；装好后重启 DSH，对话视图出现「出口」Tab。

## 配置

插件行配置写在 profile 的 `cordis.patch.yml`（或安装器生成的插件行）里：

```yaml
- id: dsh-exit-proof
  config:
    proxyHost: 127.0.0.1
    proxyPort: 7890          # 指定代理端口；只在 TCP 层探测，不读代理配置
    timeoutMs: 4000          # 1000–15000
    connectCheck: true       # 端口可达后是否发一次 HTTP CONNECT
    targets:
      - label: 百度
        url: https://www.baidu.com/
      - label: 淘宝
        url: https://www.taobao.com/
```

默认值就是上面这些；`connectCheck: false` 时只测 TCP 可达，并在卡片里写明「CONNECT 检查已关闭」。

## 路由

host 半边注册在 `/dsh-exit-proof`：

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/dsh-exit-proof/state` | 最近一次快照、是否在跑、生效配置 |
| POST | `/dsh-exit-proof/run` | 启动一次探测；同时只允许一次 |
| GET | `/dsh-exit-proof/card` | 自包含 HTML 结果卡（默认脱敏；`?full=1` 看完整值） |
| GET | `/dsh-exit-proof/report.json` | 原始快照，含未脱敏值，仅在运行后可用 |

结果**不落盘**。重启插件或 DSH 即清空——这张卡讲的是「这一次」，不是历史评分。

## 隐私

- 卡片默认脱敏出口 IP、DNS 回显和系统 DNS 服务器；截图可以直接发。
- 完整值只在本机进程内和 `/report.json` 里；不上传任何遥测。
- 不读取 `~/.dsh` 配置、凭据、手机或路由器信息，不包含 hostname。
- 探测会向卡片列出的公开端点发请求；这些端点能看到本机出口 IP，这是「测出口」本身的代价。

## 参考与差异

这个插件的工程骨架（零依赖构建、`src/` → `lib/`、host/client 双半区、前缀路由 + `conversation.view` 面板、卸载 disposer、CI 形态）参考了同作者的 [`dsh-warden`](https://github.com/dingchenhui0618-arch/dsh-warden)。**没有复制它的业务代码**：warden 是 `tools/pre-execute` 前置审查 + 模型复核，本插件没有审查、拦截或模型调用；两者只共享工程结构。

设计时也对照了 [`dsh-split-check`](https://github.com/dingchenhui0618-arch/dsh-split-check) 与 [`dsh-split-proof`](https://github.com/dingchenhui0618-arch/dsh-split-proof) 的定位：它们读配置做**静态推演**、不联网；本插件只做**本机运行时探测**，不解析配置，也不推断手机侧。三者的边界互不替代。

本仓库独立实现，未 fork、未 clone 他人仓库，也未整段搬运他人代码。

## 开发

```sh
node scripts/build.mjs   # 零依赖构建，产出 lib/
node --test              # 32 个测试
```

测试分三组：

- `probes.test.mjs`：配置边界、IP 脱敏、ipip/ipify/ipinfo 解析、CONNECT 解析、六项探测的成功/超时/失败/回退、DNS OS lookup 回退、卡片脱敏与转义。
- `host.test.mjs`：真实 `apply()` 的注册/卸载、GET 不触发探测、单跑互斥、卡片 `?full`、JSON 报告、runner 抛错、路由拒绝注册时插件保持惰性。
- 结果卡断言：默认 HTML 不包含完整出口 IP / 解析器 / 站内解析地址，`?full=1` 才出现。

`lib/` 是构建产物，改 `src/` 后必须重新 build（CI 会检查 `lib/` 与 `src/` 不一致就红）。

预览与截图（开发用，需 Playwright；插件本身零依赖）：

```sh
node scripts/preview.mjs --port 3096
python scripts/capture-card.py http://127.0.0.1:3096/dsh-exit-proof/card docs/card.png
```

## 已知限制

- `dns.resolve4`（c-ares）在部分 Windows 环境会被本机 DNS 监听器拒绝，此时回退到 OS `lookup`，并在证据里保留 `method: os-lookup` 与 c-ares 错误；回退不是「另一个解析器」，只是另一条查询路径。
- 国内站点返回 4xx/5xx 仍算「有响应」；卡片不判断内容可用、不测下载速度、不测丢包。
- 代理端口默认 `7890`，不同客户端端口不同；端口写错时结果就是「不可达」，这是预期行为。
- 结果卡是自包含静态 HTML，没有脚本；`?full=1` 只对本机浏览器开放，不要把它贴到公网。

## License

MIT
