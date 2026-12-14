// Asset-loading hook for the Luminara Asset Factory (tools/asset-factory).
//
// The factory publishes approved GLBs to public/assets/factory/ with a manifest. GLBs carry no
// embedded images: each material is matched by name to the shared PBR library
// (public/assets/factory/materials/<name>/{albedo,normal,orm}.webp), so a village of fifty
// houses shares one set of textures. Meshes are meshopt-compressed (gltfpack).
//
// Plain JS API:   const a = await loadFactoryAsset('house_01234'); scene.add(a.object)
// React:          <FactoryAsset id="house_01234" position={[x, y, z]} />
//
// a.object is a THREE.LOD built from the asset's LOD nodes and the switch distances in its
// metadata; a.collision lists simple collision shapes (Y-up, metres) for Rapier; a.clips holds
// animation clips (creatures/characters) and a.mixer plays them.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'

const config = {
  base: `${import.meta.env?.BASE_URL ?? './'}assets/factory/`,
  materialsBase: null, // defaults to `${base}materials/`
  textureExt: 'webp',
  anisotropy: 4,
}

export function configureFactoryAssets(opts) {
  Object.assign(config, opts)
  manifestPromise = null
}

let manifestPromise = null
export function loadFactoryManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch(`${config.base}manifest.json`).then((r) => {
      if (!r.ok) throw new Error(`asset factory manifest ${r.status}`)
      return r.json()
    })
  }
  return manifestPromise
}

const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)
const texLoader = new THREE.TextureLoader()
const textureCache = new Map()
const materialCache = new Map()
const gltfCache = new Map()

function texture(url, srgb) {
  if (!textureCache.has(url)) {
    const t = texLoader.load(url)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.anisotropy = config.anisotropy
    textureCache.set(url, t)
  }
  return textureCache.get(url)
}

// '<preset>' or '<preset>__<variant>' (Blender may append '.001')
export function libraryName(name) {
  return (name || '').replace(/\.\d+$/, '').split('__')[0]
}

// Shared library material. info: {alpha} from the manifest (optional).
export function libraryMaterial(name, { vertexColors = true, alpha = false, emissive = null, skinned = false } = {}) {
  const key = `${name}|${vertexColors}|${alpha}|${emissive ? emissive.getHexString() : ''}|${skinned}`
  if (materialCache.has(key)) return materialCache.get(key)
  const dir = config.materialsBase ?? `${config.base}materials/`
  const ext = config.textureExt
  const orm = texture(`${dir}${name}/orm.${ext}`, false)
  const m = new THREE.MeshStandardMaterial({
    name,
    map: texture(`${dir}${name}/albedo.${ext}`, true),
    normalMap: texture(`${dir}${name}/normal.${ext}`, false),
    roughnessMap: orm,
    metalnessMap: orm,
    aoMap: orm,
    aoMapIntensity: 0.9,
    roughness: 1,
    metalness: 1,
    vertexColors,
    alphaTest: alpha ? 0.5 : 0,
    side: alpha ? THREE.DoubleSide : THREE.FrontSide,
  })
  if (emissive) { m.emissive = emissive; m.emissiveIntensity = 1 }
  materialCache.set(key, m)
  return m
}

function parseExtras(root) {
  let x = null
  root.traverse((o) => {
    if (!x && o.userData?.luminara) x = o.userData.luminara
  })
  if (typeof x === 'string') {
    try { x = JSON.parse(x) } catch { x = null }
  }
  return x || {}
}

async function loadGLTF(url) {
  if (!gltfCache.has(url)) gltfCache.set(url, loader.loadAsync(url))
  return gltfCache.get(url)
}

// Load an asset by manifest id, or by a direct URL (validation tools).
export async function loadFactoryAsset(idOrUrl, { manifest = null, materialInfo = null } = {}) {
  let url = idOrUrl
  let entry = null
  let mats = materialInfo
  if (!/\.glb($|\?)/.test(idOrUrl)) {
    const man = manifest || (await loadFactoryManifest())
    entry = man.assets[idOrUrl]
    if (!entry) throw new Error(`asset factory: unknown asset '${idOrUrl}'`)
    url = `${config.base}${entry.url}`
    mats = man.materials
  }
  const gltf = await loadGLTF(url)
  const extras = parseExtras(gltf.scene)
  const animated = gltf.animations.length > 0
  const src = animated ? cloneSkinned(gltf.scene) : gltf.scene.clone(true)
  const missing = new Set()
  src.traverse((o) => {
    if (!o.isMesh) return
    const list = Array.isArray(o.material) ? o.material : [o.material]
    const swapped = list.map((gm) => {
      const name = libraryName(gm.name)
      const info = mats?.[name]
      if (mats && !info) missing.add(name)
      const emissive = gm.emissive && gm.emissive.getHex() !== 0 ? gm.emissive.clone() : null
      return libraryMaterial(name, {
        vertexColors: !!o.geometry.attributes.color,
        alpha: info ? !!info.alpha : gm.alphaTest > 0 || gm.transparent,
        emissive,
        skinned: o.isSkinnedMesh,
      })
    })
    o.material = Array.isArray(o.material) ? swapped : swapped[0]
    // aoMap reads uv1 in three r152+; reuse the base UVs
    if (o.geometry.attributes.uv && !o.geometry.attributes.uv1) o.geometry.setAttribute('uv1', o.geometry.attributes.uv)
    o.castShadow = true
    o.receiveShadow = true
    if (o.isSkinnedMesh) o.frustumCulled = false // bind-pose bounds don't follow the animation
  })
  // LOD nodes are named <id>_lod0, _lod1 ...
  const lodNodes = []
  src.traverse((o) => {
    const m = /_lod(\d+)$/.exec(o.name)
    if (m) lodNodes[+m[1]] = o
  })
  let object = src
  if (!animated && lodNodes.length > 1) {
    const lod = new THREE.LOD()
    lod.name = extras.id || idOrUrl
    const dist = (extras.lods || []).map((l) => l.distance)
    lodNodes.forEach((n, i) => {
      if (!n) return
      n.parent?.remove(n)
      lod.addLevel(n, dist[i] ?? i * 30)
    })
    object = lod
  }
  object.userData.factory = { id: extras.id || idOrUrl, extras, entry }
  return {
    object,
    extras,
    collision: extras.collision || [],
    clips: gltf.animations,
    mixer: animated ? new THREE.AnimationMixer(object) : null,
    missingMaterials: [...missing],
  }
}

// React hook: returns the loaded asset (or null while loading).
export function useFactoryAsset(id) {
  const [asset, setAsset] = useState(null)
  useEffect(() => {
    let live = true
    loadFactoryAsset(id).then((a) => live && setAsset(a)).catch((e) => console.warn(e))
    return () => { live = false }
  }, [id])
  return asset
}

// Drop-in component. clip: name of an animation clip to loop (e.g. 'idle', 'walk').
export function FactoryAsset({ id, clip = 'idle', ...props }) {
  const asset = useFactoryAsset(id)
  const ref = useRef()
  const action = useMemo(() => {
    if (!asset?.mixer || !asset.clips.length) return null
    const c = THREE.AnimationClip.findByName(asset.clips, clip) || asset.clips[0]
    const a = asset.mixer.clipAction(c)
    a.play()
    return a
  }, [asset, clip])
  useFrame((_, dt) => {
    if (asset?.mixer) asset.mixer.update(dt)
  })
  useEffect(() => () => action?.stop(), [action])
  if (!asset) return null
  return <primitive ref={ref} object={asset.object} {...props} />
}
