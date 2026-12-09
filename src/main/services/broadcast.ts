export type BroadcastEvent = 'todo:changed' | 'summary:changed'
export type BroadcastFn = (event: BroadcastEvent, payload: unknown) => void
