// Adapted from juliobsz/skills tests/serve/check.mjs (MIT, see NOTICE).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../serve.mjs'

test('byte ranges, so video can seek', async () => {
  const site = join(mkdtempSync(join(tmpdir(), 'jury-serve-')), 'site')
  mkdirSync(site)
  const body = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 256))
  writeFileSync(join(site, 'clip.mp4'), body)
  writeFileSync(join(site, 'index.html'), '<!doctype html><title>t</title>')
  const server = await serve(site, 0)
  const base = `http://127.0.0.1:${server.address().port}`
  const get = async (range, method = 'GET') => {
    const r = await fetch(`${base}/clip.mp4`, { method, headers: range ? { range } : {} })
    return { status: r.status, h: r.headers, buf: Buffer.from(await r.arrayBuffer()) }
  }
  try {
    for (const [range, status, start, end] of [[undefined, 200, 0, 999], ['bytes=0-99', 206, 0, 99], ['bytes=500-', 206, 500, 999], ['bytes=-100', 206, 900, 999], ['bytes=990-5000', 206, 990, 999], ['bytes=0-1,5-9', 200, 0, 999]]) {
      const r = await get(range)
      assert.equal(r.status, status, range)
      assert.equal(r.h.get('accept-ranges'), 'bytes')
      assert.ok(r.buf.equals(body.subarray(start, end + 1)), range)
      if (status === 206) assert.equal(r.h.get('content-range'), `bytes ${start}-${end}/1000`)
    }
    for (const range of ['bytes=1000-', 'bytes=-0']) assert.equal((await get(range)).status, 416, range)
    assert.equal((await fetch(`${base}/%E0%A4%A`)).status, 404)
    assert.equal((await fetch(`${base}/../../etc/passwd`)).status, 404)
  } finally {
    server.close()
  }
})
