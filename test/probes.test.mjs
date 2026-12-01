import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  DEFAULT_TARGETS,
  DISCLAIMER,
  maskIp,
  parseConnectResponse,
  parseIpify,
  parseIpinfo,
  parseIpip,
  resolveConfig,
  runProbes,
} from '../src/probes.js'
import { renderCard } from '../src/card.js'

function response(status, text) {
  return {
    ok: status >= 200 && status < 400,
    status: status,
    body: { cancel: async function () {} },
    text: async function () { return text || '' },
  }
}

function makeFetch(routes) {
  return async function (url) {
    const key = String(url)
    const entry = routes[key]
    if (entry === undefined) throw new Error('unexpected fetch: ' + key)
    if (typeof entry === 'function') return entry()
    return entry
  }
}

function makeDns(overrides) {
  const settings = overrides || {}
  return {
    getServers: settings.getServers || function () { return ['127.0.0.1'] },
    resolve4: settings.resolve4 || async function (host) {
      if (host === 'whoami.akamai.net') return ['203.0.113.9']
      return ['198.51.100.4']
    },
    lookup: settings.lookup || function () { return { timedOut: true } },
  }
}

function happyRoutes() {
  return {
    'https://www.baidu.com/': response(200, '<title>baidu</title>'),
    'https://www.taobao.com/': response(200, ''),
    'https://www.qq.com/': response(200, ''),
    'https://myip.ipip.net': response(200, '当前 IP：203.0.113.42  来自于：中国 上海 上海'),
    'https://api.ipify.org?format=json': response(200, '{"ip":"203.0.113.42"}'),
    'https://ipinfo.io/json': response(200, '{"ip":"203.0.113.42"}'),
  }
}

function happyDeps(overrides) {
  const settings = overrides || {}
  return {
    fetch: settings.fetch || makeFetch(happyRoutes()),
    dns: settings.dns || makeDns(),
    now: settings.now || function () { return 1700000000000 },
    runId: settings.runId || 'test-run',
    tcpConnect: settings.tcpConnect || async function () { return { ok: true, ms: 12, error: '' } },
    httpConnect: settings.httpConnect || async function () { return { ok: true, statusCode: 200, ms: 9, error: '' } },
  }
}

test('default config is bounded and self-describing', () => {
  const cfg = resolveConfig({})
  assert.equal(cfg.proxyHost, '127.0.0.1')
  assert.equal(cfg.proxyPort, 7890)
  assert.equal(cfg.timeoutMs, 4000)
  assert.equal(cfg.connectCheck, true)
  assert.equal(cfg.targets.length, 3)
  assert.deepEqual(cfg.targets.map((target) => target.id), ['baidu', 'taobao', 'qq'])
  assert.deepEqual(cfg.dnsHosts, ['www.baidu.com', 'www.taobao.com', 'www.qq.com'])
})

test('config accepts a target list and clamps invalid values back to defaults', () => {
  const cfg = resolveConfig({
    targets: ['https://example.com/', { label: '示例', url: 'https://example.org/path' }, 'not a url'],
    proxyHost: 'bad host!',
    proxyPort: 70000,
    timeoutMs: 5000,
    connectCheck: false,
  })
  assert.equal(cfg.targets.length, 2)
  assert.equal(cfg.targets[0].url, 'https://example.com/')
  assert.equal(cfg.targets[1].label, '示例')
  assert.equal(cfg.proxyHost, '127.0.0.1')
  assert.equal(cfg.proxyPort, 7890)
  assert.equal(cfg.timeoutMs, 5000)
  assert.equal(cfg.connectCheck, false)
})

test('targets with credentials are rejected and defaults survive', () => {
  const credentialUrl = 'https://' + 'u' + ':' + 'p' + '@example.com/'
  const cfg = resolveConfig({ targets: [credentialUrl] })
  assert.deepEqual(cfg.targets.map((target) => target.id), DEFAULT_TARGETS.map((target) => target.id))
})

test('maskIp keeps an address recognisable without exposing it', () => {
  assert.equal(maskIp('203.0.113.42'), '203.***.***.***')
  assert.equal(maskIp('2001:db8::1'), '2001:db8:****:****:****:****:****:****')
  assert.equal(maskIp('not-an-ip'), 'not-an-ip')
  assert.equal(maskIp(''), '***')
})

