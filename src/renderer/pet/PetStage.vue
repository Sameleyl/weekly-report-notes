<template>
  <div
    class="pet-stage"
    :style="{ width: `${size}px`, height: `${size}px` }"
    @pointerdown="onPointerDown"
    @pointerup="onPointerUp"
    @contextmenu.prevent
  >
    <div class="pet-rig" :class="{ 'is-peeking': peek }" :style="rigStyle">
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
        :style="{ ...spriteStyle, width: '100%' }"
        aria-hidden="true"
      ></div>
    </div>
    <TransitionGroup name="pet-hand">
      <img
        v-for="(hand, index) in handStyles"
        :key="`${view?.dock}-${index}`"
        class="pet-hand"
        :style="hand"
        :src="handUrl"
        alt=""
        draggable="false"
      />
    </TransitionGroup>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { PET_DRAG_THRESHOLD } from '../../shared/pet'
import { dockOffset, peekPose, petBodyRect, type PetOffset } from '../../shared/petDock'
import type { PetInstanceViewDTO, PetPackAnimation } from '../../shared/types'
import { api } from '../api/desktop'
import type { LoadedPetPack } from './petPackLoader'

const props = defineProps<{
  view: PetInstanceViewDTO | null
  instanceId: string
  pack: LoadedPetPack | null
  /** 待办气泡/右键菜单等浮层打开时保持窗口可点击，避免 pointermove 重新开启鼠标穿透。 */
  interactive: boolean
  /** 贴边时是否收起（大部分身体藏到屏幕外）。 */
  tucked: boolean
  actionRequest: { animationId: string; seq: number } | null
}>()
const emit = defineEmits<{
  (event: 'menu', position: { x: number; y: number }): void
  (event: 'tap'): void
  (event: 'background'): void
  (event: 'action-start'): void
  (event: 'action-end'): void
  (event: 'hover', hit: boolean): void
}>()

/** 手露出边缘的高度与手宽之比。 */
const HAND_VISIBLE_RATIO = 0.57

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
/** 拖拽过程中由主进程给出的人物平移量；非拖拽时为 null。 */
const dragOffset = ref<PetOffset | null>(null)
/** 贴边收起时扒着边缘探头的姿势；未收起或宠物包没有探头素材时为 null。 */
const peek = computed(() => {
  const edge = props.view?.dock
  if (!edge || !props.tucked || dragOffset.value) return null
  return peekPose(edge, props.pack?.manifest ?? null, size.value)
})
/** 人物相对窗口的平移量：贴边时窗口留在屏幕内，只移动人物。 */
const offset = computed<PetOffset>(() => {
  if (dragOffset.value) return dragOffset.value
  if (peek.value) return peek.value.offset
  const edge = props.view?.dock
  if (!edge) return { x: 0, y: 0 }
  const body = petBodyRect(props.pack?.manifest ?? null, size.value)
  return dockOffset(edge, body, size.value, props.tucked)
})
const spriteStyle = computed(() => ({
  width: `${size.value}px`,
  height: `${spriteHeight.value}px`,
  top: `${spriteTop.value}px`
}))
/** 姿势用 translate/rotate 过渡，transform 留给探头时的小动作；换动画会重建 video，所以放在外层。 */
const rigStyle = computed(() => {
  const head = props.pack?.manifest.peek?.head
  const scale = size.value / (props.pack?.manifest.size ?? size.value)
  return {
    translate: `${offset.value.x}px ${offset.value.y}px`,
    rotate: `${peek.value?.rotate ?? 0}deg`,
    transformOrigin: head ? `${head.x * scale}px ${head.y * scale}px` : 'center',
    transition: dragOffset.value ? 'none' : undefined,
    '--pet-duck-x': `${peek.value?.duck.x ?? 0}px`,
    '--pet-duck-y': `${peek.value?.duck.y ?? 0}px`
  }
})
const handUrl = computed(() => {
  const src = props.pack?.manifest.peek?.hand
  return src && props.pack ? props.pack.resolveAssetUrl({ id: 'peek-hand', src }) : ''
})
/** 手贴着窗口边缘摆放，手腕一侧留在窗口外被裁掉。 */
const handStyles = computed(() => {
  const pose = peek.value
  if (!pose) return []
  const visible = pose.handWidth * HAND_VISIBLE_RATIO
  return pose.hands.map((hand) => ({
    width: `${pose.handWidth}px`,
    left: `${hand.x - pose.handWidth / 2}px`,
    top: `${hand.y - visible}px`,
    transformOrigin: `50% ${visible}px`,
    rotate: `${hand.rotate}deg`
  }))
})
const semanticState = computed(() => props.view?.semanticState ?? 'idle')
const packName = computed(() => props.pack?.manifest.name ?? '桌面宠物')

