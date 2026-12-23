<template>
  <div
    class="pet-stage"
    :style="{ width: `${size}px`, height: `${size}px` }"
    @pointerdown="onPointerDown"
    @pointerup="onPointerUp"
    @contextmenu.prevent
  >
    <template v-if="assetUrl && !assetFailed">
      <video
        v-if="isVideo"
        ref="videoRef"
        :key="assetUrl"
        class="pet-sprite pet-video"
        :style="spriteStyle"
        :src="assetUrl"
        :loop="animation?.loop === true"
        autoplay
        muted
        playsinline
        @error="onAssetError"
        @ended="onVideoEnded"
      ></video>
      <img
        v-else
        class="pet-sprite"
        :style="spriteStyle"
        :src="assetUrl"
        :alt="packName"
        draggable="false"
        @error="onAssetError"
      />
    </template>
    <div
      v-else
      class="pet-placeholder"
      :class="`is-${semanticState}`"
      :style="{ height: `${spriteHeight}px`, top: `${spriteTop}px` }"
      aria-hidden="true"
    ></div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { PET_DRAG_THRESHOLD } from '../../shared/pet'
import type { PetInstanceViewDTO, PetPackAnimation } from '../../shared/types'
import { api } from '../api/desktop'
import { loadPack, type LoadedPetPack } from './petPackLoader'

const props = defineProps<{ view: PetInstanceViewDTO | null; instanceId: string }>()
const emit = defineEmits<{ (event: 'menu', position: { x: number; y: number }): void }>()

const pack = ref<LoadedPetPack | null>(null)
const assetFailed = ref(false)
const alphaMaskData = ref<ImageData | null>(null)
const alphaMaskSize = ref<{ width: number; height: number } | null>(null)
const overrideAnimation = ref<PetPackAnimation | null>(null)
const videoRef = ref<HTMLVideoElement | null>(null)
let lastHit: boolean | null = null
let pressing = false
let moved = false
let pressStart: { screenX: number; screenY: number } | null = null

const size = computed(() => props.view?.size ?? pack.value?.manifest.size ?? 462)
const aspectRatio = computed(() => pack.value?.manifest.aspectRatio ?? 1)
const spriteHeight = computed(() => Math.round(size.value * aspectRatio.value))
const spriteTop = computed(() => Math.round((size.value - spriteHeight.value) / 2))
const spriteStyle = computed(() => ({
  width: `${size.value}px`,
  height: `${spriteHeight.value}px`,
  top: `${spriteTop.value}px`
}))
const semanticState = computed(() => props.view?.semanticState ?? 'idle')
const packName = computed(() => pack.value?.manifest.name ?? '桌面宠物')

const animation = computed<PetPackAnimation | null>(() => {
  if (!pack.value) return null
  if (overrideAnimation.value) return overrideAnimation.value
  const key = props.view?.animationKey ?? semanticState.value
  return pack.value.resolveAnimation(key)
})

const assetUrl = computed(() => {
  if (!pack.value || !animation.value) return ''
  return pack.value.resolveAssetUrl(animation.value)
})

const isVideo = computed(() => /\.(webm|mp4|mov)(\?|$)/i.test(animation.value?.src ?? ''))

function findAnimationById(packValue: LoadedPetPack, id: string): PetPackAnimation | null {
  for (const state of Object.values(packValue.manifest.states)) {
    const found = state.animations.find((item) => item.id === id)
    if (found) return found
  }
  return null
}

async function loadAlphaMask(packValue: LoadedPetPack): Promise<void> {
  const region = packValue.manifest.hitRegion
  if (!('alphaMask' in region) || !region.alphaMask) {
    alphaMaskData.value = null
    alphaMaskSize.value = null
    return
  }
  try {
    const url = packValue.resolveAssetUrl({ id: 'alpha-mask', src: region.alphaMask })
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(image, 0, 0)
    alphaMaskData.value = context.getImageData(0, 0, canvas.width, canvas.height)
    alphaMaskSize.value = { width: canvas.width, height: canvas.height }
  } catch {
    alphaMaskData.value = null
    alphaMaskSize.value = null
  }
}

async function refreshPack(packId: string): Promise<void> {
  const loaded = await loadPack(packId)
  pack.value = loaded
  assetFailed.value = false
  overrideAnimation.value = null
  if (loaded) await loadAlphaMask(loaded)
}

watch(
  () => props.view?.packId,
  (packId) => {
    if (packId) void refreshPack(packId)
  },
  { immediate: true }
)

