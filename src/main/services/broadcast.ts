export type BroadcastEvent = 'todo:changed' | 'summary:changed' | 'widget:form-changed'
export type BroadcastFn = (event: BroadcastEvent, payload: unknown) => void
