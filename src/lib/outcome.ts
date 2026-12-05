/** 统一的结果形状：结构化、可 grep、对「发生了什么」说得明白。 */

/** 所有工具共用的返回结构。 */
export interface ToolOutcome {
  /** 请求的改动是否已生效并保留下来 */
  readonly ok: boolean
  /** 一句话的人类可读摘要 */
  readonly message: string
  /** 涉及的文件；写过快照时带备份 id */
  readonly files?: readonly FileOutcome[]
  /** 落盘前收集的语法门禁结论 */
  readonly syntax?: readonly SyntaxVerdict[]
  /** 失败时给出可执行的下一步 */
  readonly next?: string
}

/** 单个文件的处理结果。 */
export interface FileOutcome {
  readonly path: string
  readonly backupId?: string
  readonly changed: boolean
}

/** 一次语法门禁的结论。 */
export interface SyntaxVerdict {
  readonly path: string
  readonly status: string
  readonly checker: string
  readonly detail?: string
}

/**
 * 把结果渲染成模型读到的那一个文本块。
 *
 * 格式刻意做成「一行一件事」：模型容易读，人用 grep 也容易筛。
 */
export function renderOutcome(outcome: ToolOutcome): string {
  const lines: string[] = [outcome.ok ? `成功：${outcome.message}` : `失败：${outcome.message}`]
  for (const file of outcome.files ?? []) {
    const backup = file.backupId === undefined ? '未备份' : `备份 ${file.backupId}`
    lines.push(`- ${file.path}（${file.changed ? '已修改' : '未变更'}，${backup}）`)
  }
  for (const verdict of outcome.syntax ?? []) {
    lines.push(`- 语法门禁 ${verdict.path}：${verdict.status}（${verdict.checker}）`)
    if (verdict.detail !== undefined && verdict.detail !== '') {
      lines.push(indent(verdict.detail))
    }
  }
  if (outcome.next !== undefined) lines.push(`下一步：${outcome.next}`)
  return lines.join('\n')
}

/** 把多行片段缩进四格，视觉上从正文里区分出来。 */
function indent(text: string): string {
  return text.split('\n').map(line => `    ${line}`).join('\n')
}

/** 本工具包所有工具共用的输出 schema。 */
export const OUTCOME_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ok: { type: 'boolean', description: '是否成功' },
    message: { type: 'string', description: '一句话结果摘要' },
    files: {
      type: 'array',
      description: '涉及的文件',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          path: { type: 'string' },
          backupId: { type: 'string' },
          changed: { type: 'boolean' },
        },
      },
    },
    syntax: {
      type: 'array',
      description: '语法门禁结果',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          path: { type: 'string' },
          status: { type: 'string' },
          checker: { type: 'string' },
          detail: { type: 'string' },
        },
      },
    },
    next: { type: 'string', description: '失败时的可执行建议' },
  },
} as const
