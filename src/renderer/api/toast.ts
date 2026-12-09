import { reactive } from 'vue'

export type ToastKind = 'error' | 'success' | 'info'

export interface ToastItem {
  id: number
  kind: ToastKind
  message: string
}

export const toasts = reactive<ToastItem[]>([])

let seq = 0

function push(kind: ToastKind, message: string, ttl: number): void {
  const id = ++seq
  toasts.push({ id, kind, message })
  window.setTimeout(() => {
    const index = toasts.findIndex((item) => item.id === id)
    if (index >= 0) toasts.splice(index, 1)
  }, ttl)
}

export const toast = {
  error: (message: string) => push('error', message, 5000),
  success: (message: string) => push('success', message, 2500),
  info: (message: string) => push('info', message, 3000)
}
