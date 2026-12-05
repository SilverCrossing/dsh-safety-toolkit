/**
 * 备份保留策略：扫描、清理、容量判定。
 *
 * 优先级从强到弱（前一条否决后一条）：
 *   受保护（`.keep`） > 保护期（MIN_AGE） > 每文件份数 > 最大年龄 > 总量配额
 *
 * 几个必须记住的后果：
 *
 * - **受保护快照永不自动删除**，哪怕配额已经爆了。如果光受保护的快照就
 *   超过配额，清理会停下并返回 `overLimit`，而不是把它们删掉。
 * - **清理在写操作之前跑，且只在真正超限时才删**。否则历史会被每五分钟
 *   削一遍，用户会觉得「备份莫名其妙变少了」。
 * - **所有异常都被吞掉**：维护任务绝不能让一次编辑失败。
 * - **降级状态不做节流**：用户手动清完备份后应该立刻能继续干活，不该再等
 *   一个节流窗口。
 */
import { type BackupKind } from './layout.js';
export interface RetentionPolicy {
    /** Per-root total size cap; 0 disables the check. */
    readonly maxBytes: number;
    /** Age beyond which snapshots are removed; 0 disables the check. */
    readonly maxAgeMs: number;
    /** Snapshots younger than this are never removed automatically. */
    readonly minAgeMs: number;
    /** Snapshots kept per source file. */
    readonly keepPerFile: number;
    /** Minimum gap between prune runs while healthy. */
    readonly throttleMs: number;
    /** Free space required on the backup partition before writing. */
    readonly minFreeBytes: number;
}
export declare function loadPolicy(env?: NodeJS.ProcessEnv): RetentionPolicy;
export interface SnapshotEntry {
    readonly absolute: string;
    readonly directory: string;
    readonly name: string;
    readonly kind: BackupKind;
    readonly stamp: string;
    readonly time: number;
    readonly absent: boolean;
    readonly protected: boolean;
    readonly size: number;
}
/** Every snapshot under `root`, without stat (size is 0 until measured). */
export declare function scanSnapshots(root: string): Promise<SnapshotEntry[]>;
export interface PruneResult {
    readonly ran: boolean;
    readonly removed: number;
    readonly bytesFreed: number;
    /** Total size after pruning, or -1 when the run was skipped by the throttle. */
    readonly totalBytes: number;
    readonly protectedBytes: number;
    readonly protectedCount: number;
    readonly overLimit: boolean;
}
/** Test hook: forget the throttle window. */
export declare function resetPruneThrottle(): void;
/**
 * Enforce retention limits.
 * @param root - backup root.
 * @param policy - limits.
 * @param options.bypassThrottle - evaluate immediately (used in degraded state).
 */
export declare function prune(root: string, policy: RetentionPolicy, options?: {
    readonly bypassThrottle?: boolean;
}): Promise<PruneResult>;
export interface CapacityResult {
    readonly ok: boolean;
    readonly reason?: 'disk' | 'quota';
    readonly detail?: string;
    readonly advice?: string;
    readonly totalBytes: number;
    readonly protectedBytes: number;
}
/** Warn at most once per five minutes, so a degraded state cannot spam the log. */
export declare function warnThrottled(message: string): void;
/** Test hook: forget the warning window. */
export declare function resetWarnThrottle(): void;
/**
 * Decide whether one more snapshot of `requiredBytes` may be written.
 *
 * Runs before the write so a snapshot always exists before a file changes, and
 * never deletes anything unless a limit is actually exceeded.
 */
export declare function ensureCapacity(root: string, requiredBytes: number, policy: RetentionPolicy, options?: {
    readonly degraded?: boolean;
}): Promise<CapacityResult>;
