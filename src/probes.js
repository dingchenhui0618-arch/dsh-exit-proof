// Probe engine for dsh-exit-proof.
//
// Every probe answers one narrow question and records only what it saw:
//
//   1. Did an HTTP request to a domestic site get a response, and how long?
//   2. Which public IP did an egress endpoint return, and with what geography?
//   3. Which resolver address does a DNS "whoami" service echo, and what does
//      the system resolver return for the probe hosts?
//   4. Is the configured local proxy port accepting TCP, and does it complete
//      an HTTP CONNECT tunnel?
//
// There is deliberately no "split routing passed" verdict. A successful probe
// on this machine says nothing about a phone, a router, or an upstream node.

import * as dnsPromises from 'node:dns/promises'
import { connect as netConnect } from 'node:net'

export const DEFAULT_TARGETS = Object.freeze([
  Object.freeze({ id: 'baidu', label: '百度', url: 'https://www.baidu.com/' }),
  Object.freeze({ id: 'taobao', label: '淘宝', url: 'https://www.taobao.com/' }),
  Object.freeze({ id: 'qq', label: '腾讯', url: 'https://www.qq.com/' }),
])

export const EGRESS_ENDPOINTS = Object.freeze([
  Object.freeze({ id: 'ipip', label: 'myip.ipip.net', url: 'https://myip.ipip.net' }),
  Object.freeze({ id: 'ipify', label: 'api.ipify.org', url: 'https://api.ipify.org?format=json' }),
  Object.freeze({ id: 'ipinfo', label: 'ipinfo.io', url: 'https://ipinfo.io/json' }),
])

export const WHOAMI_HOST = 'whoami.akamai.net'
export const PROXY_CONNECT_TARGET = Object.freeze({ host: 'www.baidu.com', port: 443 })

export const DEFAULT_PROXY_PORT = 7890
export const DEFAULT_TIMEOUT_MS = 4000
export const DISCLAIMER = '仅代表本机，不代表手机侧分流已生效。'

const LIMITS = Object.freeze([
  '只记录本机这一次运行的网络路径；手机、路由器、上游节点的规则不在这张卡片的证据范围内。',
  '出口 IP 与 DNS 回显来自第三方公开端点，只说明这些端点看到的路径，不构成对分流规则的判断。',
  '代理端口可达不等于分流命中；CONNECT 隧道建立成功也不等于目标流量一定走了代理。',
])

const IPV4 = /^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$/
const IPV6 = /^[0-9a-f]{1,4}:[0-9a-f:]{2,39}$/i

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function integer(value, fallback, min, max) {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  if (!Number.isFinite(parsed)) return fallback
  const rounded = Math.trunc(parsed)
  if (rounded < min || rounded > max) return fallback
  return rounded
}

function hostnameOf(url) {
  try {
    return new URL(url).hostname
  } catch (error) {
    return ''
  }
}

function normaliseTarget(entry, index) {
  if (typeof entry === 'string') {
    const url = entry.trim()
    const host = hostnameOf(url)
    if (host.length === 0) return undefined
    return { id: host.replace(/[^a-z0-9]/gi, '-').toLowerCase() || 'site-' + index, label: host, url: url }
  }
  if (entry === null || typeof entry !== 'object') return undefined
  const url = typeof entry.url === 'string' ? entry.url.trim() : ''
  const host = hostnameOf(url)
  if (host.length === 0) return undefined
  const label = typeof entry.label === 'string' && entry.label.trim().length > 0
    ? entry.label.trim().slice(0, 40)
    : host
  const id = typeof entry.id === 'string' && /^[a-z0-9-]{1,32}$/i.test(entry.id)
    ? entry.id
    : host.replace(/[^a-z0-9]/gi, '-').toLowerCase() || 'site-' + index
  return { id: id, label: label, url: url }
}

function isHttpUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return false
  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.username === '' && url.password === ''
  } catch (error) {
    return false
  }
}

