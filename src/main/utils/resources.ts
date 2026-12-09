import path from 'node:path'

/** 开发态由 electron-vite 注入该变量；打包后不存在。 */
function isDevRuntime(): boolean {
  return Boolean(process.env['ELECTRON_RENDERER_URL'])
}

/** 资源路径：开发态取仓库 resources/，打包后取 process.resourcesPath。 */
export function resourcePath(name: string): string {
  return isDevRuntime()
    ? path.resolve(__dirname, '../../resources', name)
    : path.join(process.resourcesPath, name)
}

export function holidayJsonPath(): string {
  return isDevRuntime()
    ? path.resolve(__dirname, '../../resources/holidays/holidays.json')
    : path.join(process.resourcesPath, 'holidays', 'holidays.json')
}
