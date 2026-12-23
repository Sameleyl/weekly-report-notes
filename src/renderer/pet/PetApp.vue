<template>
  <div class="pet-app">
    <PetStage
      :view="view"
      :pack="pack"
      :instance-id="instanceId"
      :interactive="interactive"
      :action-request="actionRequest"
      @menu="openMenu"
      @tap="onTap"
      @background="onBackgroundTap"
      @action-start="onActionStart"
      @action-end="onActionEnd"
    />
    <PetBubble v-if="!view?.checklist" :bubble="view?.bubble ?? null" />
    <PetChecklist
      v-if="view?.checklist"
      :checklist="view.checklist"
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
      @select="onMenuSelect"
      @action="onMenuAction"
      @close="menu = null"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { PetInstanceViewDTO, PetIntentType, PetStateChangedPayload } from '../../shared/types'
import { api, subscribe } from '../api/desktop'
import PetBubble from './PetBubble.vue'
import PetChecklist from './PetChecklist.vue'
import PetContextMenu from './PetContextMenu.vue'
import PetStage from './PetStage.vue'
import { loadPack, pickRandomAction, type LoadedPetPack } from './petPackLoader'

/** 待机（无待办）时每隔该时长随机播放一个动作。 */
const IDLE_ACTION_INTERVAL_MS = 30000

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
  if (actionPlaying.value) return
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