/**
 * Turn user configuration into a bounded, validated probe plan.
 * Invalid values fall back instead of throwing: this plugin must never take
 * the host down because a profile patch carried a typo.
 */
export function resolveConfig(config) {
  const source = config !== null && typeof config === 'object' ? config : {}

  const targets = []
  const rawTargets = Array.isArray(source.targets) ? source.targets.slice(0, 5) : []
  for (let index = 0; index < rawTargets.length; index += 1) {
    const target = normaliseTarget(rawTargets[index], index)
    if (target !== undefined && isHttpUrl(target.url)) targets.push(target)
  }
  const finalTargets = targets.length > 0 ? targets : DEFAULT_TARGETS.map((target) => ({ ...target }))

  const proxyHostRaw = typeof source.proxyHost === 'string' ? source.proxyHost.trim() : ''
  const proxyHostValid = /^[a-z0-9._:-]{1,253}$/i.test(proxyHostRaw)
  const proxyHost = proxyHostValid ? proxyHostRaw : '127.0.0.1'

  const timeoutMs = integer(source.timeoutMs, DEFAULT_TIMEOUT_MS, 1000, 15000)
  const proxyPort = integer(source.proxyPort, DEFAULT_PROXY_PORT, 1, 65535)
  const connectCheck = source.connectCheck !== false

  return {
    targets: finalTargets,
    proxyHost: proxyHost,
    proxyPort: proxyPort,
    timeoutMs: timeoutMs,
    connectCheck: connectCheck,
    dnsHosts: Array.from(new Set(finalTargets.map((target) => hostnameOf(target.url)).filter(Boolean))).slice(0, 5),
  }
}

export function isIp(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  const match = IPV4.exec(trimmed)
  if (match !== null) {
    for (let i = 1; i <= 4; i += 1) {
      const part = Number(match[i])
      if (part < 0 || part > 255) return false
    }
    return true
  }
  return IPV6.test(trimmed) && trimmed.includes(':')
}

/** Mask an address so a card can be shared without leaking the full value. */
export function maskIp(value) {
  if (typeof value !== 'string') return '***'
  const trimmed = value.trim()
  const match = IPV4.exec(trimmed)
  if (match !== null) return match[1] + '.***.***.***'
  if (IPV6.test(trimmed) && trimmed.includes(':')) {
    const parts = trimmed.split(':')
    const head = parts.slice(0, 2).join(':')
    return head + ':****:****:****:****:****:****'
  }
  return trimmed.length === 0 ? '***' : trimmed
}

export function excerpt(value, max) {
  const text = typeof value === 'string' ? value : String(value ?? '')
  return text.length > max ? text.slice(0, max) + '…' : text
}

function shortError(error) {
  if (error === null || error === undefined) return 'unknown error'
  if (typeof error === 'string') return excerpt(error, 120)
  const code = typeof error.code === 'string' ? error.code : ''
  const message = typeof error.message === 'string' ? error.message : String(error)
  const text = code.length > 0 && message.includes(code) === false ? code + ': ' + message : message
  return excerpt(text, 120)
}

function isAbort(error) {
  return error !== null && typeof error === 'object' && (error.name === 'AbortError' || error.name === 'TimeoutError')
}

function msSince(started, now) {
  return Math.max(0, Math.trunc(now() - started))
}

async function request(url, options, fetchImpl) {
  const started = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(function () { controller.abort() }, options.timeoutMs)
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': 'dsh-exit-proof/0.1.0 (+https://github.com/dingchenhui0618-arch/dsh-exit-proof)' },
    })
    const status = typeof response.status === 'number' ? response.status : 0
    const ok = typeof response.ok === 'boolean' ? response.ok : status >= 200 && status < 400
    let text = ''
    if (options.readText === true) {
      text = await response.text()
    } else if (response.body !== null && typeof response.body === 'object' && typeof response.body.cancel === 'function') {
      try { await response.body.cancel() } catch (error) { /* body already consumed */ }
    }
    return { ok: ok, status: status, text: text, ms: Date.now() - started, timeout: false }
  } catch (error) {
    return {
      ok: false,
      status: 0,
      text: '',
      ms: Date.now() - started,
      timeout: isAbort(error) || controller.signal.aborted,
      error: shortError(error),
    }
  } finally {
    clearTimeout(timer)
  }
}

