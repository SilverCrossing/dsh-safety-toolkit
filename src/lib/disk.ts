/**
 * 磁盘空间探测。
 *
 * 有两个分区要管：
 *  1. 备份根所在分区——快照写不下去，就等于没有回滚能力；
 *  2. 被编辑文件所在分区——写一半失败留下的坏文件，比直接拒绝更糟。
 */

import { mkdir, statfs } from 'node:fs/promises'

/**
 * 返回 `path` 所在文件系统的可用字节数；无法得知时返回 undefined。
 *
 * 先 mkdir 是因为 statfs 要求路径存在；`bavail` 是「非特权用户可用块数」，
 * 比 `bfree` 更接近实际能写多少。
 */
export async function freeBytes(path: string): Promise<number | undefined> {
  try {
    await mkdir(path, { recursive: true })
    const stats = await statfs(path)
    return Number(stats.bavail) * Number(stats.bsize)
  } catch {
    return undefined
  }
}

export interface SpaceVerdict {
  readonly ok: boolean
  readonly freeBytes?: number
  readonly requiredBytes: number
  readonly target: string
}

/**
 * 要求 `path` 所在分区至少有 `requiredBytes` 空闲。
 *
 * 探测不到空间时返回 ok：宁可放行也不要因为「查不到」而误拦——
 * 真正的写入失败会在调用处被捕获。
 */
export async function requireSpace(path: string, requiredBytes: number): Promise<SpaceVerdict> {
  const free = await freeBytes(path)
  if (free === undefined) return { ok: true, requiredBytes, target: path }
  return { ok: free >= requiredBytes, freeBytes: free, requiredBytes, target: path }
}

/** 把字节数格式化成人类可读的短串。 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)}GB`
}
