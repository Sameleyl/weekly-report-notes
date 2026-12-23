export type BroadcastEvent =
  | 'todo:changed'
  | 'summary:changed'
  | 'dailyReport:changed'
  | 'pet:state-changed'
export type BroadcastFn = (event: BroadcastEvent, payload: unknown) => void
