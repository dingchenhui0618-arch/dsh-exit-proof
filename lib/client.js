/* dsh-exit-proof client bundle — generated from src/client.cjs */
window.__ModuleLoader__.load({
  id: "dsh-exit-proof",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
// Client half of dsh-exit-proof: the 出口 tab in the conversation view.
//
// Must stay CommonJS — the build wraps this in window.__ModuleLoader__.load()
// and React comes from the harness. The host route is the only source of truth;
// this side renders /dsh-exit-proof/state and never probes the network itself.

const React = require('react')
const h = React.createElement
const CSS = ".ep-root{display:flex;flex-direction:column;gap:16px;padding:16px;height:100%;overflow:auto;color:inherit;font:inherit;font-size:13px;line-height:1.5}.ep-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.ep-title{font-size:17px;font-weight:600;letter-spacing:-.01em;line-height:1.3}.ep-sub{opacity:.62;font-size:12px;margin-top:4px}.ep-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.ep-btn{border:1px solid color-mix(in srgb,currentColor 22%,transparent);background:transparent;color:inherit;font:inherit;font-size:12px;padding:4px 10px;border-radius:6px;cursor:pointer;text-decoration:none;line-height:1.4}.ep-btn:hover{background:color-mix(in srgb,currentColor 7%,transparent)}.ep-btn:disabled{opacity:.45;cursor:default}.ep-btn.primary{border-color:color-mix(in srgb,#2dd4a3 45%,transparent);background:color-mix(in srgb,#2dd4a3 10%,transparent)}.ep-banner{border:1px solid color-mix(in srgb,#e6b450 38%,transparent);background:color-mix(in srgb,#e6b450 6%,transparent);border-radius:10px;padding:12px 14px}.ep-banner-k{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10px;letter-spacing:.1em;color:#d7a63f;margin-bottom:4px}.ep-banner-t{font-size:14px;font-weight:600;line-height:1.45}.ep-banner-s{opacity:.68;font-size:12px;margin-top:2px}.ep-err{border:1px solid color-mix(in srgb,#e87373 50%,transparent);background:color-mix(in srgb,#e87373 7%,transparent);border-radius:10px;padding:10px 12px;font-size:12px}.ep-run{border:1px solid color-mix(in srgb,#2dd4a3 34%,transparent);background:color-mix(in srgb,#2dd4a3 5%,transparent);border-radius:10px;padding:10px 12px;font-size:12px}.ep-run-bar{height:2px;background:color-mix(in srgb,currentColor 12%,transparent);border-radius:999px;overflow:hidden;margin-top:8px}.ep-run-bar span{display:block;height:100%;width:36%;background:#2dd4a3;animation:ep-scan 1.4s ease-in-out infinite}@keyframes ep-scan{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}.ep-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}.ep-metric{border:1px solid color-mix(in srgb,currentColor 13%,transparent);border-radius:10px;padding:12px 14px;min-width:0}.ep-metric b{display:block;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:26px;font-weight:500;line-height:1.25;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.ep-metric span{display:block;opacity:.58;font-size:11px;margin-top:4px}.ep-metric.good b{color:#2dd4a3}.ep-metric.warn b{color:#d7a63f}.ep-metric.bad b{color:#e87373}.ep-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(480px,1fr));gap:8px;align-items:start}.ep-card{border:1px solid color-mix(in srgb,currentColor 13%,transparent);border-radius:10px;padding:12px 14px;min-width:0}.ep-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}.ep-card-head h4{margin:0;font-size:12px;font-weight:600;letter-spacing:.03em;opacity:.76}.ep-note{opacity:.62;font-size:12px;margin:8px 0 0;line-height:1.55}.ep-rows{list-style:none;margin:0;padding:0;display:grid;gap:0}.ep-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid color-mix(in srgb,currentColor 9%,transparent)}.ep-row:first-child{border-top:none;padding-top:0}.ep-row-main{min-width:0}.ep-row-title{font-size:13px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.ep-row-sub{opacity:.6;font-size:11px;margin-top:2px;overflow-wrap:anywhere}.ep-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}.ep-faint{opacity:.48}.ep-pill{display:inline-flex;align-items:center;gap:5px;height:20px;padding:0 8px;border-radius:999px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);font-size:10px;white-space:nowrap}.ep-pill i{width:5px;height:5px;border-radius:50%;background:currentColor;opacity:.5;display:block}.ep-pill.good{border-color:color-mix(in srgb,#2dd4a3 36%,transparent);color:#2dd4a3;background:color-mix(in srgb,#2dd4a3 6%,transparent)}.ep-pill.good i{background:#2dd4a3;opacity:1}.ep-pill.warn{border-color:color-mix(in srgb,#e6b450 36%,transparent);color:#d7a63f;background:color-mix(in srgb,#e6b450 6%,transparent)}.ep-pill.warn i{background:#d7a63f;opacity:1}.ep-pill.bad{border-color:color-mix(in srgb,#e87373 36%,transparent);color:#e87373;background:color-mix(in srgb,#e87373 6%,transparent)}.ep-pill.bad i{background:#e87373;opacity:1}.ep-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}.ep-chip{border:1px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:5px;padding:1px 6px;font-size:10px}.ep-kv{display:grid;gap:4px;margin:0}.ep-kv div{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:4px 0;border-top:1px solid color-mix(in srgb,currentColor 8%,transparent)}.ep-kv dt{opacity:.52;margin:0}.ep-kv dd{margin:0;text-align:right;overflow-wrap:anywhere}.ep-empty{border:1px solid color-mix(in srgb,currentColor 13%,transparent);border-radius:10px;padding:24px}.ep-empty-title{font-size:15px;font-weight:600}.ep-empty p{opacity:.64;font-size:12px;margin:8px 0 0;line-height:1.6}.ep-empty ul{margin:12px 0 0;padding-left:18px;font-size:12px;opacity:.72;line-height:1.8}.ep-details{border:1px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:10px;padding:10px 12px}.ep-details summary{cursor:pointer;font-size:12px;opacity:.72}.ep-json{white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:1.55;max-height:240px;overflow:auto;margin:8px 0 0;opacity:.78}.ep-footer{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;opacity:.5;font-size:11px;padding-top:4px}"

const API = '/dsh-exit-proof'
const POLL_MS = 1000

let snap = { data: null, error: '', at: 0 }
const listeners = new Set()
let timer = null

function emit() {
  Array.from(listeners).forEach(function (fn) {
    try {
      fn(snap)
    } catch (error) {
      if (typeof console !== 'undefined' && console.warn) console.warn('[dsh-exit-proof] listener failed', error)
    }
  })
}

function load() {
  fetch(API + '/state', { headers: { accept: 'application/json' } })
    .then(function (res) { return res.json() })
    .then(function (data) {
      snap = { data: data, error: '', at: Date.now() }
      emit()
    })
    .catch(function (error) {
      snap = { data: snap.data, error: String((error && error.message) || error), at: Date.now() }
      emit()
    })
}

function post(method) {
  return fetch(API + '/' + method, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  }).then(function (res) { return res.json() }).then(function () { load() }).catch(function () {})
}

function subscribe(fn) {
  listeners.add(fn)
  if (timer === null) {
    load()
    timer = setInterval(load, POLL_MS)
  }
  fn(snap)
  return function () {
    listeners.delete(fn)
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }
}

const STATUS_LABEL = { ok: '已观测', fail: '未观测', timeout: '超时', skipped: '跳过' }
const STATUS_TONE = { ok: 'good', fail: 'bad', timeout: 'warn', skipped: '' }

function pad(value) {
  return value < 10 ? '0' + String(value) : String(value)
}

function clock(ms) {
  if (!Number.isFinite(ms)) return '—'
  const date = new Date(ms)
  return pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds())
}

