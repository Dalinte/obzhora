// Пластилин: один материал на всю игру. Цвет берёт из вершин, рельеф из маленькой плитки, которую сам лепит при запуске.
import * as THREE from 'three'

/** Сколько клеток сцены занимает плитка рельефа и сколько в ней точек. */
const SPAN = 2.1, SIZE = 256
/** Общие ручки: меняются сразу у всего пластилина. */
export const clayLook = {
  /** Глубина отпечатков и следов стеки. */
  relief: { value: 0.8 },
  /** Свет от тёплой земли снизу и от неба сверху. */
  bounce: { value: new THREE.Color(1.12, 0.86, 0.6) },
  sky: { value: new THREE.Color(0.98, 1.0, 1.02) },
  /** Тонкие края чуть просвечивают на солнце. */
  rim: { value: new THREE.Color(0.8, 0.64, 0.4) },
  /** Сила последнего мазка: 1 днём, вечером почти ноль, иначе у костра всё станет кислотным. */
  grade: { value: 1 },
}

/** Последний мазок: контраст на 8% и насыщенность на 12% поверх готового цвета. То же, что фильтр на холсте, только без лишнего прохода: он стоит в конце шейдера у всех материалов, у огня и окон тоже. Дымка к этому месту уже наложена. */
THREE.ShaderChunk.dithering_fragment += /* glsl */`
// Только для экрана: комната, чьи отражения освещают сцену, рисуется в память без тональной кривой, её красить нельзя.
#if defined( TONE_MAPPING ) || defined( GRADE )
#ifndef GRADE
#define GRADE 1.0
#endif
{
	vec3 graded = ( gl_FragColor.rgb - 0.5 ) * ( 1.0 + 0.08 * GRADE ) + 0.5;
	gl_FragColor.rgb = clamp( mix( vec3( dot( graded, vec3( 0.213, 0.715, 0.072 ) ) ), graded, 1.0 + 0.12 * GRADE ), 0.0, 1.0 );
}
#endif
`

/** Плитка без швов: в красном и зелёном наклон поверхности, в синем высота. */
let tile: THREE.DataTexture | null = null
function relief(): THREE.DataTexture {
  if (tile) return tile
  const h = new Float32Array(SIZE * SIZE), px = SIZE / SPAN
  let seed = 20261227
  const rnd = (a = 0, b = 1) => { seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0; let t = seed ^ (seed >>> 12); t = Math.imul(t, 0x297a2d39); return a + (b - a) * (((t ^ (t >>> 15)) >>> 0) / 4294967296) }
  /** Кладёт след: полуоси в клетках, высота в точке (−1…1 по обеим осям), место и поворот можно задать. */
  const stamp = (rx: number, ry: number, height: (x: number, y: number, d: number) => number, cx = rnd(0, SIZE), cy = rnd(0, SIZE), a = rnd(0, Math.PI * 2)) => {
    const c = Math.cos(a), s = Math.sin(a), r = Math.ceil(Math.max(rx, ry) * px)
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const x = (i * c + j * s) / (rx * px), y = (j * c - i * s) / (ry * px), d = x * x + y * y
      if (d < 1) h[((Math.round(cy + j) + SIZE * 9) % SIZE) * SIZE + ((Math.round(cx + i) + SIZE * 9) % SIZE)]! += height(x, y, d)
    }
  }
  /** Куда ведёт рука: соседние мазки идут почти в одну сторону. */
  const flow = (x: number, y: number) => { const u = (x / SIZE) * Math.PI * 2, v = (y / SIZE) * Math.PI * 2; return 1.5 * Math.sin(u + 1.3 * Math.sin(v)) + 1.2 * Math.cos(v - 0.9 * Math.sin(u + 2)) }
  // Вмятины от ладони, короткие мазки пальцем, редкие следы стеки и отпечатки.
  for (let i = 0; i < 26; i++) { const k = rnd(-0.026, 0.018); stamp(rnd(0.14, 0.3), rnd(0.14, 0.3), (_x, _y, d) => k * (1 - d) ** 2) }
  for (let i = 0; i < 520; i++) { const x = rnd(0, SIZE), y = rnd(0, SIZE), k = rnd(0.0012, 0.0036) * (rnd() < 0.3 ? -1 : 1), bow = rnd(-0.5, 0.5); stamp(rnd(0.05, 0.13), rnd(0.014, 0.03), (u, v, d) => k * (1 - d) * (1 - (v + bow * u * u) ** 2), x, y, flow(x, y) + rnd(-0.4, 0.4)) }
  for (let i = 0; i < 9; i++) { const k = rnd(0.003, 0.006); stamp(rnd(0.12, 0.26), rnd(0.024, 0.04), (x, _y, d) => -k * (1 - d) * (1 - x * 0.5)) }
  for (let i = 0; i < 11; i++) {
    // Видны только дуги: середина завитка почти всегда за краем пальца.
    const rx = rnd(0.11, 0.15), ry = rnd(0.15, 0.21), bend = rnd(0.2, 0.5), lines = rnd(4.4, 5.4), k = rnd(0.0016, 0.0028), far = rnd(0.5, 1.6), broken = rnd(2, 5)
    stamp(rx, ry, (x, y, d) => { const e = Math.min(1, (1 - d) * 1.6); return e * (k * Math.sin(Math.PI * 2 * lines * Math.hypot(x, y * 0.62 + bend * x * x + far)) * (0.65 + 0.35 * Math.sin(x * broken + y * 3)) - 0.005) })
  }
  const data = new Uint8Array(SIZE * SIZE * 4), at = (x: number, y: number) => h[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]!
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4, dx = (at(x + 1, y) - at(x - 1, y)) * px * 0.5, dy = (at(x, y + 1) - at(x, y - 1)) * px * 0.5
    data[i] = 128 + Math.max(-127, Math.min(127, dx * 110)); data[i + 1] = 128 + Math.max(-127, Math.min(127, dy * 110)); data[i + 2] = 128 + Math.max(-127, Math.min(127, at(x, y) * 3200)); data[i + 3] = 255
  }
  tile = new THREE.DataTexture(data, SIZE, SIZE)
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping
  tile.magFilter = THREE.LinearFilter
  tile.minFilter = THREE.LinearMipmapLinearFilter
  tile.generateMipmaps = true
  tile.anisotropy = 4
  tile.needsUpdate = true
  return tile
}

