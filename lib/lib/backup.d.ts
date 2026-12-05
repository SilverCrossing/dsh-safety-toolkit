/**
 * 快照存储：全局根目录下，一个源文件一个子目录。
 *
 *   <根>/<原文件名>~<工作区哈希8>~<相对路径哈希8>/
 *     source.json                      记录原文件的绝对路径
 *     20261021T190500123Z~edit.bak     改动前快照
 *     20261021T190530456Z~rollback.bak.keep  回滚撤销点（受保护）
 *
 * 三条关键语义：
 *
 * 1. **回滚不消耗快照**：读到的那份不会删，同一版本可以反复回滚。
 * 2. **回滚本身可撤销**：替换前先把当前内容存成 `rollback` 快照；
 *    如果这份撤销点写不进去，回滚照常继续并如实说明——「回滚不了」比
 *    「少一个撤销点」严重得多。
 * 3. **权限收紧**：目录 0700、文件 0600；Windows 上 chmod 是空操作，
 *    但不影响其余逻辑。
 */
import { parseStamp, type BackupKind } from './layout.js';
export { SOURCE_META } from './layout.js';
export type { BackupKind } from './layout.js';
export interface BackupRecord {
    /** Snapshot file name, safe to pass back as `backup_name`. */
    readonly id: string;
    /** Absolute path of the file this snapshot restores. */
    readonly path: string;
    /** ISO-ish timestamp derived from the file name. */
    readonly createdAt: string;
    /** False when the file did not exist before the tracked write. */
    readonly existed: boolean;
    readonly kind: BackupKind;
    /** True when the `.keep` suffix prevents automatic removal. */
    readonly protected: boolean;
    readonly size: number;
}
export interface RestoreResult {
    readonly restored?: BackupRecord;
    /** Snapshot of the content that the rollback replaced, for undoing the rollback. */
    readonly preRollback?: BackupRecord;
    /** True when the rollback removed the file (it did not exist before the edit). */
    readonly deleted: boolean;
    /** Why no undo point was written, when one was expected but skipped. */
    readonly undoSkipReason?: string;
}
export declare function exists(absolute: string): Promise<boolean>;
export declare function backupDirFor(workspace: string, absolute: string): string;
/**
 * Write one snapshot.
 * @param workspace - workspace root, used for the directory hash and metadata.
 * @param absolute - absolute path of the file being snapshotted.
 * @param previous - previous content, or null when the file did not exist.
 * @param kind - `edit` for pre-write snapshots, `rollback` for undo points.
 */
export declare function createBackup(workspace: string, absolute: string, previous: string | null, kind?: BackupKind): Promise<BackupRecord>;
/** List snapshots newest-first, optionally scoped to one file. */
export declare function listBackups(workspace: string, absolute?: string): Promise<BackupRecord[]>;
/**
 * Restore the newest (or a named) snapshot for one file.
 *
 * Snapshot kinds are considered separately: `edit` entries are the normal
 * rollback targets, `rollback` entries are undo points that must be requested
 * explicitly by name.
 */
export declare function restoreBackup(workspace: string, absolute: string, backupName?: string): Promise<RestoreResult>;
/** Add or remove the `.keep` protection suffix on one snapshot. */
export declare function setProtection(workspace: string, absolute: string, id: string, protectedFlag: boolean): Promise<BackupRecord | undefined>;
/** Remove one snapshot outright (manual cleanup). */
export declare function deleteBackup(workspace: string, absolute: string, id: string): Promise<boolean>;
export { parseStamp };
