/**
 * 子进程封装：显式解析可执行文件路径。
 *
 * 为什么不把裸命令名直接交给 `spawn`：Windows 的查找走 `SearchPathW`，
 * 搜索顺序里**包含当前目录**。而进程 cwd 正是 agent 工作区，所以模型完全
 * 可以在工作区里放一个 `python3.exe`，让我们自己的语法门禁去执行它
 * （CWE-426，不受信任的搜索路径）。
 *
 * 因此我们自己按 `PATH` 解析成绝对路径再执行；`PATH` 里的空项也一并跳过
 * （POSIX 语义中空项表示「当前目录」，是同一个口子的另一个入口）。
 */

import { spawn } from 'node:child_process'
import { access, constants, stat } from 'node:fs/promises'
import { delimiter, isAbsolute, join } from 'node:path'

/** 一次子进程执行的缓冲结果。 */
export interface ProcessResult {
  readonly code: number | null
  readonly signal: NodeJS.Signals | null
  readonly stdout: string
  readonly stderr: string
  readonly timedOut: boolean
}

export interface ProcessOptions {
  readonly cwd: string
  readonly timeoutMs?: number
  /** 写入子进程 stdin 的内容 */
  readonly input?: string
  /** stdout/stderr 各自的最大保留字节，超出截断 */
  readonly maxOutput?: number
}

const isWindows = process.platform === 'win32'

/** Windows 的可执行扩展名列表；POSIX 上用一个空串占位，表示无需追加扩展。 */
const PATHEXT: readonly string[] = isWindows
  ? (process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(ext => ext.trim() !== '')
  : ['']

/** 命令名 → 解析出的绝对路径；null 表示已确认「PATH 里没有」。 */
const resolvedCache = new Map<string, string | null>()

/** 测试用：清空解析缓存。 */
export function resetExecutableCache(): void {
  resolvedCache.clear()
}

/** 生成某个命令名在当前平台可能的文件名候选。 */
function candidatesFor(command: string): readonly string[] {
  if (!isWindows) return [command]
  const lower = command.toLowerCase()
  // 已经带扩展名就不再拼接，避免生成 `python3.exe.exe`。
  if (PATHEXT.some(ext => lower.endsWith(ext.toLowerCase()))) return [command]
  return PATHEXT.map(ext => `${command}${ext}`)
}

/** 判断候选路径是不是「可直接执行的文件」。 */
async function isExecutableFile(candidate: string): Promise<boolean> {
  try {
    const info = await stat(candidate)
    if (!info.isFile()) return false
    // Windows 没有 POSIX 的执行位，能 stat 到普通文件即视为可执行。
    if (isWindows) return true
    await access(candidate, constants.X_OK)
    return true
  } catch {
    return false
  }
}

/**
 * 只按 `PATH` 把命令解析成绝对路径。
 *
 * 刻意不查工作目录，也刻意不做「解析失败就用裸名字」的兜底：
 * 解析不出来就报 127，而不是让操作系统去我们没打算的地方搜索。
 */
export async function resolveExecutable(command: string): Promise<string | undefined> {
  if (isAbsolute(command)) {
    return await isExecutableFile(command) ? command : undefined
  }

  const cached = resolvedCache.get(command)
  if (cached !== undefined) return cached ?? undefined

  const searchPath = process.env.PATH ?? ''
  const found = await (async (): Promise<string | undefined> => {
    for (const directory of searchPath.split(delimiter)) {
      // POSIX 里空项表示「当前目录」，绝不能采信。
      if (directory === '') continue
      for (const candidate of candidatesFor(command)) {
        const full = join(directory, candidate)
        if (await isExecutableFile(full)) return full
      }
    }
    return undefined
  })()

  resolvedCache.set(command, found ?? null)
  return found
}

/**
 * 执行一条命令并收集输出（不经过 shell，因此没有命令拼接注入面）。
 *
 * @param command - 命令名（按 PATH 解析）或绝对路径
 * @param args - 参数数组，原样传给子进程
 * @returns 缓冲结果；命令解析不到时 code 为 127
 */
export async function runProcess(
  command: string,
  args: readonly string[],
  options: ProcessOptions,
): Promise<ProcessResult> {
  const { cwd, timeoutMs = 60_000, input, maxOutput = 200_000 } = options

  const executable = await resolveExecutable(command)
  if (executable === undefined) {
    return {
      code: 127,
      signal: null,
      stdout: '',
      stderr: `未能在 PATH 中找到可执行文件：${command}`,
      timedOut: false,
    }
  }

  return await new Promise<ProcessResult>((resolvePromise) => {
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let settled = false

    const child = spawn(executable, [...args], { cwd, stdio: ['pipe', 'pipe', 'pipe'] })

    // 超时就强杀；`timedOut` 标记让调用方能区分「失败」与「超时」。
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, timeoutMs)

    const finish = (code: number | null, signal: NodeJS.Signals | null): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolvePromise({
        code,
        signal,
        stdout: stdout.slice(0, maxOutput),
        stderr: stderr.slice(0, maxOutput),
        timedOut,
      })
    }

    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => { stdout += chunk })
    child.stderr.on('data', (chunk: string) => { stderr += chunk })
    // spawn 本身失败（段错误、权限不足等）不会触发 close，必须单独处理。
    child.on('error', (error: Error) => {
      stderr += `${error.message}\n`
      finish(127, null)
    })
    child.on('close', (code, signal) => { finish(code, signal) })
    if (input !== undefined) child.stdin.end(input)
    else child.stdin.end()
  })
}