function baseProbe(fields) {
  return {
    id: fields.id,
    group: fields.group,
    label: fields.label,
    status: fields.status,
    summary: fields.summary,
    detail: fields.detail || '',
    ms: fields.ms || 0,
    evidence: fields.evidence || {},
  }
}

function failedProbe(id, group, label, error) {
  return baseProbe({
    id: id,
    group: group,
    label: label,
    status: 'fail',
    summary: '探测未完成',
    detail: '探测程序自身异常：' + shortError(error),
    evidence: { error: shortError(error) },
  })
}

async function probeSite(target, config, fetchImpl) {
  const response = await request(target.url, { timeoutMs: config.timeoutMs, readText: false }, fetchImpl)
  if (response.error !== undefined) {
    return baseProbe({
      id: target.id,
      group: 'connectivity',
      label: target.label,
      status: response.timeout ? 'timeout' : 'fail',
      summary: response.timeout ? '请求超时' : '请求失败',
      detail: '目标：' + target.url + '。' + (response.timeout ? '在 ' + config.timeoutMs + 'ms 内没有完成请求。' : shortError(response.error)),
      ms: response.ms,
      evidence: { url: target.url, timeout: response.timeout, error: response.error, ms: response.ms },
    })
  }
  const responded = response.status > 0
  return baseProbe({
    id: target.id,
    group: 'connectivity',
    label: target.label,
    status: responded ? 'ok' : 'fail',
    summary: 'HTTP ' + String(response.status) + ' · ' + String(response.ms) + ' ms',
    detail: '目标：' + target.url + '。只记录一次 GET 的响应码与耗时；HTTP 4xx/5xx 仍算站点有响应，不代表内容可用。',
    ms: response.ms,
    evidence: { url: target.url, httpStatus: response.status, ok: response.ok, ms: response.ms },
  })
}

export function parseIpip(text) {
  const raw = typeof text === 'string' ? text : ''
  const labelled = raw.match(/当前\s*IP[：:]\s*([0-9a-fA-F:.]+)/)
  const fallback = raw.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/)
  const locationMatch = raw.match(/来自于[：:]\s*([^\r\n]+)/)
  const ip = labelled !== null && typeof labelled[1] === 'string'
    ? labelled[1].trim()
    : (fallback !== null ? fallback[0].trim() : '')
  return {
    ip: ip,
    location: locationMatch !== null ? locationMatch[1].trim().slice(0, 120) : '',
    raw: excerpt(raw.trim(), 200),
  }
}

export function parseIpify(text) {
  try {
    const parsed = JSON.parse(String(text ?? ''))
    return {
      ip: typeof parsed.ip === 'string' ? parsed.ip.trim() : '',
      location: '',
      raw: excerpt(String(text ?? '').trim(), 200),
    }
  } catch (error) {
    return { ip: '', location: '', raw: excerpt(String(text ?? '').trim(), 200) }
  }
}

export function parseIpinfo(text) {
  try {
    const parsed = JSON.parse(String(text ?? ''))
    const location = [parsed.city, parsed.region, parsed.country].filter(function (part) {
      return typeof part === 'string' && part.length > 0
    }).join(' · ')
    return {
      ip: typeof parsed.ip === 'string' ? parsed.ip.trim() : '',
      location: location,
      org: typeof parsed.org === 'string' ? parsed.org.trim().slice(0, 120) : '',
      raw: excerpt(String(text ?? '').trim(), 200),
    }
  } catch (error) {
    return { ip: '', location: '', raw: excerpt(String(text ?? '').trim(), 200) }
  }
}