test('the ipip, ipify and ipinfo payloads parse without throwing', () => {
  const ipip = parseIpip('当前 IP：203.0.113.42 来自于：中国 上海 上海')
  assert.equal(ipip.ip, '203.0.113.42')
  assert.equal(ipip.location, '中国 上海 上海')
  assert.equal(parseIpip('203.0.113.42').ip, '203.0.113.42')

  const ipify = parseIpify('{"ip":"203.0.113.42"}')
  assert.equal(ipify.ip, '203.0.113.42')
  assert.equal(parseIpify('not json').ip, '')

  const ipinfo = parseIpinfo('{"ip":"203.0.113.42","city":"Shanghai","region":"Shanghai","country":"CN","org":"AS4134"}')
  assert.equal(ipinfo.ip, '203.0.113.42')
  assert.equal(ipinfo.location, 'Shanghai · Shanghai · CN')
  assert.equal(ipinfo.org, 'AS4134')
  assert.equal(parseIpinfo('[]').ip, '')
})

test('CONNECT reply parsing accepts HTTP/1.0 and HTTP/1.1', () => {
  assert.equal(parseConnectResponse('HTTP/1.1 200 Connection established'), 200)
  assert.equal(parseConnectResponse('HTTP/1.0 407 Proxy Authentication Required'), 407)
  assert.equal(parseConnectResponse('garbage'), 0)
})

test('a happy run records one result per question and no split verdict', async () => {
  const snapshot = await runProbes({}, happyDeps())
  assert.equal(snapshot.disclaimer, DISCLAIMER)
  assert.equal(snapshot.version, 1)
  assert.equal(snapshot.runId, 'test-run')
  assert.equal(snapshot.probes.length, 6)
  assert.deepEqual(snapshot.counts, { ok: 6, fail: 0, timeout: 0, skipped: 0, total: 6 })
  assert.deepEqual(snapshot.coverage, { observed: 4, total: 4 })
  assert.equal(snapshot.scope.source, '本机 Node 进程')
  assert.equal(snapshot.scope.hostname, undefined)
  assert.equal(snapshot.config.proxy.port, 7890)

  const egress = snapshot.probes.find((probe) => probe.group === 'egress')
  assert.equal(egress.evidence.ip, '203.0.113.42')
  assert.equal(egress.evidence.source, 'ipip')
  assert.equal(egress.evidence.attempts.length, 1)
  assert.match(egress.summary, /myip\.ipip\.net/)

  const dns = snapshot.probes.find((probe) => probe.group === 'dns')
  assert.equal(dns.evidence.whoami.addresses[0], '203.0.113.9')
  assert.equal(dns.evidence.systemServers[0], '127.0.0.1')
  assert.equal(dns.status, 'ok')

  const proxy = snapshot.probes.find((probe) => probe.group === 'proxy')
  assert.equal(proxy.evidence.tcp.ok, true)
  assert.equal(proxy.evidence.connect.statusCode, 200)
  assert.match(proxy.summary, /CONNECT 隧道建立成功/)

  assert.equal(typeof snapshot.finishedAt, 'number')
  assert.equal(snapshot.finishedAt, snapshot.startedAt)
})

test('the card masks addresses by default and keeps its scope disclaimer', async () => {
  const snapshot = await runProbes({}, happyDeps())
  const html = renderCard(snapshot)
  assert.match(html, /仅代表本机，不代表手机侧分流已生效。/)
  assert.match(html, /203\.\*\*\*\.\*\*\*\.\*\*\*/)
  assert.equal(html.includes('203.0.113.42'), false, 'full egress IP leaked into the default card')
  assert.equal(html.includes('203.0.113.9'), false, 'full resolver IP leaked into the default card')
  assert.equal(html.includes('198.51.100.4'), false, 'full site address leaked into the default card')
  assert.equal(html.includes('<script'), false)

  const full = renderCard(snapshot, { full: true })
  assert.equal(full.includes('203.0.113.42'), true)
  assert.equal(full.includes('203.0.113.9'), true)
})

test('the empty card is still a card, not an error page', () => {
  const html = renderCard(null)
  assert.match(html, /还没有运行过探测/)
  assert.match(html, /仅代表本机，不代表手机侧分流已生效。/)
  assert.equal(html.includes('<script'), false)
})

