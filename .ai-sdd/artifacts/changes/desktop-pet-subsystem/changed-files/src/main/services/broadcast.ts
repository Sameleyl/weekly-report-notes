export type BroadcastEvent = 'todo:changed' | 'summary:changed' | 'pet:state-changed'
export type BroadcastFn = (event: BroadcastEvent, payload: unknown) => void
