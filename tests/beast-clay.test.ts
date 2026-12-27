import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { clay, clayAll } from '../src/scene/clay.ts'

test('пластилин находит в шейдере Three.js все свои места', () => {
  const m = clay(new THREE.MeshStandardMaterial({ name: 'matte', vertexColors: true })), { vertexShader, fragmentShader } = THREE.ShaderLib.standard, s = { uniforms: {} as Record<string, unknown>, vertexShader, fragmentShader }
  m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer)
  // Каждая вставка узнаётся по своему слову: новая версия библиотеки не потеряет рельеф молча.
  for (const word of ['varying vec3 vClay;', 'vClay = position;']) assert.ok(s.vertexShader.includes(word), word)
  for (const word of ['RE_Direct_Clay', 'texture2D( clayMap', 'clayRim * edge']) assert.ok(s.fragmentShader.includes(word), word)
  assert.deepEqual(Object.keys(s.uniforms).sort(), ['clayBounce', 'clayMap', 'clayRelief', 'clayRim', 'claySky'])
})

test('пластилином становится только матовое, второй раз ничего не меняется', () => {
  const matte = new THREE.MeshStandardMaterial({ name: 'matte' }), metal = new THREE.MeshStandardMaterial({ name: 'metal' }), house = new THREE.Group()
  house.add(new THREE.Mesh(new THREE.BoxGeometry(), matte), new THREE.Mesh(new THREE.BoxGeometry(), metal))
  const plain = metal.onBeforeCompile
  clayAll(house)
  const first = matte.onBeforeCompile
  clayAll(house)
  assert.equal(matte.onBeforeCompile, first)
  assert.equal(metal.onBeforeCompile, plain)
  assert.equal(matte.customProgramCacheKey(), 'clay')
})