const VERTEX_HEAD = /* glsl */`
varying vec3 vClay;
varying vec3 vClayNormal;
void main() {`
const VERTEX = /* glsl */`
#include <begin_vertex>
// Рельеф лежит на заготовке, а не в пространстве: форма гнётся, отпечатки едут вместе с ней.
vClay = position;
vClayNormal = normal;
#ifdef USE_INSTANCING
vClay += instanceMatrix[ 3 ].xyz * 0.77;
#endif`
/** Начало шейдера для двух моделей света. lambert без бликов и отражений: ей хватает для пейзажа, а считается она заметно быстрее. */
const fragmentHead = (model: 'physical' | 'lambert') => /* glsl */`
#include <lights_${model}_pars_fragment>
uniform sampler2D clayMap;
uniform float clayRelief;
uniform vec3 clayBounce, claySky, clayRim;
uniform float clayGrade;
#define GRADE clayGrade
uniform mat3 normalMatrix;
varying vec3 vClay;
varying vec3 vClayNormal;
// Свет чуть заходит за край тени: пластилин рассеивает его внутри.
void RE_Direct_Clay( const in IncidentLight light, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in ${model === 'physical' ? 'PhysicalMaterial' : 'LambertMaterial'} m, inout ReflectedLight r ) {
	RE_Direct_${model === 'physical' ? 'Physical' : 'Lambert'}( light, p, n, v, cn, m, r );
	float k = dot( n, light.direction ), soft = saturate( ( k + 0.5 ) / 1.5 );
	vec3 own = m.${model === 'physical' ? 'diffuseContribution' : 'diffuseColor'}, deep = own * own / max( max( own.r, max( own.g, own.b ) ), 1e-3 );
	r.directDiffuse += max( 0.0, soft * soft - saturate( k ) ) * light.color * deep * RECIPROCAL_PI;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Clay`
const FRAGMENT_RELIEF = /* glsl */`
#include <normal_fragment_maps>
{
	vec3 w = pow( abs( normalize( vClayNormal ) ), vec3( 5.0 ) );
	w /= w.x + w.y + w.z;
	vec3 at = vClay * ${(1 / SPAN).toFixed(4)};
	vec3 a = texture2D( clayMap, at.zy ).xyz * 2.0 - 1.0, b = texture2D( clayMap, at.xz + 0.37 ).xyz * 2.0 - 1.0, c = texture2D( clayMap, at.xy + 0.71 ).xyz * 2.0 - 1.0;
	vec3 slope = normalMatrix * ( vec3( 0.0, a.y, a.x ) * w.x + vec3( b.x, 0.0, b.y ) * w.y + vec3( c.xy, 0.0 ) * w.z );
	normal = normalize( normal - clayRelief * faceDirection * ( slope - normal * dot( normal, slope ) ) );
	// На плоскости, повёрнутой к солнцу, наклон почти не виден: бороздки там читаются тоном.
	float groove = length( a.xy ) * w.x + length( b.xy ) * w.y + length( c.xy ) * w.z;
	diffuseColor.rgb *= 1.0 + clayRelief * ( 0.16 * dot( vec3( a.z, b.z, c.z ), w ) - 0.34 * max( 0.0, groove - 0.08 ) );
	#if defined( STANDARD ) && ( defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) )
	roughnessFactor = mix( 0.28, roughnessFactor, vColor.a );
	#endif
}`
const FRAGMENT_LIGHT = /* glsl */`
#include <lights_fragment_end>
{
	float up = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ).y * 0.5 + 0.5, edge = pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 2.4 );
	vec3 rich = diffuseColor.rgb / max( max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ), 1e-3 );
	// В тени цвет густеет, а не сереет.
	reflectedLight.indirectDiffuse *= mix( clayBounce, claySky, up ) * mix( vec3( 1.0 ), rich, 0.3 );
	reflectedLight.indirectDiffuse += diffuseColor.rgb * clayRim * edge * ( 0.25 + 0.75 * up );
}`

