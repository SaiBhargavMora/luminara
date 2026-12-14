// Selective post-processing: gentle bloom for magical lights, ACES tone mapping,
// a soft vignette. Disabled entirely on the Low preset.
import { EffectComposer, Bloom, ToneMapping, Vignette, SMAA } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useWorldStore } from '../store/worldStore.js'

export default function PostFX() {
  const q = useWorldStore((s) => s.qualitySettings())
  if (!q.bloom) return null
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <Bloom intensity={0.75} luminanceThreshold={0.82} luminanceSmoothing={0.25} mipmapBlur radius={0.7} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.32} darkness={0.42} />
      {q.antialias ? <SMAA /> : <></>}
    </EffectComposer>
  )
}
