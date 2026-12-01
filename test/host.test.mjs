import { strict as assert } from 'node:assert'
import test from 'node:test'
import { DISCLAIMER } from '../src/probes.js'
import { apply } from '../src/host.js'

const STARTED = 1700000000000

function makeSnapshot() {
  return {
    version: 1,
    runId: 'fixture-run',
    startedAt: STARTED,
    finishedAt: STARTED + 1234,
    durationMs: 1234,
    scope: { source: '本机 Node 进程', platform: 'test', arch: 'x64', authority: '本机单次观测', disclaimer: DISCLAIMER },
    config: {
      targets: [{ id: 'baidu', label: '百度', url: 'https://www.baidu.com/' }],
      proxy: { host: '127.0.0.1', port: 7890 },
      timeoutMs: 4000,
      connectCheck: true,
      dnsHosts: ['www.baidu.com'],
    },
    disclaimer: DISCLAIMER,
    limits: ['只代表本机这一次运行。'],
    counts: { ok: 4, fail: 0, timeout: 0, skipped: 0, total: 4 },
    coverage: { observed: 4, total: 4 },
    probes: [
      {
        id: 'baidu', group: 'connectivity', label: '百度', status: 'ok',
        summary: 'HTTP 200 · 12 ms', detail: '', ms: 12,
        evidence: { url: 'https://www.baidu.com/', httpStatus: 200, ok: true, ms: 12 },
      },
      {
        id: 'egress-ip', group: 'egress', label: '出口 IP', status: 'ok',
        summary: '已从 myip.ipip.net 取得公网 IP', detail: '', ms: 30,
        evidence: {
          ip: '203.0.113.42', location: '中国 上海', source: 'ipip', sourceLabel: 'myip.ipip.net',
          sourceUrl: 'https://myip.ipip.net',
          attempts: [{ source: 'ipip', label: 'myip.ipip.net', ms: 30, httpStatus: 200, ip: '203.0.113.42', location: '中国 上海' }],
        },
      },
      {
        id: 'dns-provenance', group: 'dns', label: 'DNS 解析来源', status: 'ok',
        summary: 'DNS 解析链末端已回显', detail: '', ms: 40,
        evidence: {
          whoami: { host: 'whoami.akamai.net', ok: true, addresses: ['203.0.113.9'], ms: 40, error: '', method: 'os-lookup' },
          systemServers: ['127.0.0.1'],
          resolutions: [{ host: 'www.baidu.com', ok: true, addresses: ['198.51.100.4'], ms: 20, error: '' }],
        },
      },
      {
        id: 'proxy-port', group: 'proxy', label: '指定代理端口', status: 'ok',
        summary: '端口可达，CONNECT 隧道建立成功', detail: '', ms: 22,
        evidence: {
          host: '127.0.0.1', port: 7890, connectCheck: true,
          tcp: { ok: true, ms: 10, error: '' },
          connect: { ok: true, statusCode: 200, ms: 12, error: '' },
          connectTarget: { host: 'www.baidu.com', port: 443 },
        },
      },
    ],
  }
}

function makeCtx(options) {
  const settings = options || {}
  const routes = []
  const disposers = []
  const ctx = {
    webServer: {
      register(route) {
        if (settings.registerThrows === true) throw new Error('webServer.register is unavailable')
        routes.push(route)
        if (settings.registerReturnsUndefined === true) return undefined
        return function () {
          const index = routes.indexOf(route)
          if (index >= 0) routes.splice(index, 1)
        }
      },
    },
    effect(fn) {
      const dispose = fn()
      const wrapped = typeof dispose === 'function' ? dispose : function () {}
      disposers.push(wrapped)
      return wrapped
    },
  }
  return {
    ctx: ctx,
    routes: routes,
    dispose() {
      const pending = disposers.splice(0)
      for (const dispose of pending) dispose()
    },
  }
}