test('card output escapes a hostile target label', async () => {
  const snapshot = await runProbes({
    targets: [{ label: '<img src=x onerror=alert(1)>', url: 'https://example.com/' }],
  }, happyDeps({
    fetch: makeFetch({
      'https://example.com/': response(200, ''),
      'https://myip.ipip.net': response(200, '当前 IP：203.0.113.42'),
      'https://api.ipify.org?format=json': response(200, '{"ip":"203.0.113.42"}'),
      'https://ipinfo.io/json': response(200, '{"ip":"203.0.113.42"}'),
    }),
  }))
  const html = renderCard(snapshot)
  assert.equal(html.includes('<img src=x onerror=alert(1)>'), false)
  assert.equal(html.includes('&lt;img src=x onerror=alert(1)&gt;'), true)
})

test('a failed site is a failure result, not a thrown run', async () => {
  const fetch = makeFetch({
    'https://www.baidu.com/': async function () { throw new Error('socket closed') },
    'https://www.taobao.com/': response(500, ''),
    'https://www.qq.com/': response(200, ''),
    'https://myip.ipip.net': response(200, '当前 IP：203.0.113.42'),
  })
  const snapshot = await runProbes({}, happyDeps({ fetch: fetch }))
  const sites = snapshot.probes.filter((probe) => probe.group === 'connectivity')
  assert.equal(sites[0].status, 'fail')
  assert.equal(sites[1].status, 'ok')
  assert.match(sites[1].summary, /HTTP 500/)
  assert.equal(sites[2].status, 'ok')
  assert.equal(snapshot.probes.length, 6)
})

test('an aborted request is labelled timeout', async () => {
  const abort = Object.assign(new Error('aborted'), { name: 'AbortError' })
  const fetch = makeFetch({
    'https://www.baidu.com/': async function () { throw abort },
    'https://www.taobao.com/': response(200, ''),
    'https://www.qq.com/': response(200, ''),
    'https://myip.ipip.net': async function () { throw abort },
  })
  const snapshot = await runProbes({}, happyDeps({ fetch: fetch }))
  const sites = snapshot.probes.filter((probe) => probe.group === 'connectivity')
  assert.equal(sites[0].status, 'timeout')
  const egress = snapshot.probes.find((probe) => probe.group === 'egress')
  assert.equal(egress.status, 'timeout')
  assert.equal(snapshot.counts.timeout >= 2, true)
})

test('egress falls back to the next endpoint and records every attempt', async () => {
  const fetch = makeFetch({
    'https://www.baidu.com/': response(200, ''),
    'https://www.taobao.com/': response(200, ''),
    'https://www.qq.com/': response(200, ''),
    'https://myip.ipip.net': async function () { throw new Error('upstream 502') },
    'https://api.ipify.org?format=json': response(200, '{"ip":"203.0.113.42"}'),
  })
  const snapshot = await runProbes({}, happyDeps({ fetch: fetch }))
  const egress = snapshot.probes.find((probe) => probe.group === 'egress')
  assert.equal(egress.status, 'ok')
  assert.equal(egress.evidence.ip, '203.0.113.42')
  assert.equal(egress.evidence.source, 'ipify')
  assert.equal(egress.evidence.attempts.length, 2)
  assert.equal(egress.evidence.attempts[0].source, 'ipip')
  assert.match(egress.evidence.attempts[0].error, /502/)
})

test('no egress endpoint answering is an empty result, not an exception', async () => {
  const fail = async function () { throw new Error('offline') }
  const fetch = makeFetch({
    'https://www.baidu.com/': fail,
    'https://www.taobao.com/': fail,
    'https://www.qq.com/': fail,
    'https://myip.ipip.net': fail,
    'https://api.ipify.org?format=json': fail,
    'https://ipinfo.io/json': fail,
  })
  const snapshot = await runProbes({}, happyDeps({ fetch: fetch }))
  const egress = snapshot.probes.find((probe) => probe.group === 'egress')
  assert.equal(egress.status, 'fail')
  assert.equal(egress.evidence.ip, '')
  assert.equal(egress.evidence.attempts.length, 3)
  assert.match(egress.summary, /都没有回显/)
})

test('proxy failure stops at TCP and reports the address', async () => {
  let connects = 0
  const snapshot = await runProbes({}, happyDeps({
    tcpConnect: async function () { return { ok: false, ms: 4, error: 'connect ECONNREFUSED' } },
    httpConnect: async function () { connects += 1; return { ok: true, statusCode: 200 } },
  }))
  const proxy = snapshot.probes.find((probe) => probe.group === 'proxy')
  assert.equal(proxy.status, 'fail')
  assert.match(proxy.summary, /127\.0\.0\.1:7890 不可达/)
  assert.equal(connects, 0)
})