function day(ms) {
  if (!Number.isFinite(ms)) return '—'
  const date = new Date(ms)
  return String(date.getFullYear()) + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
    ' ' + clock(ms)
}

function formatMs(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) + ' ms' : '—'
}

function mask(value) {
  const text = String(value || '')
  const ipv4 = /^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$/.exec(text)
  if (ipv4 !== null) return ipv4[1] + '.***.***.***'
  if (text.includes(':')) {
    const parts = text.split(':')
    if (parts.length >= 2) return parts.slice(0, 2).join(':') + ':****:****:****:****:****:****'
  }
  return text
}

function shownIp(value, full) {
  if (typeof value !== 'string' || value.length === 0) return '未取得'
  return full ? value : mask(value)
}

function findProbe(probes, group) {
  return Array.isArray(probes) ? probes.find(function (probe) { return probe.group === group }) : undefined
}

function Pill(props) {
  const tone = STATUS_TONE[props.status] || ''
  return h('span', { className: 'ep-pill ' + tone },
    h('i', null),
    STATUS_LABEL[props.status] || props.status || '未知',
  )
}

function Metric(props) {
  return h('div', { className: 'ep-metric ' + (props.tone || '') },
    h('b', null, String(props.value)),
    h('span', null, props.label),
  )
}

function SiteRows(props) {
  return h('ul', { className: 'ep-rows' }, props.probes.map(function (probe) {
    const url = (probe.evidence && probe.evidence.url) || ''
    let host = url
    try { host = new URL(url).hostname } catch (error) { /* keep raw */ }
    return h('li', { className: 'ep-row', key: String(probe.id) },
      h('div', { className: 'ep-row-main' },
        h('div', { className: 'ep-row-title' },
          probe.label,
          h('span', { className: 'ep-mono ep-faint' }, host),
        ),
        h('div', { className: 'ep-row-sub' }, probe.summary),
      ),
      h(Pill, { status: probe.status }),
    )
  }))
}