function call(route, method, url) {
  return new Promise(function (resolve, reject) {
    const headers = {}
    let body = ''
    const res = {
      statusCode: 0,
      setHeader(name, value) { headers[String(name).toLowerCase()] = String(value) },
      end(chunk) {
        body += chunk === undefined ? '' : String(chunk)
        resolve({ status: res.statusCode, headers: headers, body: body })
      },
    }
    const req = { method: method, url: url, headers: {}, resume() {} }
    try {
      Promise.resolve(route.handler(req, res)).catch(reject)
    } catch (error) {
      reject(error)
    }
  })
}

async function waitFor(check, timeoutMs) {
  const deadline = Date.now() + (timeoutMs || 800)
  while (Date.now() < deadline) {
    const value = await check()
    if (value) return value
    await new Promise(function (resolve) { setTimeout(resolve, 10) })
  }
  throw new Error('condition not met before timeout')
}

function setup(options) {
  const settings = options || {}
  const made = makeCtx(settings)
  const runCalls = []
  const runProbes = settings.runProbes || async function () {
    runCalls.push(true)
    return makeSnapshot()
  }
  apply(made.ctx, {}, { runProbes: runProbes })
  const route = made.routes[0]
  return { made: made, route: route, runCalls: runCalls }
}

test('the host registers one prefix route under /dsh-exit-proof', () => {
  const h = setup()
  assert.equal(h.route.kind, 'prefix')
  assert.equal(h.route.path, '/dsh-exit-proof')
  assert.equal(typeof h.route.handler, 'function')
})

test('state starts empty, exposes effective config, and does not run probes', async () => {
  const h = setup()
  const res = await call(h.route, 'GET', '/dsh-exit-proof/state')
  assert.equal(res.status, 200)
  assert.equal(res.headers['content-type'], 'application/json; charset=utf-8')
  const body = JSON.parse(res.body)
  assert.equal(body.running, false)
  assert.equal(body.snapshot, null)
  assert.equal(body.disclaimer, DISCLAIMER)
  assert.equal(body.config.proxy.port, 7890)
  assert.equal(h.runCalls.length, 0, 'GET state must not start a probe run')
})

test('POST /run starts one run and the next state carries the snapshot', async () => {
  const h = setup()
  const post = await call(h.route, 'POST', '/dsh-exit-proof/run')
  assert.equal(post.status, 202)
  const accepted = JSON.parse(post.body)
  assert.equal(accepted.accepted, true)
  assert.equal(accepted.running, true)

  const state = await waitFor(async function () {
    const res = await call(h.route, 'GET', '/dsh-exit-proof/state')
    const body = JSON.parse(res.body)
    return body.snapshot ? body : undefined
  })
  assert.equal(state.running, false)
  assert.equal(state.snapshot.runId, 'fixture-run')
  assert.equal(h.runCalls.length, 1)
})

test('a second run request while one is in flight is refused, not queued', async () => {
  let release
  const gate = new Promise(function (resolve) { release = resolve })
  const h = setup({
    runProbes: async function () {
      h.runCalls.push(true)
      await gate
      return makeSnapshot()
    },
  })
  const first = JSON.parse((await call(h.route, 'POST', '/dsh-exit-proof/run')).body)
  assert.equal(first.accepted, true)
  const second = JSON.parse((await call(h.route, 'POST', '/dsh-exit-proof/run')).body)
  assert.equal(second.accepted, false)
  assert.equal(h.runCalls.length, 1)
  release()
  await waitFor(async function () {
    const res = await call(h.route, 'GET', '/dsh-exit-proof/state')
    const body = JSON.parse(res.body)
    return body.snapshot ? body : undefined
  })
})