test('proxy auth-required is reachable but not a successful tunnel', async () => {
  const snapshot = await runProbes({}, happyDeps({
    httpConnect: async function () { return { ok: false, statusCode: 407, ms: 8, error: 'CONNECT returned 407' } },
  }))
  const proxy = snapshot.probes.find((probe) => probe.group === 'proxy')
  assert.equal(proxy.status, 'ok')
  assert.match(proxy.summary, /CONNECT 返回 407/)
  assert.equal(proxy.evidence.connect.statusCode, 407)
})

test('CONNECT checking can be turned off without faking a tunnel', async () => {
  let connects = 0
  const snapshot = await runProbes({ connectCheck: false }, happyDeps({
    httpConnect: async function () { connects += 1; return { ok: true, statusCode: 200 } },
  }))
  const proxy = snapshot.probes.find((probe) => probe.group === 'proxy')
  assert.equal(connects, 0)
  assert.equal(proxy.evidence.connect, null)
  assert.match(proxy.summary, /检查已关闭/)
})

test('DNS falls back to OS lookup when c-ares is refused', async () => {
  const dns = makeDns({
    resolve4: async function () { throw Object.assign(new Error('queryA ECONNREFUSED'), { code: 'ECONNREFUSED' }) },
    lookup: async function (host) {
      if (host === 'whoami.akamai.net') return [{ address: '203.0.113.9', family: 4 }]
      return [{ address: '198.51.100.4', family: 4 }]
    },
  })
  const snapshot = await runProbes({}, happyDeps({ dns: dns }))
  const record = snapshot.probes.find((probe) => probe.group === 'dns')
  assert.equal(record.status, 'ok')
  assert.equal(record.evidence.whoami.addresses[0], '203.0.113.9')
  assert.equal(record.evidence.whoami.method, 'os-lookup')
  assert.match(record.evidence.whoami.caresError, /ECONNREFUSED/)
  assert.equal(record.evidence.resolutions.every((item) => item.ok), true)
})

test('DNS with only a system server list still reports a source', async () => {
  const dns = {
    getServers: function () { return ['127.0.0.1'] },
    resolve4: async function () { throw new Error('queryA ECONNREFUSED') },
  }
  const snapshot = await runProbes({}, happyDeps({ dns: dns }))
  const record = snapshot.probes.find((probe) => probe.group === 'dns')
  assert.equal(record.status, 'ok')
  assert.match(record.summary, /仅取得系统 DNS 配置/)
  assert.deepEqual(record.evidence.systemServers, ['127.0.0.1'])
})

test('a deps object that throws everywhere never rejects runProbes', async () => {
  const snapshot = await runProbes({}, {
    now: function () { return 1700000000000 },
    runId: 'chaos',
    fetch: async function () { throw new Error('no network') },
    dns: {
      getServers: function () { throw new Error('no dns config') },
      resolve4: async function () { throw new Error('no dns') },
    },
    tcpConnect: async function () { throw new Error('no tcp') },
    httpConnect: async function () { throw new Error('no connect') },
  })
  assert.equal(snapshot.runId, 'chaos')
  assert.equal(snapshot.probes.length, 6)
  assert.equal(snapshot.probes.every((probe) => probe.status === 'fail' || probe.status === 'timeout'), true)
  assert.equal(snapshot.coverage.observed, 0)
  assert.equal(snapshot.disclaimer, DISCLAIMER)
})

test('runProbes still works without a global fetch by failing its network probes', async () => {
  const original = globalThis.fetch
  try {
    // @ts-ignore deliberate mutation for a runtime-capability test
    globalThis.fetch = undefined
    const snapshot = await runProbes({}, {
      now: function () { return 1700000000000 },
      runId: 'no-fetch',
      dns: makeDns(),
      tcpConnect: async function () { return { ok: false, ms: 1, error: 'connect ECONNREFUSED' } },
      httpConnect: async function () { return { ok: false, statusCode: 0, ms: 1, error: 'skipped' } },
    })
    assert.equal(snapshot.runId, 'no-fetch')
    assert.equal(snapshot.probes.length, 6)
    const sites = snapshot.probes.filter((probe) => probe.group === 'connectivity')
    assert.equal(sites.every((probe) => probe.status === 'fail'), true)
  } finally {
    globalThis.fetch = original
  }
})