function ResolutionRows(props) {
  if (!Array.isArray(props.items) || props.items.length === 0) {
    return h('div', { className: 'ep-row-sub' }, '没有解析结果')
  }
  return h('ul', { className: 'ep-rows' }, props.items.map(function (item) {
    const addresses = Array.isArray(item.addresses) ? item.addresses : []
    const shown = addresses.length > 0
      ? addresses.map(function (address) { return shownIp(address, props.full) }).join(', ')
      : '未取得'
    return h('li', { className: 'ep-row', key: item.host },
      h('div', { className: 'ep-row-main' },
        h('div', { className: 'ep-row-title ep-mono' }, item.host),
        h('div', { className: 'ep-row-sub' }, shown + ' · ' + formatMs(item.ms)),
      ),
      h(Pill, { status: item.ok ? 'ok' : 'fail' }),
    )
  }))
}

function EgressCard(props) {
  const probe = props.probe
  const evidence = (probe && probe.evidence) || {}
  const attempts = Array.isArray(evidence.attempts) ? evidence.attempts : []
  return h('section', { className: 'ep-card' },
    h('div', { className: 'ep-card-head' },
      h('h4', null, '出口端点'),
      probe ? h(Pill, { status: probe.status }) : null,
    ),
    h('ul', { className: 'ep-rows' }, attempts.map(function (attempt) {
      const ok = typeof attempt.ip === 'string' && attempt.ip.length > 0
      return h('li', { className: 'ep-row', key: attempt.source },
        h('div', { className: 'ep-row-main' },
          h('div', { className: 'ep-row-title' }, attempt.label || attempt.source),
          h('div', { className: 'ep-row-sub' },
            (ok ? shownIp(attempt.ip, props.full) : (attempt.error || '未取得')) + ' · ' + formatMs(attempt.ms),
          ),
        ),
        h(Pill, { status: ok ? 'ok' : (attempt.timeout ? 'timeout' : 'fail') }),
      )
    })),
    h('p', { className: 'ep-note' }, '按国内优先顺序尝试；某端点失败会继续下一个。'),
  )
}

function DnsCard(props) {
  const probe = props.probe
  const evidence = (probe && probe.evidence) || {}
  const whoami = evidence.whoami || {}
  const addresses = Array.isArray(whoami.addresses) ? whoami.addresses : []
  return h('section', { className: 'ep-card' },
    h('div', { className: 'ep-card-head' },
      h('h4', null, 'DNS 解析来源'),
      probe ? h(Pill, { status: probe.status }) : null,
    ),
    h('div', { className: 'ep-row-title ep-mono' }, addresses.length > 0 ? shownIp(addresses[0], props.full) : '未回显'),
    h('div', { className: 'ep-row-sub' }, 'whoami.akamai.net · 解析链末端回显'),
    h('div', { className: 'ep-chips' },
      Array.isArray(evidence.systemServers) && evidence.systemServers.length > 0
        ? evidence.systemServers.map(function (server, index) {
          return h('span', { className: 'ep-chip ep-mono', key: String(server) + index }, shownIp(server, props.full))
        })
        : h('span', { className: 'ep-row-sub' }, '系统未暴露 DNS 服务器'),
    ),
    h(ResolutionRows, { items: evidence.resolutions, full: props.full }),
    h('p', { className: 'ep-note' }, '回显地址不是本机公网 IP；DoH、代理或 TUN 都可能改写结果。'),
  )
}