test('the card is masked by default and reveals full values only with ?full=1', async () => {
  const h = setup()
  const before = await call(h.route, 'GET', '/dsh-exit-proof/card')
  assert.equal(before.status, 200)
  assert.equal(before.headers['content-type'], 'text/html; charset=utf-8')
  assert.match(before.body, /还没有运行过探测/)
  assert.match(before.body, /仅代表本机，不代表手机侧分流已生效。/)
  assert.match(before.headers['content-security-policy'], /default-src 'none'/)

  await call(h.route, 'POST', '/dsh-exit-proof/run')
  await waitFor(async function () {
    const res = await call(h.route, 'GET', '/dsh-exit-proof/state')
    return JSON.parse(res.body).snapshot
  })

  const masked = await call(h.route, 'GET', '/dsh-exit-proof/card')
  assert.equal(masked.body.includes('203.0.113.42'), false)
  assert.match(masked.body, /203\.\*\*\*\.\*\*\*\.\*\*\*/)
  assert.match(masked.body, /仅代表本机，不代表手机侧分流已生效。/)

  const full = await call(h.route, 'GET', '/dsh-exit-proof/card?full=1')
  assert.equal(full.body.includes('203.0.113.42'), true)
})

test('report.json is 404 before a run and keeps full addresses after one', async () => {
  const h = setup()
  const before = await call(h.route, 'GET', '/dsh-exit-proof/report.json')
  assert.equal(before.status, 404)
  assert.equal(JSON.parse(before.body).error, 'no run yet')

  await call(h.route, 'POST', '/dsh-exit-proof/run')
  await waitFor(async function () {
    const res = await call(h.route, 'GET', '/dsh-exit-proof/state')
    return JSON.parse(res.body).snapshot
  })
  const after = await call(h.route, 'GET', '/dsh-exit-proof/report.json')
  assert.equal(after.status, 200)
  const report = JSON.parse(after.body)
  assert.equal(report.generator, 'dsh-exit-proof')
  assert.equal(report.disclaimer, DISCLAIMER)
  assert.equal(report.snapshot.probes[1].evidence.ip, '203.0.113.42')
})

test('a runner failure is reported in state and does not replace the last snapshot', async () => {
  const h = setup({
    runProbes: async function () {
      h.runCalls.push(true)
      throw new Error('probe runner exploded')
    },
  })
  await call(h.route, 'POST', '/dsh-exit-proof/run')
  const state = await waitFor(async function () {
    const res = await call(h.route, 'GET', '/dsh-exit-proof/state')
    const body = JSON.parse(res.body)
    return body.error ? body : undefined
  })
  assert.match(state.error, /probe runner exploded/)
  assert.equal(state.snapshot, null)
  const card = await call(h.route, 'GET', '/dsh-exit-proof/card')
  assert.equal(card.status, 200)
  assert.match(card.body, /还没有运行过探测/)
})

test('unknown methods return 404 and unsupported verbs return 405', async () => {
  const h = setup()
  const unknownGet = await call(h.route, 'GET', '/dsh-exit-proof/nope')
  assert.equal(unknownGet.status, 404)
  const unknownPost = await call(h.route, 'POST', '/dsh-exit-proof/nope')
  assert.equal(unknownPost.status, 404)
  const put = await call(h.route, 'PUT', '/dsh-exit-proof/state')
  assert.equal(put.status, 405)
})

test('unloading removes the route', () => {
  const h = setup()
  assert.equal(h.made.routes.length, 1)
  h.made.dispose()
  assert.equal(h.made.routes.length, 0)
})

test('a refusing webServer leaves the plugin inert but does not throw', () => {
  const made = makeCtx({ registerThrows: true })
  const originalWarn = console.warn
  console.warn = function () {}
  try {
    assert.doesNotThrow(function () {
      apply(made.ctx, {}, { runProbes: async function () { return makeSnapshot() } })
    })
  } finally {
    console.warn = originalWarn
  }
  assert.equal(made.routes.length, 0)
  made.dispose()
})

test('a register() with no disposer is tolerated on unload', () => {
  const made = makeCtx({ registerReturnsUndefined: true })
  apply(made.ctx, {}, { runProbes: async function () { return makeSnapshot() } })
  assert.equal(made.routes.length, 1)
  made.dispose()
})
