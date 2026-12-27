import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clay } from './clay.ts'

/** Окна, фонари и огни: горят своим цветом без освещения. Яркость на всю игру меняется через glow.color. */
export const glow = new THREE.MeshBasicMaterial({ name: 'glow', vertexColors: true })

const loader = new GLTFLoader()
/** Материалы с одним именем во всех файлах это один материал: меньше переключений и краска меняется в одном месте. */
const shared = new Map<string, THREE.Material>([['glow', glow]])

/** В выпуске модели сжаты (tools/pack.ts): GitHub Pages сжимает только текст. Сжатый файл узнаём по первым байтам. */
async function fetchModel(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Не загрузились модели: ${url}`)
  const raw = await r.arrayBuffer(), [a, b] = new Uint8Array(raw, 0, 2)
  return a === 0x1f && b === 0x8b ? new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw
}
/** Обрыв сети случается на миг: пробуем ещё раз. Второй сбой уходит наружу, о нём скажет заставка. */
async function twice<T>(get: () => Promise<T>): Promise<T> {
  try { return await get() } catch { await new Promise((ok) => setTimeout(ok, 700)); return get() }
}

/** Наборы моделей: один .glb содержит много именованных узлов, каждый узел это модель. */
export class Models {
  private readonly nodes = new Map<string, THREE.Object3D>()

  async load(urls: string[], onProgress?: (done: number, total: number) => void) {
    let done = 0
    await Promise.all(urls.map(async (url) => {
      const { scene } = await loader.parseAsync(await twice(() => fetchModel(url)), '')
      for (const node of [...scene.children]) {
        node.position.set(0, 0, 0)
        node.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          const m = o.material as THREE.Material
          // В glTF свечение не умеет брать цвет из вершин, поэтому glow подменяется своим.
          if (m.name && !shared.has(m.name)) shared.set(m.name, m)
          o.material = shared.get(m.name) ?? m
          o.receiveShadow = true
          o.castShadow = o.material !== glow
        })
        this.nodes.set(node.name, node)
      }
      onProgress?.(++done, urls.length)
    }))
    return this
  }

  has(name: string) { return this.nodes.has(name) }
  names() { return [...this.nodes.keys()] }

  /** Копия модели. Геометрия и материалы общие, поэтому копии дешёвые. */
  make(name: string): THREE.Object3D {
    const node = this.nodes.get(name)
    if (node) return node.clone()
    console.warn(`Нет модели «${name}»`)
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6).translate(0, 0.3, 0), new THREE.MeshStandardMaterial({ color: '#ff3df2' }))
    box.name = name
    return box
  }

  /** Много одинаковых копий одним вызовом отрисовки: плитки земли, деревья, камни. */
  many(name: string, places: readonly THREE.Matrix4[]): THREE.Group {
    const out = new THREE.Group(), node = this.nodes.get(name), m = new THREE.Matrix4()
    if (!node || !places.length) return out
    node.updateMatrixWorld(true)
    node.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const mesh = new THREE.InstancedMesh(o.geometry, o.material as THREE.Material, places.length)
      places.forEach((p, i) => mesh.setMatrixAt(i, m.multiplyMatrices(p, o.matrixWorld)))
      mesh.castShadow = o.castShadow
      mesh.receiveShadow = true
      out.add(mesh)
    })
    return out
  }
}

/** Краски призрака: новое здание чуть теплее, улучшение чуть зеленее. */
const TONE = { fresh: { color: [1.06, 1.02, 0.94], light: '#ffb84d', power: 0.045 }, better: { color: [0.96, 1.07, 0.86], light: '#7fd42a', power: 0.075 } } as const
const ghosts = new Map<string, THREE.Material>(), veil = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })
/** Призрак постройки: само здание в своих цветах, чуть прозрачное. Сначала пишется его глубина, поэтому задние стенки сквозь передние не просвечивают. */
export function ghost(object: THREE.Object3D, tone: keyof typeof TONE, opacity = 0.9): THREE.Object3D {
  const parts: THREE.Mesh[] = []; object.traverse((o) => { if (o instanceof THREE.Mesh) parts.push(o) })
  for (const m of parts) {
    const from = m.material as THREE.MeshStandardMaterial, key = `${from.name} ${tone}`, { color, light, power } = TONE[tone]
    let paint = ghosts.get(key)
    if (!paint) {
      const own = from.isMeshStandardMaterial ? clay(new THREE.MeshStandardMaterial().copy(from)) : new THREE.MeshBasicMaterial().copy(from); own.color.setRGB(color[0], color[1], color[2])
      if (own instanceof THREE.MeshStandardMaterial) { own.emissive.set(light); own.emissiveIntensity = power }
      own.transparent = true; own.opacity = opacity; ghosts.set(key, paint = own)
    }
    const depth = new THREE.Mesh(m.geometry, veil); depth.renderOrder = 1; m.renderOrder = 2; m.castShadow = false; m.material = paint; m.add(depth)
  }
  return object
}
