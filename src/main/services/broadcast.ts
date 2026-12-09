export type BroadcastEvent = 'todo:changed' | 'summary:changed' | 'reminder:open'
export type BroadcastFn = (event: BroadcastEvent, payload: unknown) => void