const EGRESS_PARSERS = { ipip: parseIpip, ipify: parseIpify, ipinfo: parseIpinfo }

async function probeEgress(config, fetchImpl) {
  const attempts = []
  for (const endpoint of EGRESS_ENDPOINTS) {
    const response = await request(endpoint.url, { timeoutMs: config.timeoutMs, readText: true }, fetchImpl)
    const attempt = {
      source: endpoint.id,
      label: endpoint.label,
      url: endpoint.url,
      ms: response.ms,
      httpStatus: response.status,
      timeout: response.timeout,
      error: response.error || '',
    }
    if (response.error === undefined && response.status > 0) {
      const parsed = EGRESS_PARSERS[endpoint.id](response.text)
      attempt.ip = parsed.ip || ''
      attempt.location = parsed.location || ''
      if (parsed.org !== undefined) attempt.org = parsed.org
      attempt.raw = parsed.raw
      if (isIp(parsed.ip)) {
        attempts.push(attempt)
        return baseProbe({
          id: 'egress-ip',
          group: 'egress',
          label: '出口 IP',
          status: 'ok',
          summary: '已从 ' + endpoint.label + ' 取得公网 IP',
          detail: '该地址是端点看到的请求来源，不是对本机路由规则的判断。',
          ms: response.ms,
          evidence: {
            ip: parsed.ip,
            location: parsed.location || '未回显',
            org: parsed.org || '',
            source: endpoint.id,
            sourceLabel: endpoint.label,
            sourceUrl: endpoint.url,
            attempts: attempts,
          },
        })
      }
    }
    attempts.push(attempt)
  }
  return baseProbe({
    id: 'egress-ip',
    group: 'egress',
    label: '出口 IP',
    status: attempts.some(function (attempt) { return attempt.timeout }) ? 'timeout' : 'fail',
    summary: '三个端点都没有回显可解析的 IP',
    detail: '可能是网络不可达、端点被拦截，或响应格式变化。未取得出口 IP 不等于分流失败。',
    ms: attempts.reduce(function (total, attempt) { return total + attempt.ms }, 0),
    evidence: { ip: '', location: '', source: '', attempts: attempts },
  })
}

function raceWithTimeout(promise, timeoutMs) {
  let timer
  const timeout = new Promise(function (resolve) {
    timer = setTimeout(function () { resolve({ timedOut: true }) }, timeoutMs)
  })
  return Promise.race([promise, timeout]).finally(function () { clearTimeout(timer) })
}

function lookupAddresses(result) {
  if (Array.isArray(result)) {
    return result.map(function (entry) {
      return entry !== null && typeof entry === 'object' && typeof entry.address === 'string' ? entry.address : ''
    }).filter(Boolean)
  }
  if (result !== null && typeof result === 'object' && typeof result.address === 'string') return [result.address]
  return []
}

