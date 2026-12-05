/**
 * 尽力而为的语法门禁。
 *
 * 两条规则让它值得信任：
 *  1. 返回 ok **永远意味着检查器真的跑过并且通过**，不是「没检查也算过」。
 *  2. 「检查器不可用」绝不能被报成「语法错误」——Windows 上的 `python3`
 *     常常是应用执行别名占位符，真解释器缺失时退出码是 9009；把它当语法
 *     错误处理，会导致每一次合法写入都被回滚。
 */

import { readFile } from 'node:fs/promises'
import { extname, isAbsolute } from 'node:path'

import { runProcess } from './proc.js'

/** ok = 通过；error = 明确的语法问题；skipped = 没跑或跑不了 */
export type SyntaxStatus = 'ok' | 'error' | 'skipped'

export interface SyntaxResult {
  readonly status: SyntaxStatus
  /** 由扩展名推断出的语言标识 */
  readonly language: string
  /** status 为 error 时，检查器输出的末尾几行 */
  readonly detail?: string
  /** 得出结论的检查器，或没跑的原因 */
  readonly checker: string
}

const LANGUAGES: Record<string, string> = {
  '.py': 'python',
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.ts': 'typescript',
  '.mts': 'typescript',
  '.cts': 'typescript',
  '.go': 'go',
  '.json': 'json',
  '.rs': 'rust',
}

/** 这些退出码表示「没有可用的检查器」，永远不代表语法错误。 */
const UNAVAILABLE_CODES: ReadonlySet<number> = new Set([
  127, // POSIX：命令不存在
  9009, // Windows：应用执行别名占位符 / 命令无法识别
])

/** 按扩展名判语言；未知返回 'unknown'。 */
export function detectLanguage(filePath: string): string {
  return LANGUAGES[extname(filePath).toLowerCase()] ?? 'unknown'
}

/** 能够明确判定为 Python 语法问题的诊断关键字。 */
const PYTHON_SYNTAX_ERRORS = /SyntaxError|IndentationError|TabError/

/**
 * 取输出的末尾若干行。
 *
 * 检查器的关键信息都在结尾：Python traceback 最后一行是 `SyntaxError`，
 * `node --check` 最后几行是出错位置。所以要从尾部取，不是从头部。
 */
function errorTail(text: string, lines = 12): string {
  const all = text.trimEnd().split('\n').filter(line => line.trim() !== '')
  return all.slice(-lines).join('\n')
}

interface PythonCandidate {
  readonly command: string
  readonly args: readonly string[]
}

/** 依次尝试的解释器：Windows 的 py 启动器需要 `-3` 才是 Python 3。 */
const PYTHON_CANDIDATES: readonly PythonCandidate[] = [
  { command: 'python3', args: [] },
  { command: 'python', args: [] },
  { command: 'py', args: ['-3'] },
]

const PROBE_MARKER = 'DSH_SAFETY_PY_OK'
const PROBE_SCRIPT = `print(${JSON.stringify(PROBE_MARKER)})`

let pythonProbe: Promise<PythonCandidate | undefined> | undefined

/**
 * 找一个**真能执行代码**的 Python 解释器。
 *
 * 光看 `--version` 不够：Windows 的别名会直接退 9009 什么都不打印，有些
 * 中间层还会打印一句版权信息然后失败。所以探针会真跑一段代码，要求
 * **退出码为 0 且 stdout 里有标记**，两者都满足才算可用。
 *
 * 想固定解释器，把 `DSH_SAFETY_PYTHON` 设成**绝对路径**。
 */
async function probePython(cwd: string): Promise<PythonCandidate | undefined> {
  pythonProbe ??= (async () => {
    const override = process.env.DSH_SAFETY_PYTHON?.trim()
    let candidates: readonly PythonCandidate[] = PYTHON_CANDIDATES
    if (override !== undefined && override !== '') {
      if (isAbsolute(override)) {
        candidates = [{ command: override, args: [] }]
      } else {
        // 相对路径会走 PATH 查找，正是我们拒绝放宽的信任边界。
        // 忽略它，回退到默认探测。
        console.warn(`[safety-toolkit] DSH_SAFETY_PYTHON 必须是绝对路径，已忽略：${override}`)
      }
    }
    for (const candidate of candidates) {
      const probe = await runProcess(candidate.command, [...candidate.args, '-c', PROBE_SCRIPT], {
        cwd,
        timeoutMs: 15_000,
      })
      if (probe.code === 0 && probe.stdout.includes(PROBE_MARKER)) return candidate
    }
    return undefined
  })()
  return await pythonProbe
}

