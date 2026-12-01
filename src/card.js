// Server-rendered result card for dsh-exit-proof.
//
// The card is self-contained HTML with no script: it is the shareable artifact
// of a probe run. It masks egress and resolver addresses by default, because
// these cards end up in screenshots and chat. `?full=1` keeps the full values
// for local inspection.

import { maskIp, isIp, DISCLAIMER } from './probes.js'

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, function (character) {
    return ESCAPES[character]
  })
}

function pad(value) {
  return value < 10 ? '0' + String(value) : String(value)
}

export function formatTime(ms) {
  if (!Number.isFinite(ms)) return '—'
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return '—'
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
    ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds())
}

function formatMs(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  return Math.trunc(value) + ' ms'
}

function shownIp(value, full, empty) {
  if (typeof value !== 'string' || value.length === 0) return empty || '未取得'
  return full ? value : (isIp(value) ? maskIp(value) : value)
}

function hostOf(url) {
  try {
    return new URL(url).hostname
  } catch (error) {
    return url
  }
}

const STATUS_LABEL = { ok: '已观测', fail: '未观测', timeout: '超时', skipped: '跳过' }
const STATUS_TONE = { ok: 'good', fail: 'bad', timeout: 'warn', skipped: 'muted' }

function pill(status) {
  const tone = STATUS_TONE[status] || 'muted'
  const label = STATUS_LABEL[status] || status || '未知'
  return '<span class="pill ' + tone + '"><span class="dot"></span>' + escapeHtml(label) + '</span>'
}

function findProbe(snapshot, group) {
  if (snapshot === null || snapshot === undefined || !Array.isArray(snapshot.probes)) return undefined
  return snapshot.probes.find(function (probe) { return probe.group === group })
}

function probeNote(probe) {
  if (probe === undefined) return ''
  return '<p class="note">' + escapeHtml(probe.detail || '') + '</p>'
}

function connectivityRows(probes) {
  if (!Array.isArray(probes) || probes.length === 0) {
    return '<p class="empty-line">没有站点探测。</p>'
  }
  return '<ul class="rows">' + probes.map(function (probe) {
    return '<li class="row">' +
      '<div class="row-main">' +
        '<div class="row-title">' + escapeHtml(probe.label) +
          ' <span class="mono faint">' + escapeHtml(hostOf((probe.evidence && probe.evidence.url) || '')) + '</span>' +
        '</div>' +
        '<div class="row-sub">' + escapeHtml(probe.summary) + '</div>' +
      '</div>' +
      pill(probe.status) +
    '</li>'
  }).join('') + '</ul>'
}

function resolutionRows(resolutions, full) {
  if (!Array.isArray(resolutions) || resolutions.length === 0) {
    return '<p class="empty-line">没有解析结果。</p>'
  }
  return '<ul class="rows compact">' + resolutions.map(function (item) {
    const addresses = Array.isArray(item.addresses) ? item.addresses : []
    const shown = addresses.length > 0
      ? addresses.map(function (address) { return shownIp(address, full) }).join(', ')
      : '未取得'
    return '<li class="row">' +
      '<div class="row-main">' +
        '<div class="row-title mono">' + escapeHtml(item.host) + '</div>' +
        '<div class="row-sub">' + escapeHtml(shown) + ' · ' + escapeHtml(formatMs(item.ms)) + '</div>' +
      '</div>' +
      pill(item.ok ? 'ok' : 'fail') +
    '</li>'
  }).join('') + '</ul>'
}

function serverChips(servers, full) {
  if (!Array.isArray(servers) || servers.length === 0) {
    return '<span class="empty-line">系统未暴露 DNS 服务器</span>'
  }
  return servers.map(function (server) {
    return '<span class="chip mono">' + escapeHtml(shownIp(server, full)) + '</span>'
  }).join('')
}

function countLine(snapshot) {
  const counts = snapshot.counts || {}
  const parts = []
  if (counts.ok) parts.push('已观测 ' + String(counts.ok))
  if (counts.fail) parts.push('未观测 ' + String(counts.fail))
  if (counts.timeout) parts.push('超时 ' + String(counts.timeout))
  return parts.length > 0 ? parts.join(' · ') : '没有结果'
}

