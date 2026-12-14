// Asset viewer + validation harness. Loads assets through the game's real loader hook
// (src/assets/factoryAssets.jsx), so what renders here is what the game will render.
//   /tools/asset-factory/viewer/                       published library (public/assets/factory)
//   /tools/asset-factory/viewer/?list=<json url>&materials=<dir>&ext=png   validation mode
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { configureFactoryAssets, loadFactoryAsset, loadFactoryManifest } from '../../../src/assets/factoryAssets.jsx'

const qs = new URLSearchParams(location.search)
const validate = qs.has('list')
if (qs.get('materials')) configureFactoryAssets({ materialsBase: qs.get('materials'), textureExt: qs.get('ext') || 'png' })
if (qs.get('base')) configureFactoryAssets({ base: qs.get('base') })

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(validate ? 1 : Math.min(devicePixelRatio, 2))
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.toneMapping = THREE.ACESFilmicToneMapping
document.body.appendChild(renderer.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color('#5d6e78')
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.5
const sun = new THREE.DirectionalLight('#fff1dc', 2.6)
sun.position.set(-6, 10, 8)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
scene.add(sun, new THREE.HemisphereLight('#c9d8ff', '#4a4636', 0.8))
const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#56604a', roughness: 1 }))
ground.receiveShadow = true
scene.add(ground)
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 2000)
const controls = new OrbitControls(camera, renderer.domElement)
const clock = new THREE.Clock()
let current = null

// bind-pose bounds: Box3.setFromObject on a SkinnedMesh before its first skeleton update gives NaN
function boundsOf(obj) {
  obj.updateMatrixWorld(true)
  const box = new THREE.Box3()
  obj.traverse((o) => {
    if (!o.isMesh || !o.visible) return
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))
  })
  return box
}

function frame(obj) {
  const box = boundsOf(obj)
  const size = box.getSize(new THREE.Vector3())
  const c = box.getCenter(new THREE.Vector3())
  const r = Math.max(size.length() / 2, 0.2)
  ground.scale.setScalar(r * 3)
  const d = r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.05
  camera.position.copy(c).add(new THREE.Vector3(Math.sin(-0.6) * d * 0.9, d * 0.35, Math.cos(-0.6) * d * 0.9))
  camera.near = d / 100; camera.far = d * 10; camera.updateProjectionMatrix()
  controls.target.copy(c); controls.update()
  sun.shadow.camera.left = sun.shadow.camera.bottom = -r * 1.5
  sun.shadow.camera.right = sun.shadow.camera.top = r * 1.5
  sun.position.copy(c).add(new THREE.Vector3(-0.6, 1, 0.8).multiplyScalar(r * 2))
  sun.target.position.copy(c); sun.target.updateMatrixWorld()
  sun.shadow.camera.updateProjectionMatrix()
  return { box, size }
}

function countTris(obj, lodLevel = 0) {
  let tris = 0
  const root = obj.isLOD ? obj.levels[lodLevel].object : obj
  root.traverse((o) => {
    if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3
  })
  return Math.round(tris)
}

function texturesReady(obj) {
  const maps = new Set()
  obj.traverse((o) => {
    if (!o.isMesh) return
    for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) maps.add(m[k])
  })
  return new Promise((res) => {
    const t0 = performance.now()
    const tick = () => {
      const pending = [...maps].filter((t) => !t.image || !(t.image.width > 0))
      if (!pending.length || performance.now() - t0 > 8000) res(pending.length)
      else setTimeout(tick, 50)
    }
    tick()
  })
}

async function show(src, extras = {}) {
  if (current) { scene.remove(current.object); current = null }
  const errors = []
  const onErr = (e) => errors.push(String(e?.message || e))
  window.addEventListener('error', onErr)
  const result = { id: extras.id || src, loaded: false, errors }
  try {
    const a = await loadFactoryAsset(src, { materialInfo: extras.materials })
    current = a
    scene.add(a.object)
    const { size } = frame(a.object)
    const missingTex = await texturesReady(a.object)
    if (missingTex) errors.push(`${missingTex} textures failed to load`)
    if (a.clips.length) { a.mixer.clipAction(a.clips[0]).play(); a.mixer.update(0.3) }
    renderer.render(scene, camera)
    const gl = renderer.getContext()
    const err = gl.getError()
    if (err) errors.push(`WebGL error ${err}`)
    const ex = a.extras
    result.loaded = true
    result.id = ex.id || result.id
    result.tris_lod0 = countTris(a.object, 0)
    result.lod_levels = a.object.isLOD ? a.object.levels.length : 1
    result.draw_calls = renderer.info.render.calls
    result.size = size.toArray().map((v) => +v.toFixed(3))
    result.clips = a.clips.map((c) => c.name)
    result.missing_materials = a.missingMaterials
    result.collision = (ex.collision || []).length
    if (ex.bounds) {
      const want = new THREE.Vector3().fromArray(ex.bounds.max).sub(new THREE.Vector3().fromArray(ex.bounds.min))
      const dev = Math.max(...want.toArray().map((w, i) => Math.abs(w - result.size[i]) / Math.max(w, 0.05)))
      result.bounds_match = +dev.toFixed(3)
      if (dev > 0.15 && !a.clips.length) errors.push(`bounds differ from metadata by ${(dev * 100).toFixed(0)}%`)
    }
  } catch (e) {
    errors.push(String(e?.message || e))
  }
  window.removeEventListener('error', onErr)
  document.getElementById('info').textContent = `${result.id}: ${result.tris_lod0 ?? '?'} tris, ${result.lod_levels ?? '?'} LODs, ${result.draw_calls ?? '?'} draws` + (errors.length ? ` — ${errors.join('; ')}` : '')
  return result
}

function loop() {
  requestAnimationFrame(loop)
  const dt = clock.getDelta()
  if (current?.mixer) current.mixer.update(dt)
  if (current && document.getElementById('spin').checked && !validate) current.object.rotation.y += dt * 0.3
  const lodSel = document.getElementById('lod').value
  if (current?.object.isLOD) {
    current.object.autoUpdate = lodSel === 'auto'
    if (lodSel !== 'auto') current.object.levels.forEach((l, i) => (l.object.visible = i === +lodSel))
  }
  controls.update()
  renderer.render(scene, camera)
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight)
})

if (validate) {
  // validation harness: driven by scripts/validate.mjs
  const list = await (await fetch(qs.get('list'))).json()
  window.__af = { list, show: (i) => show(list[i].url, list[i]), render: () => renderer.render(scene, camera) }
  window.__afReady = true
} else {
  const man = await loadFactoryManifest()
  const pick = document.getElementById('pick')
  for (const id of Object.keys(man.assets)) pick.add(new Option(`${id} (${man.assets[id].category})`, id))
  pick.onchange = () => show(pick.value)
  if (pick.options.length) show(pick.value)
  loop()
}