async function resolveHost(dnsApi, host, timeoutMs) {
  const started = Date.now()
  let caresError = ''
  try {
    const result = await raceWithTimeout(Promise.resolve(dnsApi.resolve4(host)), timeoutMs)
    if (result !== null && typeof result === 'object' && result.timedOut === true) {
      return { host: host, ok: false, addresses: [], ms: Date.now() - started, error: 'timeout', method: 'c-ares' }
    }
    const addresses = Array.isArray(result) ? result.slice(0, 8) : []
    if (addresses.length > 0) {
      return { host: host, ok: true, addresses: addresses, ms: Date.now() - started, error: '', method: 'c-ares' }
    }
    caresError = 'empty answer'
  } catch (error) {
    caresError = shortError(error)
  }

  // On Windows the configured server may be a local sinkhole that the OS
  // resolver reaches over a different path; c-ares UDP can be refused even
  // while normal name resolution works. Fall back to lookup and say so.
  if (typeof dnsApi.lookup === 'function') {
    try {
      const result = await raceWithTimeout(Promise.resolve(dnsApi.lookup(host, { all: true, verbatim: true })), timeoutMs)
      if (result !== null && typeof result === 'object' && result.timedOut === true) {
        return { host: host, ok: false, addresses: [], ms: Date.now() - started, error: 'timeout', method: 'os-lookup', caresError: caresError }
      }
      const addresses = lookupAddresses(result).slice(0, 8)
      return {
        host: host,
        ok: addresses.length > 0,
        addresses: addresses,
        ms: Date.now() - started,
        error: addresses.length > 0 ? '' : (caresError || 'empty answer'),
        method: 'os-lookup',
        caresError: caresError,
      }
    } catch (error) {
      return {
        host: host,
        ok: false,
        addresses: [],
        ms: Date.now() - started,
        error: shortError(error),
        method: 'os-lookup',
        caresError: caresError,
      }
    }
  }

  return { host: host, ok: false, addresses: [], ms: Date.now() - started, error: caresError, method: 'c-ares' }
}

async function probeDns(config, dnsApi) {
  let systemServers = []
  try {
    const servers = await dnsApi.getServers()
    systemServers = Array.isArray(servers) ? servers.slice(0, 8) : []
  } catch (error) {
    systemServers = []
  }

  const whoami = await resolveHost(dnsApi, WHOAMI_HOST, config.timeoutMs)
  const resolutions = await Promise.all(config.dnsHosts.map(function (host) {
    return resolveHost(dnsApi, host, config.timeoutMs)
  }))

  const resolved = resolutions.some(function (item) { return item.ok })
  const observed = whoami.ok || resolved || systemServers.length > 0
  const summary = whoami.ok
    ? 'DNS 解析链末端已回显'
    : (resolved ? '系统解析成功，回显端点未取得' : (systemServers.length > 0 ? '仅取得系统 DNS 配置' : '未取得解析证据'))

  return baseProbe({
    id: 'dns-provenance',
    group: 'dns',
    label: 'DNS 解析来源',
    status: observed ? 'ok' : (whoami.error === 'timeout' ? 'timeout' : 'fail'),
    summary: summary,
    detail: 'whoami.akamai.net 的 A 记录由 Akamai 回显 DNS 解析链末端地址，不是本机公网 IP；DoH、代理或 TUN 改写都可能改变结果。',
    ms: Math.max(whoami.ms, resolutions.reduce(function (max, item) { return Math.max(max, item.ms) }, 0)),
    evidence: {
      whoami: whoami,
      systemServers: systemServers,
      resolutions: resolutions,
    },
  })
}

export function defaultTcpConnect(options) {
  return new Promise(function (resolve) {
    const started = Date.now()
    const socket = netConnect({ host: options.host, port: options.port })
    let settled = false
    const finish = function (ok, error) {
      if (settled) return
      settled = true
      try { socket.destroy() } catch (inner) { /* already gone */ }
      resolve({ ok: ok, ms: Date.now() - started, error: error || '' })
    }
    socket.setTimeout(options.timeoutMs, function () { finish(false, 'timeout') })
    socket.once('connect', function () { finish(true, '') })
    socket.once('error', function (error) { finish(false, shortError(error)) })
  })
}

export function parseConnectResponse(head) {
  const match = String(head || '').match(/^HTTP\/1\.[01]\s+(\d{3})\s*/)
  return match === null ? 0 : Number(match[1])
}