function egressCard(snapshot, full) {
  const probe = findProbe(snapshot, 'egress')
  const evidence = (probe && probe.evidence) || {}
  const location = typeof evidence.location === 'string' && evidence.location.length > 0 ? evidence.location : '未回显'
  const source = typeof evidence.sourceLabel === 'string' && evidence.sourceLabel.length > 0 ? evidence.sourceLabel : '未取得'
  return '<article class="card span-6 hero-card">' +
    '<div class="card-head"><h2>出口 IP</h2>' + pill(probe ? probe.status : 'fail') + '</div>' +
    '<div class="ip">' + escapeHtml(shownIp(evidence.ip, full)) + '</div>' +
    '<div class="ip-meta"><span>地理回显</span><b>' + escapeHtml(location) + '</b></div>' +
    '<div class="ip-meta"><span>来源端点</span><b class="mono">' + escapeHtml(source) + '</b></div>' +
    probeNote(probe) +
    '</article>'
}

function proxyCard(snapshot, full) {
  const probe = findProbe(snapshot, 'proxy')
  const evidence = (probe && probe.evidence) || {}
  const config = snapshot.config || {}
  const proxy = config.proxy || {}
  const address = String(proxy.host || '127.0.0.1') + ':' + String(proxy.port || '—')
  const tcp = evidence.tcp || {}
  const connect = evidence.connect
  const tcpText = tcp && tcp.ok === true ? 'TCP 可达 · ' + formatMs(tcp.ms) : 'TCP 不可达'
  let connectText = '未尝试'
  if (evidence.connectCheck === false) connectText = '检查已关闭'
  else if (connect && connect.ok === true) connectText = 'CONNECT 200 · 隧道建立'
  else if (connect && connect.statusCode > 0) connectText = 'CONNECT ' + String(connect.statusCode) + ' · 未建立隧道'
  else if (connect) connectText = 'CONNECT 未建立'
  return '<article class="card span-3">' +
    '<div class="card-head"><h2>指定代理端口</h2>' + pill(probe ? probe.status : 'fail') + '</div>' +
    '<div class="addr mono">' + escapeHtml(address) + '</div>' +
    '<dl class="kv">' +
      '<div><dt>TCP</dt><dd>' + escapeHtml(tcpText) + '</dd></div>' +
      '<div><dt>CONNECT</dt><dd>' + escapeHtml(connectText) + '</dd></div>' +
    '</dl>' +
    '<p class="note">端口开着只说明本机连得上；它不回答哪个域名走了代理。</p>' +
    '</article>'
}

function coverageCard(snapshot) {
  const coverage = snapshot.coverage || { observed: 0, total: 4 }
  const counts = snapshot.counts || {}
  return '<article class="card span-3">' +
    '<div class="card-head"><h2>观测覆盖</h2></div>' +
    '<div class="coverage"><b>' + String(coverage.observed) + '</b><span>/ ' + String(coverage.total) + ' 类</span></div>' +
    '<p class="note">' + escapeHtml(countLine(snapshot)) + ' · 共 ' + String(counts.total || 0) + ' 项</p>' +
    '<div class="coverage-bar" aria-hidden="true">' +
      '<span style="width:' + String(Math.round((coverage.observed / Math.max(1, coverage.total)) * 100)) + '%"></span>' +
    '</div>' +
    '</article>'
}

function dnsCard(snapshot, full) {
  const probe = findProbe(snapshot, 'dns')
  const evidence = (probe && probe.evidence) || {}
  const whoami = evidence.whoami || {}
  const whoamiIp = Array.isArray(whoami.addresses) && whoami.addresses.length > 0
    ? whoami.addresses.map(function (address) { return shownIp(address, full) }).join(', ')
    : '未回显'
  return '<article class="card span-5">' +
    '<div class="card-head"><h2>DNS 解析来源</h2>' + pill(probe ? probe.status : 'fail') + '</div>' +
    '<div class="resolver mono">' + escapeHtml(whoamiIp) + '</div>' +
    '<div class="label">whoami.akamai.net 回显的解析链末端</div>' +
    '<div class="chips">' + serverChips(evidence.systemServers, full) + '</div>' +
    resolutionRows(evidence.resolutions, full) +
    '<p class="note">回显地址是 DNS 解析链末端的地址，不是出口 IP；DoH、代理或 TUN 都可能改写它。</p>' +
    '</article>'
}