function ProxyCard(props) {
  const probe = props.probe
  const evidence = (probe && probe.evidence) || {}
  const proxy = props.config.proxy || {}
  const address = String(proxy.host || '127.0.0.1') + ':' + String(proxy.port || '—')
  const tcp = evidence.tcp || {}
  const connect = evidence.connect
  let connectText = '未尝试'
  if (evidence.connectCheck === false) connectText = '检查已关闭'
  else if (connect && connect.ok === true) connectText = 'CONNECT 200 · 隧道建立'
  else if (connect && connect.statusCode > 0) connectText = 'CONNECT ' + String(connect.statusCode)
  else if (connect) connectText = '未建立'
  return h('section', { className: 'ep-card' },
    h('div', { className: 'ep-card-head' },
      h('h4', null, '指定代理端口'),
      probe ? h(Pill, { status: probe.status }) : null,
    ),
    h('div', { className: 'ep-row-title ep-mono' }, address),
    h('dl', { className: 'ep-kv' },
      h('div', null, h('dt', null, 'TCP'), h('dd', null, tcp.ok === true ? '可达 · ' + formatMs(tcp.ms) : '不可达')),
      h('div', null, h('dt', null, 'CONNECT'), h('dd', null, connectText)),
    ),
    h('p', { className: 'ep-note' }, '端口可达只说明本机连得上；它不回答哪个域名走了代理。'),
  )
}

function Empty(props) {
  const config = props.config || {}
  const proxy = config.proxy || {}
  const targets = Array.isArray(config.targets) ? config.targets : []
  return h('div', { className: 'ep-empty' },
    h('div', { className: 'ep-empty-title' }, '还没有本机证据'),
    h('p', null, '点「开始体检」发起一次探测。探测会访问下面这些目标，几秒内完成；结果只留在本次运行里。'),
    h('ul', null,
      h('li', null, '国内站点：' + (targets.map(function (target) { return target.label }).join(' / ') || '百度 / 淘宝 / 腾讯')),
      h('li', null, '出口 IP：myip.ipip.net → api.ipify.org → ipinfo.io'),
      h('li', null, 'DNS 解析来源：whoami.akamai.net + 系统解析器'),
      h('li', null, '代理端口：' + String(proxy.host || '127.0.0.1') + ':' + String(proxy.port || '—') + '（可在插件配置里改）'),
    ),
  )
}

