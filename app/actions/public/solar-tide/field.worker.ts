import { createSolarTideField, type HeroVariant } from './field.ts'

interface FieldRequest {
  aspect: number
  variant: HeroVariant
}

self.onmessage = (event: MessageEvent<FieldRequest>) => {
  let { aspect, variant } = event.data
  let field = createSolarTideField(aspect, variant)
  self.postMessage({ aspect, variant, field }, { transfer: [field.buffer] })
}
