import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { pack } from '../tools/pack.ts'

test('упаковка не падает без моделей, сжимает их на месте и не жмёт дважды', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-'))
  try {
    pack(dir)
    mkdirSync(join(dir, 'models'))
    pack(dir)
    const file = join(dir, 'models/city.glb'), model = Buffer.from('glTF' + 'дом '.repeat(500))
    writeFileSync(file, model)
    pack(dir); pack(dir)
    assert.ok(readFileSync(file).length < model.length / 5)
    assert.deepEqual(gunzipSync(readFileSync(file)), model)
  } finally { rmSync(dir, { recursive: true }) }
})