watch(
  () => props.view?.animationKey,
  () => {
    overrideAnimation.value = null
  }
)

function isPointHit(clientX: number, clientY: number): boolean {
  const current = pack.value
  if (!current) return true
  const region = current.manifest.hitRegion
  if ('alphaMask' in region) {
    const data = alphaMaskData.value
    const maskSize = alphaMaskSize.value
    if (!data || !maskSize) return true
    const scaleX = maskSize.width / size.value
    const scaleY = maskSize.height / size.value
    const px = Math.min(data.width - 1, Math.max(0, Math.round(clientX * scaleX)))
    const py = Math.min(data.height - 1, Math.max(0, Math.round(clientY * scaleY)))
    return data.data[(py * data.width + px) * 4 + 3] > 0
  }
  const scale = size.value / current.manifest.size
  const x0 = region.x * scale
  const y0 = region.y * scale
  const x1 = (region.x + region.width) * scale
  const y1 = (region.y + region.height) * scale
  return clientX >= x0 && clientY >= y0 && clientX <= x1 && clientY <= y1
}

function updateIgnoreMouse(hit: boolean): void {
  if (hit === lastHit) return
  lastHit = hit
  void api.setPetIgnoreMouse(props.instanceId, !hit).catch(() => undefined)
}

function onWindowPointerMove(event: PointerEvent): void {
  if (pressing) {
    if (!pressStart) return
    const distance =
      Math.abs(event.screenX - pressStart.screenX) + Math.abs(event.screenY - pressStart.screenY)
    if (distance > PET_DRAG_THRESHOLD) moved = true
    if (moved) {
      void api
        .petDrag({
          instanceId: props.instanceId,
          phase: 'move',
          screenX: event.screenX,
          screenY: event.screenY
        })
        .catch(() => undefined)
    }
    return
  }
  updateIgnoreMouse(isPointHit(event.clientX, event.clientY))
}

function onWindowPointerLeave(): void {
  if (!pressing) updateIgnoreMouse(false)
}

function onPointerDown(event: PointerEvent): void {
  if (!isPointHit(event.clientX, event.clientY)) return
  if (event.button === 2) {
    emit('menu', { x: event.clientX, y: event.clientY })
    return
  }
  if (event.button !== 0) return
  pressing = true
  moved = false
  pressStart = { screenX: event.screenX, screenY: event.screenY }
  void api
    .petDrag({
      instanceId: props.instanceId,
      phase: 'start',
      screenX: event.screenX,
      screenY: event.screenY
    })
    .catch(() => undefined)
}

function onPointerUp(event: PointerEvent): void {
  if (!pressing) return
  pressing = false
  const wasMoved = moved
  pressStart = null
  moved = false
  void api
    .petDrag({
      instanceId: props.instanceId,
      phase: 'end',
      screenX: event.screenX,
      screenY: event.screenY
    })
    .catch(() => undefined)
  if (!wasMoved) {
    void api.petIntent({ instanceId: props.instanceId, type: 'left-click' }).catch(() => undefined)
  }
}

function onAssetError(): void {
  assetFailed.value = true
}

/** 动画结束：优先按 manifest.next 衔接，否则循环重播当前动画。 */
function onVideoEnded(): void {
  const current = animation.value
  const currentPack = pack.value
  if (!current || !currentPack) return
  if (current.next) {
    const next = findAnimationById(currentPack, current.next)
    if (next) {
      overrideAnimation.value = next
      return
    }
  }
  if (!current.loop) {
    const video = videoRef.value
    if (video) {
      video.currentTime = 0
      void video.play().catch(() => undefined)
    }
  }
}

onMounted(() => {
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerleave', onWindowPointerLeave)
})

onUnmounted(() => {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerleave', onWindowPointerLeave)
})
</script>

<style scoped>
.pet-stage {
  position: relative;
  width: 462px;
  height: 462px;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
}

.pet-sprite {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  -webkit-user-drag: none;
}

.pet-video {
  object-fit: contain;
}

.pet-placeholder {
  position: absolute;
  left: 0;
  width: 100%;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #8fe3ee, #4aa6b8 70%);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}

.pet-placeholder.is-alert {
  background: radial-gradient(circle at 40% 35%, #ffd27a, #e58b2a 70%);
}

.pet-placeholder.is-celebrate {
  background: radial-gradient(circle at 40% 35%, #ffe08a, #e5a72a 70%);
}
</style>