function emptyCard() {
  return '<article class="card span-12 empty-card">' +
    '<div class="empty-head">还没有运行过探测</div>' +
    '<p class="note">打开面板点「开始体检」，或在本机向 <span class="mono">/dsh-exit-proof/run</span> 发一次 POST。结果卡只写这一次运行看到了什么。</p>' +
    '</article>'
}

function footer(snapshot) {
  const config = (snapshot && snapshot.config) || {}
  const targets = Array.isArray(config.targets) ? config.targets : []
  const endpoints = [
    targets.map(function (target) { return target.label + '（' + hostOf(target.url) + '）' }).join('、'),
    'myip.ipip.net / api.ipify.org / ipinfo.io',
    'whoami.akamai.net',
    '127.0.0.1:' + String((config.proxy && config.proxy.port) || '—'),
  ].filter(function (part) { return typeof part === 'string' && part.length > 0 }).join(' · ')
  return '<footer class="footer">' +
    '<div><div class="label">探测端点</div><p>' + escapeHtml(endpoints) + '</p></div>' +
    '<div><div class="label">运行</div><p class="mono">' + escapeHtml((snapshot && snapshot.runId) || '尚未运行') +
      ' · ' + escapeHtml(snapshot ? formatTime(snapshot.startedAt) : '—') + ' · ' +
      escapeHtml(snapshot ? formatMs(snapshot.durationMs) : '—') + '</p></div>' +
    '</footer>'
}