/** 测试用：清空解释器探测缓存。 */
export function resetPythonProbe(): void {
  pythonProbe = undefined
}

/**
 * 对单个文件运行可用的语法检查器。
 * @param cwd - 检查器进程的工作目录
 * @param filePath - 要检查的文件绝对路径
 */
export async function checkSyntax(cwd: string, filePath: string): Promise<SyntaxResult> {
  const language = detectLanguage(filePath)

  // JSON 直接在进程内解析，不需要外部检查器。
  if (language === 'json') {
    const text = await readFile(filePath, 'utf8')
    try {
      JSON.parse(text)
      return { status: 'ok', language, checker: 'JSON.parse' }
    } catch (error) {
      return { status: 'error', language, checker: 'JSON.parse', detail: (error as Error).message }
    }
  }

  if (language === 'python') {
    const python = await probePython(cwd)
    if (python === undefined) {
      return {
        status: 'skipped',
        language,
        checker: '未找到可用的 Python 解释器（尝试过 python3 / python / py；可用环境变量 DSH_SAFETY_PYTHON 指定绝对路径）',
      }
    }
    // 用 compile() 而不是 py_compile：不生成 __pycache__，不留下副作用。
    const script = 'import pathlib,sys;compile(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"),sys.argv[1],"exec")'
    const checker = `${python.command} -c compile`
    const result = await runProcess(python.command, [...python.args, '-c', script, filePath], {
      cwd,
      timeoutMs: 20_000,
    })
    if (result.code === 0) return { status: 'ok', language, checker }
    if (UNAVAILABLE_CODES.has(result.code ?? -1)) {
      return { status: 'skipped', language, checker: `${python.command} 执行失败（退出码 ${result.code ?? '未知'}），视为检查器不可用` }
    }
    // **只有明确的语法诊断才允许阻断写入。** 其他非零退出意味着检查器本身
    // 出了问题（占位符、文件读不到、解释器坏了），「判不了」绝不能报成「不合法」。
    const detail = errorTail(result.stderr)
    if (PYTHON_SYNTAX_ERRORS.test(detail)) {
      return { status: 'error', language, checker, detail }
    }
    return {
      status: 'skipped',
      language,
      checker: `${python.command} 运行异常（退出码 ${result.code ?? '未知'}），无法判定语法`,
      ...(detail === '' ? {} : { detail }),
    }
  }

  if (language === 'javascript') {
    const result = await runProcess('node', ['--check', filePath], { cwd, timeoutMs: 20_000 })
    if (result.code === 0) return { status: 'ok', language, checker: 'node --check' }
    if (UNAVAILABLE_CODES.has(result.code ?? -1)) {
      return { status: 'skipped', language, checker: 'node 不可用' }
    }
    return { status: 'error', language, checker: 'node --check', detail: errorTail(result.stderr) }
  }

  if (language === 'go') {
    // gofmt -e 只做语法层解析；-l 让它顺便列出格式需要调整的文件，这里我们
    // 只关心退出码，输出交给 detail。
    const result = await runProcess('gofmt', ['-e', '-l', filePath], { cwd, timeoutMs: 20_000 })
    if (result.code === 0) return { status: 'ok', language, checker: 'gofmt -e' }
    if (UNAVAILABLE_CODES.has(result.code ?? -1)) {
      return { status: 'skipped', language, checker: 'gofmt 不可用' }
    }
    return { status: 'error', language, checker: 'gofmt -e', detail: errorTail(result.stderr) }
  }

  // TypeScript / Rust 需要项目上下文（tsconfig / Cargo.toml），本门禁不接管。
  if (language === 'typescript' || language === 'rust') {
    return {
      status: 'skipped',
      language,
      checker: '需要项目级类型检查（TypeScript 用 tsc --noEmit，Rust 用 cargo check），本工具不代跑',
    }
  }

  return { status: 'skipped', language, checker: '未知文件类型，没有对应的语法检查器' }
}
