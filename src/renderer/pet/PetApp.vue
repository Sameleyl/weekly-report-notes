<template>
  <div class="pet-app">
    <PetStage
      :view="view"
      :pack="pack"
      :instance-id="instanceId"
      :interactive="interactive"
      :tucked="tucked"
      :action-request="actionRequest"
      @menu="openMenu"
      @tap="onTap"
      @background="onBackgroundTap"
      @action-start="onActionStart"
      @action-end="onActionEnd"
      @hover="onHover"
    />
    <PetBubble v-if="!view?.checklist && !tucked" :bubble="view?.bubble ?? null" :style="overlayStyle" />
    <PetChecklist
      v-if="view?.checklist"
      :checklist="view.checklist"
      :style="overlayStyle"
      @toggle="toggleTodo"
      @dismiss="dismissChecklist"
    />
    <PetContextMenu
      v-if="menu"
      :x="menu.x"
      :y="menu.y"
      :can-add-pet="view?.canAddPet ?? false"
      :can-remove-pet="view?.canRemovePet ?? false"
      :action-groups="pack?.manifest.actionGroups ?? []"
      :dock="dock"
      @select="onMenuSelect"
      @action="onMenuAction"
      @close="menu = null"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { dockOffset, petBodyRect } from '../../shared/petDock'
import type { PetInstanceViewDTO, PetIntentType, PetStateChangedPayload } from '../../shared/types'
import { api, subscribe } from '../api/desktop'
import PetBubble from './PetBubble.vue'
import PetChecklist from './PetChecklist.vue'
import PetContextMenu from './PetContextMenu.vue'
import PetStage from './PetStage.vue'
import { loadPack, pickRandomAction, type LoadedPetPack } from './petPackLoader'

/** 待机（无待办）时每隔该时长随机播放一个动作。 */
const IDLE_ACTION_INTERVAL_MS = 30000
/** 贴边时指针移开后延迟收起，避免擦边时来回伸缩。 */
const DOCK_TUCK_DELAY_MS = 500
/** 贴边时普通气泡最长探出展示的时长，不短于主进程的气泡时长（逾期 8 秒）；提醒气泡展示到结束。 */
const DOCK_NOTICE_MS = 8000
/** 贴边时气泡与窗口边、人物头顶的间距。 */
const DOCK_OVERLAY_GAP = 8

const instanceId = new URLSearchParams(window.location.search).get('instanceId') ?? 'pet-1'
const view = ref<PetInstanceViewDTO | null>(null)
const pack = ref<LoadedPetPack | null>(null)
const menu = ref<{ x: number; y: number } | null>(null)
const actionRequest = ref<{ animationId: string; seq: number } | null>(null)
const actionPlaying = ref(false)
let actionSeq = 0
let lastActionId: string | null = null
let idleTimer: number | undefined
let off: (() => void) | undefined

const interactive = computed(() => Boolean(view.value?.checklist || menu.value))

const dock = computed(() => view.value?.dock ?? null)
const hovering = ref(false)
const noticing = ref(false)
let tuckTimer: number | undefined
let noticeTimer: number | undefined
/** 贴边且没有悬停、浮层、新气泡或正在播放的动作时收起，躲到屏幕边缘后面。 */
const tucked = computed(
  () =>
    dock.value !== null &&
    !hovering.value &&
    !interactive.value &&
    !noticing.value &&
    !actionPlaying.value
)

/** 贴边时人物不在窗口中间，气泡/清单跟随人物并留在屏幕内；未贴边沿用默认位置。 */
const overlayStyle = computed((): Record<string, string> | undefined => {
  const edge = dock.value
  const size = view.value?.size
  if (!edge || !size) return undefined
  const body = petBodyRect(pack.value?.manifest ?? null, size)
  const offset = dockOffset(edge, body, size)
  if (edge === 'bottom') {
    return { top: 'auto', bottom: `${size - body.y - offset.y + DOCK_OVERLAY_GAP}px` }
  }
  const center = body.x + body.width / 2 + offset.x
  const gap = `${DOCK_OVERLAY_GAP}px`
  return edge === 'left'
    ? { left: gap, right: 'auto', transform: 'none', '--pet-tail-left': `${center - DOCK_OVERLAY_GAP}px` }
    : {
        left: 'auto',
        right: gap,
        transform: 'none',
        '--pet-tail-left': `calc(100% - ${size - center - DOCK_OVERLAY_GAP}px)`
      }
})

