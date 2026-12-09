import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'

export type DB = Database.Database

export interface OpenResult {
  db: DB
  recovered: boolean
  corruptBackupPath: string | null
}

function configure(db: DB): void {
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 3000')
}

/** 打开本地库；完整性检查失败时保留损坏文件并重建空库（不删除原文件）。 */
export function openDatabase(dbFilePath: string): OpenResult {
  fs.mkdirSync(path.dirname(dbFilePath), { recursive: true })
  let db: DB | null = null
  try {
    db = new Database(dbFilePath)
    configure(db)
    const result = db.pragma('integrity_check', { simple: true })
    if (result !== 'ok') {
      throw new Error(`integrity_check failed: ${String(result)}`)
    }
    return { db, recovered: false, corruptBackupPath: null }
  } catch (error) {
    try {
      db?.close()
    } catch {
      // ignore close failure on corrupt db
    }
    let corruptBackupPath: string | null = null
    try {
      if (fs.existsSync(dbFilePath)) {
        corruptBackupPath = `${dbFilePath}.corrupt-${Date.now()}`
        fs.renameSync(dbFilePath, corruptBackupPath)
      }
      for (const suffix of ['-wal', '-shm']) {
        const side = `${dbFilePath}${suffix}`
        if (fs.existsSync(side)) fs.renameSync(side, `${corruptBackupPath}${suffix}`)
      }
    } catch {
      // 保底：即使重命名失败也尝试重建
    }
    db = new Database(dbFilePath)
    configure(db)
    return { db, recovered: true, corruptBackupPath }
  }
}
