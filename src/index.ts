/**
 * 安全工具包的插件入口。
 *
 * 做三件事：注册 7 个工具、对外发布机器可读的工具契约、为自家工具的每次
 * 调用写一条审计记录。
 *
 * 审计监听挂在 `tools/result` 上：这是一个 **emit 型**观察点，收到的是
 * 冻结后的最终结果，因此它既改不了结果，抛异常也不会让调用失败。
 */

import { Service, type Context } from '@deepseek-ai/cordis'

import { TOOL_CONTRACT, type ToolContract } from './contract.js'
import { appendAudit, extractPaths, localIso } from './lib/audit.js'
import { safeBackupsTool } from './tools/safe-backups.js'
import { safeEditTool } from './tools/safe-edit.js'
import { safeRollbackTool } from './tools/safe-rollback.js'
import { safeWriteTool } from './tools/safe-write.js'
import { multiEditTool } from './tools/multi-edit.js'
import { syntaxCheckTool } from './tools/syntax-check.js'
import { testRunnerTool } from './tools/test-runner.js'

export { TOOL_CONTRACT }
export type { ToolContract, ToolContractEntry } from './contract.js'

export const name = 'safety-toolkit'
export const inject = ['tools', 'workingDirectory']

/** Tool name → path arguments, derived once from the public contract. */
const AUDITED = new Map<string, readonly string[]>(
  TOOL_CONTRACT.tools.map(entry => [entry.name, entry.pathArgs]),
)

interface ContentBlockLike {
  readonly type?: string
  readonly text?: string
}

interface ExecutionLike {
  readonly name: string
  readonly arguments: unknown
  /** Registry-assigned call id; lets this line be matched to the dsh session log. */
  readonly callId?: unknown
}

interface ResultLike {
  readonly isError?: boolean
  readonly content?: readonly ContentBlockLike[]
  readonly value?: { readonly files?: readonly { readonly backupId?: string }[] }
}

function firstText(content: readonly ContentBlockLike[] | undefined): string | undefined {
  for (const block of content ?? []) {
    if (block.type === 'text' && typeof block.text === 'string' && block.text !== '') {
      return block.text.slice(0, 200)
    }
  }
  return undefined
}

interface AuditServices {
  on(event: 'tools/result', listener: (exec: ExecutionLike, result: ResultLike) => void): unknown
}

/**
 * Exposes the contract as the `safetyToolkit` service, so a guard can
 * `inject: ['safetyToolkit']` and read `.contract` without importing this
 * package. Registering is best-effort: a failure must not cost the tools.
 */
export class SafetyToolkitContractService extends Service {
  readonly contract: ToolContract = TOOL_CONTRACT

  constructor(ctx: Context) {
    super(ctx, 'safetyToolkit')
  }
}

export function apply(ctx: Context): void {
  ctx.tools.register(safeEditTool(ctx))
  ctx.tools.register(safeWriteTool(ctx))
  ctx.tools.register(multiEditTool(ctx))
  ctx.tools.register(safeRollbackTool(ctx))
  ctx.tools.register(safeBackupsTool(ctx))
  ctx.tools.register(syntaxCheckTool(ctx))
  ctx.tools.register(testRunnerTool(ctx))

  try {
    new SafetyToolkitContractService(ctx)
  } catch (error) {
    console.warn(`[safety-toolkit] 契约服务注册失败，工具不受影响：${(error as Error).message}`)
  }

  try {
    const services = ctx as unknown as AuditServices
    services.on('tools/result', (exec, result) => {
      const pathArgs = AUDITED.get(exec.name)
      if (pathArgs === undefined) return

      const paths = pathArgs.flatMap(argPath => extractPaths(exec.arguments, argPath))
      const backup = result.value?.files?.[0]?.backupId
      const detail = result.isError === true ? firstText(result.content) : undefined
      const callId = exec.callId === undefined ? undefined : String(exec.callId)

      void appendAudit({
        ts: localIso(new Date()),
        ...(callId === undefined ? {} : { callId }),
        tool: exec.name,
        ok: result.isError !== true,
        paths,
        ...(backup === undefined ? {} : { backup }),
        ...(detail === undefined ? {} : { detail }),
      }).catch(() => {})
    })
  } catch (error) {
    // Auditing is useful, not essential.
    console.warn(`[safety-toolkit] 审计日志监听注册失败，工具不受影响：${(error as Error).message}`)
  }
}
