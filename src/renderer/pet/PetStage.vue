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
        preload="auto"
        @error="onAssetError"
        @loadeddata="onVideoReady"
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
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { PET_DRAG_THRESHOLD } from '../../shared/pet'
import type { PetInstanceViewDTO, PetPackAnimation } from '../../shared/types'
import { api } from '../api/desktop'
import type { LoadedPetPack } from './petPackLoader'

const props = defineProps<{
  view: PetInstanceViewDTO | null
  instanceId: string
  pack: LoadedPetPack | null
  /** 待办气泡/右键菜单等浮层打开时保持窗口可点击，避免 pointermove 重新开启鼠标穿透。 */
  interactive: boolean
  actionRequest: { animationId: string; seq: number } | null
}>()
const emit = defineEmits<{
  (event: 'menu', position: { x: number; y: number }): void
  (event: 'tap'): void
  (event: 'background'): void
  (event: 'action-start'): void
  (event: 'action-end'): void
}>()

const assetFailed = ref(false)
const alphaMaskData = ref<ImageData | null>(null)
const alphaMaskSize = ref<{ width: number; height: number } | null>(null)
const overrideAnimation = ref<PetPackAnimation | null>(null)
/** 当前 override 是否由用户/定时点播的一次性动作触发（true 时互斥新动作、占用期间不响应）。 */
const overrideIsAction = ref(false)
const videoRef = ref<HTMLVideoElement | null>(null)
let lastHit: boolean | null = null
let pressing = false
let moved = false
let pressStart: { screenX: number; screenY: number } | null = null

const size = computed(() => props.view?.size ?? props.pack?.manifest.size ?? 462)
const aspectRatio = computed(() => props.pack?.manifest.aspectRatio ?? 1)
const spriteHeight = computed(() => Math.round(size.value * aspectRatio.value))
const spriteTop = computed(() => Math.round((size.value - spriteHeight.value) / 2))
const spriteStyle = computed(() => ({
  width: `${size.value}px`,
  height: `${spriteHeight.value}px`,
  top: `${spriteTop.value}px`
}))
const semanticState = computed(() => props.view?.semanticState ?? 'idle')
const packName = computed(() => props.pack?.manifest.name ?? '桌面宠物')

const animation = computed<PetPackAnimation | null>(() => {
  if (!props.pack) return null
  if (overrideAnimation.value) return overrideAnimation.value
  const key = props.view?.animationKey ?? semanticState.value
  return props.pack.resolveAnimation(key)
})

const assetUrl = computed(() => {
  if (!props.pack || !animation.value) return ''
  return props.pack.resolveAssetUrl(animation.value)
})

const isVideo = computed(() => /\.(webm|mp4|mov)(\?|$)/i.test(animation.value?.src ?? ''))

function findAnimationById(packValue: LoadedPetPack, id: string): PetPackAnimation | null {
  for (const state of Object.values(packValue.manifest.states)) {
    const found = state.animations.find((item) => item.id === id)
    if (found) return found
  }
  for (const group of packValue.manifest.actionGroups ?? []) {
    const found = group.animations.find((item) => item.id === id)
    if (found) return found
  }
  return null
}

async function loadAlphaMask(packValue: LoadedPetPack | null): Promise<void> {
  const region = packValue?.manifest.hitRegion
  if (!region || !('alphaMask' in region) || !region.alphaMask) {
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

watch(
  () => props.pack?.manifest.id,
  async () => {
    assetFailed.value = false
    if (overrideIsAction.value) {
      overrideIsAction.value = false
      emit('action-end')
    }
    overrideAnimation.value = null
    await loadAlphaMask(props.pack)
  },
  { immediate: true }
)

/** 业务语义态切换时清掉“语义衔接”的临时 override（不影响正在播放的点播动作）。 */
watch(
  () => props.view?.animationKey,
  () => {
    if (!overrideIsAction.value) overrideAnimation.value = null
  }
)

watch(
  () => props.actionRequest,
  async (request) => {
    if (!request || !props.pack) return
    // 动作播放中忽略新动作指令：不覆盖、不排队
    if (overrideIsAction.value) return
    const found = findAnimationById(props.pack, request.animationId)
    if (!found) return
    overrideAnimation.value = { ...found, loop: false, next: undefined }
    overrideIsAction.value = true
    emit('action-start')
    await nextTick()
    const video = videoRef.value
    if (video) {
      video.currentTime = 0
      void video.play().catch(() => undefined)
    } else {
      // 无视频元素（素材异常）时立即结束，避免动作锁死
      overrideAnimation.value = null
      overrideIsAction.value = false
      emit('action-end')
    }
  }
)

watch(
  () => props.interactive,
  (active) => {
    if (active) {
      lastHit = true
      void api.setPetIgnoreMouse(props.instanceId, false).catch(() => undefined)
    } else {
      lastHit = null
    }
  },
  { immediate: true }
)

function isPointHit(clientX: number, clientY: number): boolean {
  const current = props.pack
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
  if (props.interactive) return
  updateIgnoreMouse(isPointHit(event.clientX, event.clientY))
}

function onWindowPointerLeave(): void {
  if (!pressing && !props.interactive) updateIgnoreMouse(false)
}

function onPointerDown(event: PointerEvent): void {
  if (!isPointHit(event.clientX, event.clientY)) {
    emit('background')
    return
  }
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
    emit('tap')
  }
}

function onAssetError(): void {
  assetFailed.value = true
  if (overrideIsAction.value) {
    overrideAnimation.value = null
    overrideIsAction.value = false
    emit('action-end')
  }
}

/** 部分环境下 autoplay 需要显式播放一次。 */
function onVideoReady(): void {
  const video = videoRef.value
  if (video && video.paused) void video.play().catch(() => undefined)
}

/** 动画结束：点播动作结束即回到业务语义动画；语义动画按 manifest.next 衔接或重播。 */
function onVideoEnded(): void {
  const current = animation.value
  const currentPack = props.pack
  if (!current || !currentPack) return
  const wasAction = overrideIsAction.value
  if (current.next) {
    const next = findAnimationById(currentPack, current.next)
    if (next) {
      overrideAnimation.value = next
      if (wasAction) {
        overrideIsAction.value = false
        emit('action-end')
      }
      return
    }
  }
  if (overrideAnimation.value) {
    overrideAnimation.value = null
    if (wasAction) {
      overrideIsAction.value = false
      emit('action-end')
    }
    return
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
