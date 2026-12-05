/**
 * `safe_write` — 替代内置 `write`。
 *
 * 绝不静默覆盖：目标已存在时默认只返回提案，除非显式传 `overwrite=true`。
 * 成功写入会留快照并过语法门禁；门禁失败则还原（原本不存在的文件会被删掉）。
 */
import type { Context } from '@deepseek-ai/cordis';
export declare function safeWriteTool(ctx: Context): import("@deepseek-ai/dsh-tools").ToolDefinition;
