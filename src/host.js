// Host half of dsh-exit-proof.
//
// Owns one prefix route under /dsh-exit-proof:
//
//   GET  /state        latest snapshot, running flag, effective config
//   POST /run          start one probe run (one at a time)
//   GET  /card         self-contained HTML result card
//   GET  /report.json  the raw snapshot, including unmasked values
//
// Nothing persists. A restart of the plugin or the harness drops the snapshot,
// which is deliberate: this artifact is about one run, not a historical score.

import { DISCLAIMER, buildReport, publicConfig, resolveConfig, runProbes } from './probes.js'
import { renderCard } from './card.js'

export const name = 'dsh-exit-proof'
export const inject = ['webServer']

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  res.end(JSON.stringify(body))
}

function sendHtml(res, status, html) {
  res.statusCode = status
  res.setHeader('content-type', 'text/html; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  res.setHeader('referrer-policy', 'no-referrer')
  res.setHeader('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'")
  res.end(html)
}

function pathFromUrl(url) {
  const path = String(url || '').split('?')[0]
  return path.replace(/^\/dsh-exit-proof\/?/, '').replace(/^\/+/, '')
}

function queryFromUrl(url) {
  const raw = String(url || '')
  const index = raw.indexOf('?')
  return new URLSearchParams(index >= 0 ? raw.slice(index + 1) : '')
}

function shortError(error) {
  if (error === null || error === undefined) return 'unknown error'
  if (typeof error === 'string') return error.slice(0, 200)
  return String(error.message || error).slice(0, 200)
}

/**
 * @param ctx Cordis context
 * @param config plugin row config
 * @param deps optional test seam: { runProbes }
 */
export function apply(ctx, config, deps) {
  const settings = deps !== null && typeof deps === 'object' ? deps : {}
  const runProbesFn = typeof settings.runProbes === 'function' ? settings.runProbes : runProbes
  const cfg = resolveConfig(config)

  let snapshot = null
  let runningPromise = null
  let lastStartedAt = 0
  let lastError = ''

  function startRun() {
    if (runningPromise !== null) return false
    lastStartedAt = Date.now()
    lastError = ''
    const task = (async function () {
      try {
        snapshot = await runProbesFn(config)
      } catch (error) {
        lastError = shortError(error)
      } finally {
        runningPromise = null
      }
    })()
    runningPromise = task
    return true
  }

  ctx.effect(function () {
    let disposeRoute
    try {
      if (ctx.webServer === undefined || typeof ctx.webServer.register !== 'function') {
        throw new Error('webServer is unavailable')
      }
      disposeRoute = ctx.webServer.register({
        kind: 'prefix',
        path: '/dsh-exit-proof',
        handler: async function (req, res) {
          try {
            const method = pathFromUrl(req.url)
            if (req.method === 'GET' || req.method === 'HEAD') {
              if (method === '' || method === 'state') {
                sendJson(res, 200, {
                  running: runningPromise !== null,
                  startedAt: lastStartedAt > 0 ? lastStartedAt : null,
                  snapshot: snapshot,
                  error: lastError,
                  disclaimer: DISCLAIMER,
                  config: publicConfig(cfg),
                })
                return
              }
              if (method === 'card') {
                const query = queryFromUrl(req.url)
                const full = query.get('full') === '1' || query.get('full') === 'true'
                sendHtml(res, 200, renderCard(snapshot, { full: full }))
                return
              }
              if (method === 'report.json' || method === 'report') {
                if (snapshot === null) {
                  sendJson(res, 404, { error: 'no run yet', disclaimer: DISCLAIMER })
                  return
                }
                sendJson(res, 200, buildReport(snapshot))
                return
              }
              sendJson(res, 404, { error: 'unknown method' })
              return
            }

            if (req.method !== 'POST') {
              sendJson(res, 405, { error: 'method not allowed' })
              return
            }

            if (typeof req.resume === 'function') req.resume()
            if (method === 'run' || method === '') {
              const started = startRun()
              sendJson(res, 202, {
                running: true,
                startedAt: lastStartedAt,
                accepted: started,
                disclaimer: DISCLAIMER,
              })
              return
            }
            sendJson(res, 404, { error: 'unknown method' })
          } catch (error) {
            sendJson(res, 500, { error: shortError(error) })
          }
        },
      })
    } catch (error) {
      disposeRoute = undefined
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[dsh-exit-proof] route registration failed; probes remain unavailable', error)
      }
    }
    return function () {
      if (typeof disposeRoute === 'function') disposeRoute()
    }
  })
}
