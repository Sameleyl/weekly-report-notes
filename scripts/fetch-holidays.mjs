// 构建期节假日拉取脚本（运行时零网络）
// 数据来源（公开镜像，按优先级）：
//  1) npm 镜像中的 chinese-days 数据包（依据国务院办公厅公告整理，含 2026/2027）
//  2) NateScarlet/holiday-cn 的 GitHub raw / jsDelivr 镜像
// 输出：resources/holidays/holidays.json，结构 { version, years: [{ year, days: [{ date, name }] }] }
// 说明：仅保留放假日期，剥离“调休上班”日期。
// 版本号用于启动时增量导入：数据更新时请同时提升 DATASET_VERSION 后重新生成。
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const YEARS = (process.env.HOLIDAY_YEARS || '2026,2027')
  .split(',')
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isInteger(n))
const DATASET_VERSION = Number(process.env.HOLIDAY_DATASET_VERSION || '20261209')
const CHINESE_DAYS_VERSION = process.env.HOLIDAY_PKG_VERSION || '2.0.0'
const NPM_MIRROR = process.env.HOLIDAY_NPM_MIRROR || 'https://registry.npmmirror.com'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function extractTarEntry(tarBuffer, wantedName) {
  let offset = 0
  while (offset + 512 <= tarBuffer.length) {
    const nameRaw = tarBuffer.toString('utf8', offset, offset + 100)
    const name = nameRaw.replace(/\0.*$/, '')
    if (!name) break
    const prefix = tarBuffer.toString('utf8', offset + 345, offset + 500).replace(/\0.*$/, '')
    const fullName = prefix ? `${prefix}/${name}` : name
    const sizeRaw = tarBuffer.toString('utf8', offset + 124, offset + 136).replace(/\0.*$/, '').trim()
    const size = Number.parseInt(sizeRaw, 8) || 0
    const dataStart = offset + 512
    if (fullName === wantedName) {
      return tarBuffer.subarray(dataStart, dataStart + size)
    }
    offset = dataStart + Math.ceil(size / 512) * 512
  }
  return null
}

async function fetchYearFromNpmMirror(year) {
  const url = `${NPM_MIRROR}/chinese-days/-/chinese-days-${CHINESE_DAYS_VERSION}.tgz`
  console.log(`[fetch-holidays] ${year} from ${url}`)
  const res = await fetch(url, { headers: { 'user-agent': 'weekly-report-notes-build' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const gz = Buffer.from(await res.arrayBuffer())
  const tar = zlib.gunzipSync(gz)
  const entry = extractTarEntry(tar, `package/dist/years/${year}.json`)
  if (!entry) throw new Error(`tarball 中未找到 ${year} 年数据`)
  const json = JSON.parse(entry.toString('utf8'))
  if (!json.holidays || typeof json.holidays !== 'object') throw new Error(`${year} 数据缺少 holidays`)
  return Object.entries(json.holidays).map(([date, label]) => {
    const name = String(label).split(',')[1] || String(label).split(',')[0] || '节假日'
    return { date, name: name.trim() }
  })
}

const GITHUB_SOURCES = [
  (year) => `https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/${year}.json`,
  (year) => `https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/${year}.json`
]

async function fetchYearFromGithub(year) {
  for (const buildUrl of GITHUB_SOURCES) {
    const url = buildUrl(year)
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'weekly-report-notes-build' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      if (Number(json.year) !== year || !Array.isArray(json.days)) throw new Error('结构不符')
      return json.days
        .filter((d) => d.isOffDay !== false)
        .map((d) => ({ date: d.date, name: String(d.name).trim() }))
    } catch (err) {
      console.warn(`[fetch-holidays] ${url} failed: ${err.message}`)
    }
  }
  throw new Error(`GitHub 镜像不可用`)
}

async function fetchYear(year) {
  try {
    return await fetchYearFromNpmMirror(year)
  } catch (err) {
    console.warn(`[fetch-holidays] npm 镜像失败（${err.message}），尝试 GitHub 镜像`)
  }
  return fetchYearFromGithub(year)
}

function normalizeYear(year, days) {
  const seen = new Set()
  const result = []
  for (const day of days) {
    if (!day || typeof day.date !== 'string' || !DATE_RE.test(day.date)) {
      throw new Error(`${year} 年存在非法日期：${JSON.stringify(day)}`)
    }
    if (!day.date.startsWith(`${year}-`)) {
      throw new Error(`${year} 年数据出现非本年日期：${day.date}`)
    }
    if (typeof day.name !== 'string' || !day.name.trim()) {
      throw new Error(`${year} 年 ${day.date} 缺少节假日名称`)
    }
    if (seen.has(day.date)) continue
    seen.add(day.date)
    result.push({ date: day.date, name: day.name.trim() })
  }
  result.sort((a, b) => a.date.localeCompare(b.date))
  if (result.length === 0) throw new Error(`${year} 年节假日条目为空`)
  return result
}

function validateDataset(dataset) {
  if (!Number.isInteger(dataset.version) || dataset.version <= 0) throw new Error('version 非法')
  if (!Array.isArray(dataset.years) || dataset.years.length === 0) throw new Error('years 为空')
  const allDates = new Set()
  for (const yearEntry of dataset.years) {
    if (!Number.isInteger(yearEntry.year)) throw new Error('year 非法')
    if (!Array.isArray(yearEntry.days) || yearEntry.days.length === 0) {
      throw new Error(`${yearEntry.year} 年条目为空`)
    }
    for (const day of yearEntry.days) {
      if (!DATE_RE.test(day.date)) throw new Error(`非法日期 ${day.date}`)
      if (!day.date.startsWith(`${yearEntry.year}-`)) throw new Error(`跨年日期 ${day.date}`)
      if (allDates.has(day.date)) throw new Error(`日期重复 ${day.date}`)
      allDates.add(day.date)
      if (!day.name) throw new Error(`缺少名称 ${day.date}`)
    }
  }
}

async function main() {
  const years = []
  for (const year of YEARS) {
    console.log(`[fetch-holidays] fetching ${year} ...`)
    const days = await fetchYear(year)
    years.push({ year, days: normalizeYear(year, days) })
  }
  const dataset = { version: DATASET_VERSION, years }
  validateDataset(dataset)

  const outDir = path.resolve('resources/holidays')
  fs.mkdirSync(outDir, { recursive: true })
  const outFile = path.join(outDir, 'holidays.json')
  fs.writeFileSync(outFile, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8')

  for (const y of dataset.years) {
    console.log(`[fetch-holidays] ${y.year}: ${y.days.length} 天，首条 ${y.days[0].date} ${y.days[0].name}`)
  }
  console.log(`[fetch-holidays] written ${outFile} (version=${dataset.version})`)
}

main().catch((err) => {
  console.error(`[fetch-holidays] FAILED: ${err.message}`)
  process.exit(1)
})
