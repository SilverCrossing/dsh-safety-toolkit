/**
 * 备份布局：纯路径与命名规则，不访问文件系统。
 *
 * 根目录：  `DSH_SAFETY_BACKUP_DIR` 或 `<DSH_HOME|~/.dsh>/safety-backups`
 * 子目录：  `<原文件名>~<工作区哈希8>~<相对路径哈希8>`，一个源文件一个目录
 * 文件名：  `<时间戳>~<类型>[-absent].bak[.keep]`
 *
 * 两个哈希的作用：在同一个共享根目录下，把不同工作区、不同目录里的同名文件
 * 区分开；保留原文件名则是为了让人能直接看懂这棵树。
 */

import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { basename, join, relative, resolve, sep } from 'node:path'

/** 快照类型：edit = 改动前快照；rollback = 回滚撤销点 */
export type BackupKind = 'edit' | 'rollback'

/** 每个文件目录里记录原路径的元数据文件。 */
export const SOURCE_META = 'source.json'

const MAX_BASENAME = 60
const SEPARATOR = '~'

/** 取 sha256 前 8 位，够短也够避免碰撞。 */
function hash8(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 8)
}

/** 剔除会破坏 `~` 分隔或宿主文件系统的字符，并限制长度。 */
export function sanitizeBasename(name: string): string {
  const cleaned = name.replace(/[~\\/:*?"<>|\u0000-\u001f]/g, '_').trim()
  const bounded = cleaned.length > MAX_BASENAME ? cleaned.slice(0, MAX_BASENAME) : cleaned
  return bounded === '' ? 'unnamed' : bounded
}

/**
 * 全局备份根。
 *
 * 相对路径一律按用户主目录解析，**绝不按进程 cwd**：同一份配置无论在哪个
 * 目录启动 dsh，都必须指向同一个地方。
 */
export function backupRoot(): string {
  const override = process.env.DSH_SAFETY_BACKUP_DIR
  if (override !== undefined && override.trim() !== '') {
    const value = override.trim()
    return value.startsWith('~') ? resolve(homedir(), value.slice(1)) : resolve(homedir(), value)
  }
  const home = process.env.DSH_HOME?.trim()
  const base = home !== undefined && home !== '' ? home : join(homedir(), '.dsh')
  return join(base, 'safety-backups')
}

/** 单个源文件对应的快照目录名。 */
export function fileDirectoryName(workspace: string, absolute: string): string {
  const root = resolve(workspace)
  const target = resolve(absolute)
  // 统一用 `/` 参与哈希，避免同一路径在 Windows 与其他平台算出不同结果。
  const relativePath = relative(root, target).split(sep).join('/')
  return `${sanitizeBasename(basename(target))}${SEPARATOR}${hash8(root)}${SEPARATOR}${hash8(relativePath)}`
}

/** 生成一个「按字典序排序即按时间排序」的时间戳。 */
export function stampOf(date: Date): string {
  const iso = date.toISOString()
  return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}${iso.slice(20, 23)}Z`
}

/** 从时间戳解出毫秒；格式不合法时返回 undefined。 */
export function parseStamp(stamp: string): number | undefined {
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d{3})Z(?:-\d+)?$/.exec(stamp)
  if (match === null) return undefined
  const [, year, month, day, hour, minute, second, millisecond] = match
  return Date.UTC(
    Number(year), Number(month) - 1, Number(day),
    Number(hour), Number(minute), Number(second), Number(millisecond),
  )
}

/** 解析后的快照文件名信息。 */
export interface ParsedSnapshotName {
  /** 时间戳片段，原样保留用于排序与回填文件名 */
  readonly stamp: string
  readonly kind: BackupKind
  /** 改动前该文件是否存在（true 表示「原本不存在」） */
  readonly absent: boolean
  /** 是否带 `.keep` 保护后缀 */
  readonly protected: boolean
  /** 毫秒时间，用于比较与淘汰 */
  readonly time: number
}

/** 快照文件名的唯一合法形态；不匹配的一律不当作快照。 */
const SNAPSHOT_NAME = /^(\d{8}T\d{6}\d{3}Z(?:-\d+)?)~(edit|rollback)(-absent)?\.bak(\.keep)?$/

/** 由各字段拼出快照文件名。 */
export function buildSnapshotName(
  stamp: string,
  kind: BackupKind,
  absent: boolean,
  protectedFlag: boolean,
): string {
  return `${stamp}${SEPARATOR}${kind}${absent ? '-absent' : ''}.bak${protectedFlag ? '.keep' : ''}`
}

/** 解析快照文件名；不是快照则返回 undefined。 */
export function parseSnapshotName(name: string): ParsedSnapshotName | undefined {
  const match = SNAPSHOT_NAME.exec(name)
  if (match === null) return undefined
  const time = parseStamp(match[1]!)
  if (time === undefined) return undefined
  return {
    stamp: match[1]!,
    kind: match[2] as BackupKind,
    absent: match[3] === '-absent',
    protected: match[4] === '.keep',
    time,
  }
}

/** 给快照文件名加上或去掉 `.keep` 保护后缀。 */
export function withProtection(name: string, protectedFlag: boolean): string {
  const parsed = parseSnapshotName(name)
  if (parsed === undefined) return name
  return buildSnapshotName(parsed.stamp, parsed.kind, parsed.absent, protectedFlag)
}
