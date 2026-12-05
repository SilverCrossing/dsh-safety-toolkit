/**
 * 本插件自有工具调用的追加式审计日志。
 *
 * 布局：`<根>/<YYYY-MM-DD>.jsonl`，根目录默认
 * `$DSH_HOME/logs/safety-toolkit`。`logs/<插件名>/` 这棵树和护栏插件共用，
 * 各家一个子目录，各自清理各自的。
 *
 * 刻意保留 `.jsonl` 而不叫 `.log`：内容就是「一行一个 JSON」，扩展名如实
 * 表达格式；用 `logs/<插件名>/` 通配即可同时覆盖两类日志。
 *
 * 目标（按重要性排序）：
 *  1. 事后能回答「谁在什么时候动了哪个文件、结果如何」。
 *  2. 绝不能弄挂工具调用：每次写入都是尽力而为，异常一律吞掉。
 *  3. 保持小：一次调用一行、按天滚动、单文件有硬上限。
 *
 * **刻意不记录文件内容**，只记路径、结果和简短原因。内容已经在快照里了，
 * 这里再抄一份只会让日志更大、更敏感，而对排查没有任何额外帮助。
 */
export interface AuditPolicy {
    readonly enabled: boolean;
    readonly root: string;
    readonly retentionDays: number;
    /** Stop appending once one day's file reaches this size. */
    readonly maxFileBytes: number;
}
export interface AuditEntry {
    /** Local ISO timestamp with offset, e.g. 2026-10-24T20:36:12.345+08:00 */
    readonly ts: string;
    /** Registry-assigned call id, for cross-referencing the dsh session log. */
    readonly callId?: string;
    readonly tool: string;
    readonly ok: boolean;
    /** Target paths extracted from the call arguments. */
    readonly paths: readonly string[];
    /** Snapshot id when the call produced one. */
    readonly backup?: string;
    /** Short failure reason; never file content. */
    readonly detail?: string;
}
/** Audit root — one subdirectory per plugin under the shared `logs` tree. */
export declare function auditRoot(): string;
export declare function loadAuditPolicy(env?: NodeJS.ProcessEnv): AuditPolicy;
/** Local-time ISO with offset — readable without conversion. */
export declare function localIso(date: Date): string;
/** Local date used as the file name, e.g. `2026-10-24`. */
export declare function dayOf(date: Date): string;
/** Test hooks. */
export declare function resetAuditState(): void;
/** Remove day files older than the retention window. Best effort. */
export declare function pruneAudit(policy: AuditPolicy, now?: number): Promise<number>;
/**
 * Append one entry. Never throws: a broken audit trail must not break the tool
 * call it is describing. Concurrent calls are queued, so lines keep the order
 * the calls actually happened in.
 */
export declare function appendAudit(entry: AuditEntry, policy?: AuditPolicy): Promise<void>;
/** Extract string values addressed by a contract path such as `edits[].file`. */
export declare function extractPaths(args: unknown, path: string): string[];