export function defaultHttpConnect(options) {
  return new Promise(function (resolve) {
    const started = Date.now()
    const socket = netConnect({ host: options.host, port: options.port })
    let settled = false
    let timer
    let buffer = ''
    const finish = function (ok, statusCode, error) {
      if (settled) return
      settled = true
      if (timer !== undefined) clearTimeout(timer)
      try { socket.destroy() } catch (inner) { /* already gone */ }
      resolve({ ok: ok, statusCode: statusCode || 0, ms: Date.now() - started, error: error || '' })
    }
    timer = setTimeout(function () { finish(false, 0, 'timeout') }, options.timeoutMs)
    socket.setNoDelay(true)
    socket.once('error', function (error) { finish(false, 0, shortError(error)) })
    socket.once('connect', function () {
      const authority = options.targetHost + ':' + String(options.targetPort)
      socket.write('CONNECT ' + authority + ' HTTP/1.1\r\nHost: ' + authority + '\r\nProxy-Connection: Keep-Alive\r\n\r\n')
    })
    socket.on('data', function (chunk) {
      buffer += chunk.toString('latin1')
      if (buffer.length > 4096) {
        finish(false, 0, 'reply too large')
        return
      }
      const end = buffer.indexOf('\r\n\r\n')
      if (end < 0) return
      const head = buffer.slice(0, buffer.indexOf('\r\n'))
      const statusCode = parseConnectResponse(head)
      if (statusCode === 0) {
        finish(false, 0, 'unparsed CONNECT reply')
        return
      }
      finish(statusCode === 200, statusCode, statusCode === 200 ? '' : 'CONNECT returned ' + String(statusCode))
    })
  })
}

async function probeProxy(config, deps) {
  const tcpConnect = deps.tcpConnect || defaultTcpConnect
  const httpConnect = deps.httpConnect || defaultHttpConnect
  const address = config.proxyHost + ':' + String(config.proxyPort)

  let tcp
  try {
    tcp = await tcpConnect({ host: config.proxyHost, port: config.proxyPort, timeoutMs: Math.min(config.timeoutMs, 3000) })
  } catch (error) {
    tcp = { ok: false, ms: 0, error: shortError(error) }
  }

  if (!tcp || tcp.ok !== true) {
    const timeout = tcp !== null && typeof tcp === 'object' && typeof tcp.error === 'string' && tcp.error.includes('timeout')
    const failedMs = tcp !== null && typeof tcp === 'object' && typeof tcp.ms === 'number' ? tcp.ms : 0
    return baseProbe({
      id: 'proxy-port',
      group: 'proxy',
      label: '指定代理端口',
      status: timeout ? 'timeout' : 'fail',
      summary: address + ' 不可达',
      detail: 'TCP 连接没有建立。端口没开、地址写错，或代理未运行，都会得到这个结果。',
      ms: failedMs,
      evidence: { host: config.proxyHost, port: config.proxyPort, tcp: tcp, connect: null },
    })
  }

  let connect = null
  if (config.connectCheck) {
    try {
      connect = await httpConnect({
        host: config.proxyHost,
        port: config.proxyPort,
        timeoutMs: Math.min(config.timeoutMs, 3000),
        targetHost: PROXY_CONNECT_TARGET.host,
        targetPort: PROXY_CONNECT_TARGET.port,
      })
    } catch (error) {
      connect = { ok: false, statusCode: 0, ms: 0, error: shortError(error) }
    }
  }

  const tunnelOk = connect !== null && connect.ok === true
  const summary = config.connectCheck === false
    ? '端口可达，CONNECT 检查已关闭'
    : (tunnelOk
      ? '端口可达，CONNECT 隧道建立成功'
      : (connect !== null && connect.statusCode > 0
        ? '端口可达，CONNECT 返回 ' + String(connect.statusCode)
        : '端口可达，CONNECT 未建立'))

  return baseProbe({
    id: 'proxy-port',
    group: 'proxy',
    label: '指定代理端口',
    status: 'ok',
    summary: summary,
    detail: '只证明本机到这个端口的 TCP/HTTP CONNECT 可用；不证明分流规则命中，也不证明目标站点走了代理。',
    ms: (typeof tcp.ms === 'number' ? tcp.ms : 0) + (connect !== null && typeof connect.ms === 'number' ? connect.ms : 0),
    evidence: {
      host: config.proxyHost,
      port: config.proxyPort,
      connectCheck: config.connectCheck,
      tcp: tcp,
      connect: connect,
      connectTarget: PROXY_CONNECT_TARGET,
    },
  })
}

