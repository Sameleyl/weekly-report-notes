import { ipcMain } from 'electron'
import type { IpcChannel, IpcInput, IpcOutput } from '../../shared/types'
import { fail, ok } from './error'

/** 统一 IPC 注册：入参校验失败/业务异常均返回统一错误信封。 */
export function handle<C extends IpcChannel>(
  channel: C,
  validate: (payload: unknown) => IpcInput<C>,
  fn: (input: IpcInput<C>) => IpcOutput<C>
): void {
  ipcMain.handle(channel, (_event, payload: unknown) => {
    try {
      return ok(fn(validate(payload)))
    } catch (error) {
      return fail(error)
    }
  })
}
