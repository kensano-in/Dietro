/** `npm run doctor` — checks each configured key from THIS device. Keys are never printed. */
import { lookup } from 'node:dns/promises'
import { existsSync } from 'node:fs'
import { PROVIDERS, PROVIDER_IDS } from '../shared/providers.ts'
import { tuneNetwork } from '../shared/nodeNet.ts'

tuneNetwork()
if (existsSync('.env')) process.loadEnvFile('.env')
console.log(`Node ${process.version} · ${process.platform}\n`)

let found = 0
for (const id of PROVIDER_IDS) {
  const spec = PROVIDERS[id]
  const key = process.env[spec.envKey]?.trim()
  if (!key) { console.log(`- ${spec.label}: no ${spec.envKey} in .env`); continue }
  found++
  console.log(`\n${spec.label}`)
  const host = new URL(spec.url).hostname
  try {
    const all = await lookup(host, { all: true })
    console.log(`  DNS ok (${all.map((a) => 'IPv' + a.family).join(', ')})`)
  } catch {
    console.log(`  DNS FAILED for ${host}: check internet, VPN or Private DNS`)
    continue
  }
  for (const model of spec.textModels) {
    const started = Date.now()
    const secs = () => `${((Date.now() - started) / 1000).toFixed(1)}s`
    try {
      const res = await fetch(spec.url, {
        method: 'POST',
        redirect: 'manual',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: 200, messages: [{ role: 'user', content: 'Reply with OK' }] }),
        signal: AbortSignal.timeout(30_000),
      })
      const text = (await res.text()).split(key).join('[key]')
      console.log(res.ok ? `  OK    ${model} (${secs()})` : `  FAIL  ${model}: HTTP ${res.status} (${secs()})\n        ${text.replace(/\s+/g, ' ').slice(0, 220)}`)
    } catch (err) {
      const e = err as Error & { cause?: { code?: string } }
      console.log(`  FAIL  ${model}: ${e.name === 'TimeoutError' ? 'no reply' : e.cause?.code ?? e.message} (${secs()})`)
    }
  }
}
if (!found) console.log('\nAdd at least one key to .env, then run this again.')