const done = new WeakSet<THREE.Material>()
/** Превращает материал модели (matte из любого .glb) в пластилин. Второй вызов ничего не меняет. */
export function clay<M extends THREE.Material>(material: M): M {
  const plain = material instanceof THREE.MeshLambertMaterial
  if (done.has(material) || !(plain || material instanceof THREE.MeshStandardMaterial)) return material
  done.add(material)
  material.onBeforeCompile = (s) => {
    s.uniforms.clayMap = { value: relief() }
    s.uniforms.clayRelief = clayLook.relief
    s.uniforms.clayBounce = clayLook.bounce
    s.uniforms.claySky = clayLook.sky
    s.uniforms.clayRim = clayLook.rim
    s.uniforms.clayGrade = clayLook.grade
    s.vertexShader = s.vertexShader.replace('void main() {', VERTEX_HEAD).replace('#include <begin_vertex>', VERTEX)
    s.fragmentShader = s.fragmentShader
      .replace(plain ? '#include <lights_lambert_pars_fragment>' : '#include <lights_physical_pars_fragment>', fragmentHead(plain ? 'lambert' : 'physical'))
      .replace('#include <normal_fragment_maps>', FRAGMENT_RELIEF)
      .replace('#include <lights_fragment_end>', FRAGMENT_LIGHT)
  }
  material.customProgramCacheKey = () => (plain ? 'clay-plain' : 'clay')
  // Тень бросает лицевая сторона: у моделей нет граней, которые отвёрнуты от камеры.
  material.shadowSide = THREE.FrontSide
  material.needsUpdate = true
  return material
}

const WATER = /* glsl */`
#include <color_fragment>
{
	// Струи бегут вниз, у каждой свой шаг. От пены расходятся круги.
	float strand = vClay.x * 6.4 + 0.18 * sin( vClay.y * 5.0 ), one = floor( strand ), lane = fract( sin( one * 12.9898 ) * 43758.5453 );
	float drop = smoothstep( 0.45, 1.0, sin( vClay.y * ( 4.2 + 2.4 * lane ) + flow * ( 4.0 + 1.6 * lane ) + lane * 40.0 ) ) * sin( 3.14159 * fract( strand ) ) * smoothstep( 0.04, 0.2, vClay.y );
	vec2 from = ( vClay.xz - vec2( 0.0, 0.42 ) ) * vec2( 0.74, 1.0 );
	float far = length( from ), ring = smoothstep( 0.45, 1.0, sin( far * 8.5 - flow * 2.6 + sin( from.x * 5.0 + from.y * 3.0 ) * 0.7 ) ) * exp( - 1.1 * far ) * step( vClay.y, 0.06 );
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.98, 1.0 ), 0.75 * drop + 0.5 * ring );
}`
/** Вода водопада: тот же пластилин, по которому бегут светлые полосы. Вечером она синеет сама: рыжий огонь на голубом иначе даёт серое. */
export function water() {
  const material = clay(new THREE.MeshStandardMaterial({ name: 'matte', vertexColors: true, roughness: 0.82 })), flow = { value: 0 }, patch = material.onBeforeCompile
  material.onBeforeCompile = (s, renderer) => { patch.call(material, s, renderer); s.uniforms.flow = flow; s.fragmentShader = s.fragmentShader.replace('uniform sampler2D clayMap;', 'uniform sampler2D clayMap;\nuniform float flow;').replace('#include <color_fragment>', WATER) }
  material.customProgramCacheKey = () => 'clay-water'
  return { material, at(t: number) { flow.value = t % 62.8 }, dusk(k: number) { material.color.setRGB(1 - 0.72 * k, 1 - 0.42 * k, 1 - 0.1 * k); material.emissive.setRGB(0.004 * k, 0.05 * k, 0.11 * k) } }
}

/** Покрывает пластилином всё матовое в предмете. Металл, стекло и огни остаются собой. */
export function clayAll(object: THREE.Object3D) {
  object.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat() as THREE.Material[]) if (m.name === 'matte') clay(m) })
  return object
}