function endHover(): void {
  window.clearTimeout(tuckTimer)
  tuckTimer = undefined
  hovering.value = false
}

function onHover(hit: boolean): void {
  if (hit) {
    window.clearTimeout(tuckTimer)
    tuckTimer = undefined
    hovering.value = true
  } else if (hovering.value && tuckTimer === undefined) {
    tuckTimer = window.setTimeout(endHover, DOCK_TUCK_DELAY_MS)
  }
}

/** 贴边时来了新气泡就探出来展示，普通气泡到时收回。 */
watch(
  () => view.value?.bubble?.id ?? null,
  (id) => {
    window.clearTimeout(noticeTimer)
    noticing.value = id !== null
    if (id !== null && view.value?.bubble?.type !== 'reminder') {
      noticeTimer = window.setTimeout(() => {
        noticing.value = false
      }, DOCK_NOTICE_MS)
    }
  }
)

watch(
  () => view.value?.packId,
  async (packId) => {
    pack.value = packId ? await loadPack(packId) : null
  },
  { immediate: true }
)

function openMenu(position: { x: number; y: number }): void {
  menu.value = position
}

async function sendIntent(type: PetIntentType, todoId?: string): Promise<{ accepted: boolean }> {
  try {
    return await api.petIntent({ instanceId, type, ...(todoId ? { todoId } : {}) })
  } catch {
    // 意图失败不崩溃，界面保持当前状态
    return { accepted: false }
  }
}

function toggleTodo(todoId: string): void {
  void sendIntent('toggle-todo', todoId)
}

function dismissChecklist(): void {
  void sendIntent('dismiss-checklist')
}

function onMenuSelect(type: PetIntentType): void {
  // 从菜单贴边后宠物会离开指针，不会再有移开事件，这里直接结束悬停
  if (type.startsWith('menu-dock-')) endHover()
  void sendIntent(type)
}

function onMenuAction(animationId: string): void {
  requestAction(animationId)
}

/** 点播一次性动作；动作播放中忽略新指令（不覆盖、不排队）。 */
function requestAction(animationId: string): void {
  if (actionPlaying.value) return
  lastActionId = animationId
  actionSeq += 1
  actionRequest.value = { animationId, seq: actionSeq }
}

function playRandomAction(): void {
  if (actionPlaying.value || !pack.value) return
  const picked = pickRandomAction(pack.value.manifest, lastActionId)
  if (!picked) return
  requestAction(picked.id)
}

function onActionStart(): void {
  actionPlaying.value = true
}

function onActionEnd(): void {
  actionPlaying.value = false
}

/**
 * 左键点击（未拖拽）：有待办 → 打开/关闭待办气泡；无待办 → 随机播放一个动作。
 * 已有动作播放时忽略（不覆盖、不排队）。
 */
async function onTap(): Promise<void> {
  const result = await sendIntent('left-click')
  if (result.accepted) return
  if (view.value?.checklist) return
  playRandomAction()
}

/** 待机（无待办、无浮层、无动作播放中）时每 30s 随机播放一次动作。 */
function onIdleTick(): void {
  const current = view.value
  if (!current || !current.visible) return
  if (current.semanticState !== 'idle') return
  if (current.checklist || menu.value) return
  if (actionPlaying.value || tucked.value) return
  playRandomAction()
}

/** 点击宠物外的空白处收起待办气泡/右键菜单。 */
function onBackgroundTap(): void {
  if (view.value?.checklist) dismissChecklist()
  if (menu.value) menu.value = null
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  if (view.value?.checklist) dismissChecklist()
  if (menu.value) menu.value = null
}

onMounted(() => {
  void api
    .getPetSnapshot(instanceId)
    .then((snapshot) => {
      view.value = snapshot
    })
    .catch(() => undefined)
  off = subscribe('pet:state-changed', (payload) => {
    const data = payload as PetStateChangedPayload | undefined
    if (!data || data.instanceId !== instanceId) return
    view.value = data.state
  })
  window.addEventListener('keydown', onKeydown)
  idleTimer = window.setInterval(onIdleTick, IDLE_ACTION_INTERVAL_MS)
})

onUnmounted(() => {
  off?.()
  if (idleTimer !== undefined) window.clearInterval(idleTimer)
  window.clearTimeout(tuckTimer)
  window.clearTimeout(noticeTimer)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.pet-app {
  position: relative;
  width: 100vw;
  height: 100vh;
  background: transparent;
  overflow: hidden;
}
</style>