const CSS = `
:root{
  --bg:#060607;--surface:#0d0e10;--surface-raised:#121317;--border:#25272c;--border-soft:#1b1d21;
  --text:#eef0f3;--muted:#9096a1;--faint:#666c76;--accent:#2dd4a3;--warn:#e6b450;--bad:#e87373;
  --radius:14px;--radius-sm:8px;--s1:4px;--s2:8px;--s3:12px;--s4:16px;--s5:24px;--s6:32px;--s7:48px;--s8:64px;
  --mono:ui-monospace,"Cascadia Mono","SFMono-Regular",Consolas,"Liberation Mono",monospace;
  --sans:"Segoe UI","PingFang SC","Microsoft YaHei",system-ui,sans-serif;
  color-scheme:dark;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:var(--bg);color:var(--text);font-family:var(--sans);font-size:14px;line-height:1.55;-webkit-font-smoothing:antialiased}
.wrap{max-width:1180px;margin:0 auto;padding:var(--s7) var(--s5) var(--s6)}
.mono{font-family:var(--mono);font-variant-numeric:tabular-nums}
.faint{color:var(--faint)}
.masthead{display:flex;align-items:center;justify-content:space-between;gap:var(--s4);padding-bottom:var(--s4);border-bottom:1px solid var(--border)}
.brand{display:flex;align-items:center;gap:var(--s2);font-family:var(--mono);font-size:12px;letter-spacing:.12em;color:var(--muted)}
.brand-mark{width:10px;height:10px;border:1px solid var(--accent);border-radius:3px;display:inline-block}
.stamp{font-size:12px;color:var(--faint);font-family:var(--mono)}
.intro{padding:var(--s7) 0 var(--s6)}
.kicker{font-family:var(--mono);font-size:12px;letter-spacing:.08em;color:var(--accent);margin:0 0 var(--s3)}
h1{font-size:40px;line-height:1.18;font-weight:500;letter-spacing:-.02em;margin:0 0 var(--s4)}
.lede{max-width:760px;color:var(--muted);font-size:15px;margin:0}
.scope{display:grid;grid-template-columns:132px 1fr;gap:var(--s4);align-items:start;border:1px solid rgba(230,180,80,.34);background:rgba(230,180,80,.055);border-radius:var(--radius);padding:var(--s5);margin-bottom:var(--s5)}
.scope-title{font-family:var(--mono);font-size:11px;letter-spacing:.1em;color:var(--warn);padding-top:var(--s1)}
.scope-main{font-size:20px;line-height:1.35;font-weight:600;margin:0 0 var(--s1)}
.scope-sub{color:var(--muted);margin:0;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:var(--s4);align-items:start}
.span-3{grid-column:span 3}.span-5{grid-column:span 5}.span-6{grid-column:span 6}.span-7{grid-column:span 7}.span-12{grid-column:span 12}
.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:var(--s5);min-width:0}
.card-head{display:flex;align-items:center;justify-content:space-between;gap:var(--s2);margin-bottom:var(--s4)}
h2{font-size:12px;font-weight:500;letter-spacing:.04em;color:var(--muted);margin:0}
.pill{display:inline-flex;align-items:center;gap:6px;height:22px;padding:0 10px;border-radius:999px;border:1px solid var(--border);font-size:11px;color:var(--muted);white-space:nowrap}
.pill .dot{width:6px;height:6px;border-radius:50%;background:var(--faint)}
.pill.good{border-color:rgba(45,212,163,.34);color:var(--accent);background:rgba(45,212,163,.07)}
.pill.good .dot{background:var(--accent)}
.pill.warn{border-color:rgba(230,180,80,.34);color:var(--warn);background:rgba(230,180,80,.07)}
.pill.warn .dot{background:var(--warn)}
.pill.bad{border-color:rgba(232,115,115,.34);color:var(--bad);background:rgba(232,115,115,.07)}
.pill.bad .dot{background:var(--bad)}
.hero-card .ip{font-family:var(--mono);font-size:38px;line-height:1.2;letter-spacing:.01em;font-variant-numeric:tabular-nums;margin:var(--s1) 0 var(--s4);overflow-wrap:anywhere}
.ip-meta{display:flex;align-items:baseline;justify-content:space-between;gap:var(--s2);padding:var(--s2) 0;border-top:1px solid var(--border-soft);font-size:12px}
.ip-meta span{color:var(--faint)}
.ip-meta b{font-weight:400;text-align:right;overflow-wrap:anywhere}
.addr{font-family:var(--mono);font-size:24px;margin:var(--s1) 0 var(--s4);overflow-wrap:anywhere}
.kv{margin:0;display:grid;gap:var(--s2)}
.kv>div{display:flex;justify-content:space-between;gap:var(--s2);padding:var(--s2) 0;border-top:1px solid var(--border-soft);font-size:12px}
.kv dt{color:var(--faint);margin:0}
.kv dd{margin:0;color:var(--text)}
.coverage{display:flex;align-items:baseline;gap:var(--s2);margin:var(--s1) 0 var(--s3)}
.coverage b{font-family:var(--mono);font-size:38px;font-weight:500;line-height:1}
.coverage span{color:var(--faint);font-size:12px}
.coverage-bar{height:3px;background:var(--border-soft);border-radius:999px;overflow:hidden;margin-top:var(--s4)}
.coverage-bar span{display:block;height:100%;background:var(--accent)}
.note{color:var(--muted);font-size:12px;line-height:1.6;margin:var(--s3) 0 0}
.empty-line{color:var(--faint);font-size:12px;margin:var(--s2) 0}
.rows{list-style:none;padding:0;margin:var(--s3) 0 0;display:grid;gap:0}
.rows.compact{margin-top:var(--s4)}
.row{display:flex;align-items:center;justify-content:space-between;gap:var(--s3);padding:var(--s3) 0;border-top:1px solid var(--border-soft)}
.row-main{min-width:0}
.row-title{font-size:13px;display:flex;align-items:baseline;gap:var(--s2);flex-wrap:wrap}
.row-title .mono{font-size:11px}
.row-sub{color:var(--muted);font-size:12px;margin-top:2px;overflow-wrap:anywhere}
.label{font-family:var(--mono);font-size:10px;letter-spacing:.1em;color:var(--faint);margin-top:var(--s1)}
.resolver{font-size:20px;margin:var(--s1) 0 var(--s1);overflow-wrap:anywhere}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:var(--s3)}
.chip{border:1px solid var(--border-soft);border-radius:6px;padding:2px 8px;font-size:11px;color:var(--muted)}
.read{margin-top:var(--s5);border:1px solid var(--border);border-radius:var(--radius);background:var(--surface);padding:var(--s5)}
.read ol{margin:var(--s3) 0 0;padding-left:var(--s5);color:var(--muted);font-size:12px;line-height:1.8}
.read li{margin-bottom:var(--s1)}
.privacy{color:var(--faint);font-size:11px;margin:var(--s4) 0 0}
.footer{display:grid;grid-template-columns:1fr auto;gap:var(--s5);margin-top:var(--s6);padding-top:var(--s4);border-top:1px solid var(--border);font-size:12px;color:var(--muted)}
.footer p{margin:2px 0 0;overflow-wrap:anywhere}
.footer .mono{font-size:11px}
.empty-card{padding:var(--s6)}
.empty-head{font-size:20px;font-weight:500}
@media (max-width:900px){
  .wrap{padding:var(--s5) var(--s4)}
  h1{font-size:30px}
  .scope{grid-template-columns:1fr;gap:var(--s2)}
  .span-3,.span-5,.span-6,.span-7{grid-column:span 12}
  .hero-card .ip{font-size:30px}
  .footer{grid-template-columns:1fr}
}
@media print{
  body{background:#fff;color:#111}
  .wrap{padding:0}
  .card{background:#fff;border-color:#ccc}
}
`

