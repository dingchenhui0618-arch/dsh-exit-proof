#!/usr/bin/env node
// Development preview: boot the real host route on a plain http server so the
// card can be screenshotted without a full harness. This is not a product
// server; the plugin's normal home is a DSH profile.

import { createServer } from 'node:http'
import { apply } from '../src/host.js'

function arg(name, fallback) {
  const index = process.argv.indexOf(name)
  if (index < 0 || index + 1 >= process.argv.length) return fallback
  return process.argv[index + 1]
}

const port = Number.parseInt(arg('--port', '3096'), 10)
const proxyPort = Number.parseInt(arg('--proxy-port', '7890'), 10)
const autoRun = process.argv.includes('--no-run') === false

const routes = []
const ctx = {
  webServer: {
    register(route) {
      routes.push(route)
      return function () {
        const index = routes.indexOf(route)
        if (index >= 0) routes.splice(index, 1)
      }
    },
  },
  effect(fn) {
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : function () {}
  },
}

apply(ctx, { proxyPort: proxyPort })

const server = createServer(function (req, res) {
  const route = routes[0]
  if (route === undefined) {
    res.statusCode = 503
    res.end('dsh-exit-proof route is not registered')
    return
  }
  route.handler(req, res).catch(function (error) {
    if (res.headersSent === false) {
      res.statusCode = 500
      res.setHeader('content-type', 'text/plain; charset=utf-8')
    }
    res.end('preview error: ' + String(error && error.message || error))
  })
})

server.listen(port, '127.0.0.1', async function () {
  const base = 'http://127.0.0.1:' + String(port)
  console.log('preview: ' + base + '/dsh-exit-proof/card')
  if (autoRun === false) return
  console.log('running probes once...')
  try {
    await fetch(base + '/dsh-exit-proof/run', { method: 'POST' })
    const deadline = Date.now() + 30000
    while (Date.now() < deadline) {
      const state = await (await fetch(base + '/dsh-exit-proof/state')).json()
      if (state.snapshot !== null) {
        const counts = state.snapshot.counts
        console.log('snapshot: ' + state.snapshot.runId + ' · ok ' + String(counts.ok) + ' / ' + String(counts.total))
        return
      }
      await new Promise(function (resolve) { setTimeout(resolve, 250) })
    }
    console.error('probe run did not finish in 30s')
  } catch (error) {
    console.error('probe run failed: ' + String(error && error.message || error))
  }
})
