/**
 * `safe_rollback` — 把某个文件回滚到历史快照。
 *
 * 回滚可重复：被读到的那份快照留在磁盘上；而被这次回滚替换掉的内容会另存一份，
 * 所以「回滚」这个操作本身也能被撤销。
 */
import type { Context } from '@deepseek-ai/cordis';
export declare function safeRollbackTool(ctx: Context): import("@deepseek-ai/dsh-tools").ToolDefinition;