/**
 * Render the full card. `options.full` reveals unmasked addresses; the default
 * masks egress, resolver, and system DNS values so the card can be shared.
 */
export function renderCard(snapshot, options) {
  const settings = options !== null && typeof options === 'object' ? options : {}
  const full = settings.full === true
  const probes = snapshot && Array.isArray(snapshot.probes) ? snapshot.probes : []
  const connectivity = probes.filter(function (probe) { return probe.group === 'connectivity' })
  const title = '本机出口证据卡 · dsh-exit-proof'

  return '<!doctype html>\n<html lang="zh-CN">\n<head>\n' +
    '<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '<meta name="robots" content="noindex">\n' +
    '<title>' + escapeHtml(title) + '</title>\n' +
    '<style>' + CSS + '</style>\n' +
    '</head>\n<body>\n<div class="wrap">' +
    '<header class="masthead">' +
      '<div class="brand"><span class="brand-mark" aria-hidden="true"></span>DSH / EXIT PROOF</div>' +
      '<div class="stamp">结果卡 · ' + escapeHtml(snapshot ? snapshot.runId : '尚未运行') + '</div>' +
    '</header>' +
    '<section class="intro">' +
      '<p class="kicker">本机单次观测 · ' + escapeHtml(snapshot ? formatTime(snapshot.startedAt) : '—') + '</p>' +
      '<h1>这台机器此刻的出入口证据</h1>' +
      '<p class="lede">四类探测：国内站点连通性、出口 IP、DNS 解析来源、指定代理端口。结果只来自这一次运行，不推断手机侧或路由器上的分流规则。</p>' +
    '</section>' +
    '<div class="scope">' +
      '<div class="scope-title">边界声明 / SCOPE</div>' +
      '<div><p class="scope-main">' + escapeHtml(DISCLAIMER) + '</p>' +
      '<p class="scope-sub">手机、路由器、上游节点的规则都不在证据范围内。本机看到的是本机这一次的网络路径。</p></div>' +
    '</div>' +
    (snapshot
      ? '<section class="grid">' +
          egressCard(snapshot, full) +
          proxyCard(snapshot, full) +
          coverageCard(snapshot) +
          '<article class="card span-7">' +
            '<div class="card-head"><h2>国内站点连通性</h2><span class="label">HTTP GET · 单次</span></div>' +
            connectivityRows(connectivity) +
            '<p class="note">HTTP 4xx/5xx 仍算站点有响应；只记录一次 GET 的状态码与耗时，不判断内容可用或链路质量。</p>' +
          '</article>' +
          dnsCard(snapshot, full) +
        '</section>' +
        '<section class="read">' +
          '<div class="label">怎么读这张卡</div>' +
          '<ol>' + (snapshot.limits || []).map(function (limit) { return '<li>' + escapeHtml(limit) + '</li>' }).join('') + '</ol>' +
        '</section>' +
        '<p class="privacy">默认脱敏：出口 IP、DNS 解析器与系统 DNS 服务器只显示首段。本机打开 <span class="mono">?full=1</span> 可显示完整值。</p>'
      : emptyCard()) +
    footer(snapshot) +
    '</div>\n</body>\n</html>\n'
}
