import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import vue from '@vitejs/plugin-vue'
import { resolve, join } from 'node:path'
import { existsSync, mkdirSync, readdirSync, statSync, copyFileSync } from 'node:fs'

function copyDir(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true })
  for (const name of readdirSync(src)) {
    const from = join(src, name)
    const to = join(dest, name)
    if (statSync(from).isDirectory()) copyDir(from, to)
    else copyFileSync(from, to)
  }
}

/** 将宠物包静态资源复制到 out/renderer/pet-packs（开发态由 Vite root 直接服务）。 */
function copyPetPacksPlugin() {
  return {
    name: 'copy-pet-packs',
    writeBundle() {
      const src = resolve(__dirname, 'src/renderer/pet-packs')
      const dest = resolve(__dirname, 'out/renderer/pet-packs')
      if (existsSync(src)) copyDir(src, dest)
    }
  }
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: resolve(__dirname, 'src/main/index.ts')
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: resolve(__dirname, 'src/preload/index.ts')
      }
    }
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    plugins: [vue(), copyPetPacksPlugin()],
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          pet: resolve(__dirname, 'src/renderer/pet.html'),
          widget: resolve(__dirname, 'src/renderer/widget.html')
        }
      }
    }
  }
})