const animation = computed<PetPackAnimation | null>(() => {
  if (!props.pack) return null
  // 探头时只露出头，固定用待机动画：其他动作的头部位置和道具与探头姿势对不上
  if (peek.value && !overrideIsAction.value) return props.pack.resolveAnimation('idle')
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

function isPointHit(windowX: number, windowY: number): boolean {
  if (peek.value) {
    const { head, hands, handWidth } = peek.value
    const near = (point: PetOffset, distance: number): boolean =>
      Math.hypot(windowX - point.x, windowY - point.y) <= distance
    return near(head, head.radius) || hands.some((hand) => near(hand, handWidth / 2))
  }
  const clientX = windowX - offset.value.x
  const clientY = windowY - offset.value.y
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
      // 先固定当前平移量，避免离开贴边状态的瞬间人物跳回窗口中间
      if (!dragOffset.value) dragOffset.value = { ...offset.value }
      void api
        .petDrag({
          instanceId: props.instanceId,
          phase: 'move',
          screenX: event.screenX,
          screenY: event.screenY
        })
        .then((result) => {
          if (pressing) dragOffset.value = { x: result.offsetX, y: result.offsetY }
        })
        .catch(() => undefined)
    }
    return
  }
  const hit = isPointHit(event.clientX, event.clientY)
  // 浮层打开时也要更新悬停，否则浮层关闭后贴边的宠物不会收回
  emit('hover', hit)
  if (!props.interactive) updateIgnoreMouse(hit)
}

/** 指针离开宠物窗口：仅用于贴边收起，不改动鼠标穿透状态。 */
function onDocumentPointerLeave(): void {
  if (!pressing) emit('hover', false)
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
  // 捕获指针：拖到任务栏等窗口外区域松手时仍能收到 pointerup
  try {
    ;(event.currentTarget as Element).setPointerCapture(event.pointerId)
  } catch {
    // 指针已失效时忽略
  }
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
    .finally(() => {
      if (!pressing) dragOffset.value = null
    })
  if (!wasMoved) {
    emit('tap')
    return
  }
  // 拖拽期间不更新悬停：松手时指针在窗口内即视为仍在宠物上，在窗口外（如任务栏）则允许收起
  const inside =
    event.clientX >= 0 &&
    event.clientY >= 0 &&
    event.clientX < window.innerWidth &&
    event.clientY < window.innerHeight
  emit('hover', inside)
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
  document.documentElement.addEventListener('pointerleave', onDocumentPointerLeave)
})

onUnmounted(() => {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerleave', onWindowPointerLeave)
  document.documentElement.removeEventListener('pointerleave', onDocumentPointerLeave)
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

.pet-rig {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transition:
    translate 320ms cubic-bezier(0.34, 1.25, 0.64, 1),
    rotate 320ms cubic-bezier(0.34, 1.25, 0.64, 1);
}

/* 扒着边缘时偶尔晃一下头，再缩回去躲一会儿又探出来 */
.pet-rig.is-peeking {
  animation: pet-peek 16s ease-in-out 1.5s infinite;
}

@keyframes pet-peek {
  0%,
  36%,
  46%,
  68%,
  100% {
    transform: none;
  }
  18% {
    transform: rotate(3deg);
  }
  41% {
    transform: rotate(-3deg);
  }
  49%,
  60% {
    transform: translate(var(--pet-duck-x), var(--pet-duck-y));
  }
  64% {
    transform: translate(calc(var(--pet-duck-x) * -0.2), calc(var(--pet-duck-y) * -0.2));
  }
}

.pet-hand {
  position: absolute;
  pointer-events: none;
  -webkit-user-drag: none;
}

.pet-hand-enter-active {
  transition: transform 180ms ease-out 160ms;
}

.pet-hand-leave-active {
  transition: transform 120ms ease-in;
}

.pet-hand-enter-from,
.pet-hand-leave-to {
  transform: translateY(60%);
}

@media (prefers-reduced-motion: reduce) {
  .pet-rig.is-peeking {
    animation: none;
  }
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