function groupCoverage(probes) {
  const groups = { connectivity: false, egress: false, dns: false, proxy: false }
  for (const probe of probes) {
    if (probe.status === 'ok' && groups[probe.group] !== undefined) groups[probe.group] = true
  }
  return {
    observed: Object.values(groups).filter(Boolean).length,
    total: Object.keys(groups).length,
  }
}

/**
 * Run all probes and return one snapshot. Per-probe failures become probe
 * results; this function does not throw because the host route must answer.
 */
export async function runProbes(config, deps) {
  const options = deps !== null && typeof deps === 'object' ? deps : {}
  const cfg = resolveConfig(config)
  const now = typeof options.now === 'function' ? options.now : Date.now
  const fetchImpl = typeof options.fetch === 'function'
    ? options.fetch
    : (typeof globalThis.fetch === 'function'
      ? globalThis.fetch
      : async function () { throw new Error('fetch is unavailable in this Node runtime') })
  const dnsApi = options.dns && typeof options.dns === 'object' ? options.dns : dnsPromises
  const startedAt = now()
  const runId = typeof options.runId === 'string' && options.runId.length > 0
    ? options.runId
    : 'run-' + String(startedAt)

  const probeList = []

  const siteTasks = cfg.targets.map(function (target) {
    return probeSite(target, cfg, fetchImpl).catch(function (error) {
      return failedProbe(target.id, 'connectivity', target.label, error)
    })
  })
  const egressTask = probeEgress(cfg, fetchImpl).catch(function (error) {
    return failedProbe('egress-ip', 'egress', '出口 IP', error)
  })
  const dnsTask = probeDns(cfg, dnsApi).catch(function (error) {
    return failedProbe('dns-provenance', 'dns', 'DNS 解析来源', error)
  })
  const proxyTask = probeProxy(cfg, options).catch(function (error) {
    return failedProbe('proxy-port', 'proxy', '指定代理端口', error)
  })

  const results = await Promise.all(siteTasks.concat([egressTask, dnsTask, proxyTask]))
  probeList.push.apply(probeList, results)

  const counts = { ok: 0, fail: 0, timeout: 0, skipped: 0, total: probeList.length }
  for (const probe of probeList) {
    if (counts[probe.status] !== undefined) counts[probe.status] += 1
  }

  const finishedAt = now()
  return {
    version: 1,
    runId: runId,
    startedAt: startedAt,
    finishedAt: finishedAt,
    durationMs: msSince(startedAt, now),
    scope: scopeOf(),
    config: publicConfig(cfg),
    disclaimer: DISCLAIMER,
    limits: LIMITS.slice(),
    counts: counts,
    coverage: groupCoverage(probeList),
    probes: probeList,
  }
}

function scopeOf() {
  return {
    source: '本机 Node 进程',
    platform: process.platform,
    arch: process.arch,
    authority: '本机单次观测',
    disclaimer: DISCLAIMER,
  }
}

export function publicConfig(cfg) {
  return {
    targets: cfg.targets.map(function (target) {
      return { id: target.id, label: target.label, url: target.url }
    }),
    proxy: { host: cfg.proxyHost, port: cfg.proxyPort },
    timeoutMs: cfg.timeoutMs,
    connectCheck: cfg.connectCheck,
    dnsHosts: cfg.dnsHosts.slice(),
  }
}

/** Build the small JSON document offered for download; it keeps full values. */
export function buildReport(snapshot) {
  return {
    generator: 'dsh-exit-proof',
    version: 1,
    disclaimer: DISCLAIMER,
    snapshot: snapshot,
  }
}