function ExitProofView() {
  const [state, setState] = React.useState(snap)
  const [full, setFull] = React.useState(false)
  React.useEffect(function () { return subscribe(setState) }, [])

  const data = state.data || {}
  const snapshot = data.snapshot || null
  const running = data.running === true
  const config = data.config || (snapshot && snapshot.config) || {}
  const probes = snapshot && Array.isArray(snapshot.probes) ? snapshot.probes : []
  const egress = findProbe(probes, 'egress')
  const dns = findProbe(probes, 'dns')
  const proxy = findProbe(probes, 'proxy')
  const sites = probes.filter(function (probe) { return probe.group === 'connectivity' })
  const okSites = sites.filter(function (probe) { return probe.status === 'ok' }).length
  const error = state.error || data.error || ''

  const egressEvidence = (egress && egress.evidence) || {}
  const dnsEvidence = (dns && dns.evidence) || {}
  const whoami = dnsEvidence.whoami || {}
  const resolver = Array.isArray(whoami.addresses) && whoami.addresses.length > 0 ? whoami.addresses[0] : ''
  const coverage = snapshot && snapshot.coverage ? snapshot.coverage : { observed: 0, total: 4 }
  const coverageTone = coverage.observed === coverage.total ? 'good' : (coverage.observed > 0 ? 'warn' : 'bad')
  const proxyConfig = config.proxy || {}

  return h('div', { className: 'ep-root' },
    h('div', { className: 'ep-head' },
      h('div', null,
        h('div', { className: 'ep-title' }, '出口体检'),
        h('div', { className: 'ep-sub' }, '本机探测 · 单次观测 · 结果卡'),
      ),
      h('div', { className: 'ep-actions' },
        h('button', {
          className: 'ep-btn primary',
          type: 'button',
          disabled: running,
          onClick: function () { post('run') },
        }, running ? '探测中…' : (snapshot ? '重新探测' : '开始体检')),
        snapshot ? h('a', { className: 'ep-btn', href: API + '/card', target: '_blank', rel: 'noreferrer' }, '结果卡') : null,
        snapshot ? h('button', {
          className: 'ep-btn',
          type: 'button',
          onClick: function () { setFull(!full) },
        }, full ? '脱敏' : '完整 IP') : null,
      ),
    ),
    h('div', { className: 'ep-banner' },
      h('div', { className: 'ep-banner-k' }, '边界声明 / SCOPE'),
      h('div', { className: 'ep-banner-t' }, '仅代表本机，不代表手机侧分流已生效。'),
      h('div', { className: 'ep-banner-s' }, '手机、路由器、上游节点的规则都不在证据范围内。'),
    ),
    error ? h('div', { className: 'ep-err' }, '与 host 通信失败或探测出错：' + error) : null,
    running ? h('div', { className: 'ep-run' },
      h('div', null, snapshot ? '正在运行新一轮；下方仍是上一次结果。' : '正在探测：国内站点 / 出口 IP / DNS 解析来源 / 代理端口。'),
      h('div', { className: 'ep-run-bar' }, h('span', null)),
    ) : null,
    snapshot
      ? h('div', { className: 'ep-metrics' },
          h(Metric, {
            label: '出口 IP · ' + (egressEvidence.sourceLabel || '未取得'),
            value: shownIp(egressEvidence.ip, full),
            tone: egress ? STATUS_TONE[egress.status] : 'bad',
          }),
          h(Metric, {
            label: '指定代理端口 · ' + String(proxyConfig.host || '127.0.0.1'),
            value: String(proxyConfig.port || '—'),
            tone: proxy ? STATUS_TONE[proxy.status] : 'bad',
          }),
          h(Metric, {
            label: 'DNS 解析器回显',
            value: resolver ? shownIp(resolver, full) : '—',
            tone: dns ? STATUS_TONE[dns.status] : 'bad',
          }),
          h(Metric, {
            label: '类探测取得观测 · 站点 ' + String(okSites) + '/' + String(sites.length),
            value: String(coverage.observed) + '/' + String(coverage.total),
            tone: coverageTone,
          }),
        )
      : h(Empty, { config: config }),
    snapshot ? h('div', { className: 'ep-grid' },
      h(EgressCard, { probe: egress, full: full }),
      h(ProxyCard, { probe: proxy, config: config }),
      h('section', { className: 'ep-card' },
        h('div', { className: 'ep-card-head' },
          h('h4', null, '国内站点连通性'),
          h('span', { className: 'ep-row-sub' }, 'HTTP GET · 单次'),
        ),
        h(SiteRows, { probes: sites }),
        h('p', { className: 'ep-note' }, 'HTTP 4xx/5xx 仍算站点有响应；只记录一次 GET 的状态码与耗时，不判断内容可用或链路质量。'),
      ),
      h(DnsCard, { probe: dns, full: full }),
    ) : null,
    snapshot ? h('details', { className: 'ep-details' },
      h('summary', null, '原始证据 JSON（含未脱敏地址）'),
      h('pre', { className: 'ep-json' }, JSON.stringify(snapshot, null, 2)),
    ) : null,
    snapshot ? h('div', { className: 'ep-footer' },
      h('span', null, '运行 ' + day(snapshot.startedAt) + ' · ' + formatMs(snapshot.durationMs)),
      h('span', null, String(snapshot.scope && snapshot.scope.platform || 'unknown') + ' · ' + String(snapshot.runId || '')),
    ) : null,
  )
}

function apply(ctx) {
  ctx.effect(function () {
    return function () {
      if (timer !== null) {
        clearInterval(timer)
        timer = null
      }
      listeners.clear()
      snap = { data: null, error: '', at: 0 }
    }
  })

  ctx.effect(function () {
    const style = document.createElement('style')
    style.dataset.plugin = 'dsh-exit-proof'
    style.textContent = CSS
    document.head.appendChild(style)
    return function () { style.remove() }
  })

  ctx.slots.inject('conversation.view', function () {
    let disposeView
    try {
      disposeView = ctx.slots.register(
        { name: 'conversation.view', id: 'exit-proof', order: 31, label: '出口' },
        ExitProofView,
      )
    } catch (error) {
      disposeView = undefined
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[dsh-exit-proof] could not register the 出口 view; the host route still works', error)
      }
    }
    return typeof disposeView === 'function' ? disposeView : function () {}
  })
}

module.exports = {
  name: 'dsh-exit-proof',
  inject: ['slots'],
  apply: apply,
}
    return module.exports;
  },
});
