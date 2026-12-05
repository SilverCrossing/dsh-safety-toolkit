/**
 * 备份布局：纯路径与命名规则，不访问文件系统。
 *
 * 根目录：  `DSH_SAFETY_BACKUP_DIR` 或 `<DSH_HOME|~/.dsh>/safety-backups`
 * 子目录：  `<原文件名>~<工作区哈希8>~<相对路径哈希8>`，一个源文件一个目录
 * 文件名：  `<时间戳>~<类型>[-absent].bak[.keep]`
 *
 * 两个哈希的作用：在同一个共享根目录下，把不同工作区、不同目录里的同名文件
 * 区分开；保留原文件名则是为了让人能直接看懂这棵树。
 */
/** 快照类型：edit = 改动前快照；rollback = 回滚撤销点 */
export type BackupKind = 'edit' | 'rollback';
/** 每个文件目录里记录原路径的元数据文件。 */
export declare const SOURCE_META = "source.json";
/** 剔除会破坏 `~` 分隔或宿主文件系统的字符，并限制长度。 */
export declare function sanitizeBasename(name: string): string;
/**
 * 全局备份根。
 *
 * 相对路径一律按用户主目录解析，**绝不按进程 cwd**：同一份配置无论在哪个
 * 目录启动 dsh，都必须指向同一个地方。
 */
export declare function backupRoot(): string;
/** 单个源文件对应的快照目录名。 */
export declare function fileDirectoryName(workspace: string, absolute: string): string;
/** 生成一个「按字典序排序即按时间排序」的时间戳。 */
export declare function stampOf(date: Date): string;
/** 从时间戳解出毫秒；格式不合法时返回 undefined。 */
export declare function parseStamp(stamp: string): number | undefined;
/** 解析后的快照文件名信息。 */
export interface ParsedSnapshotName {
    /** 时间戳片段，原样保留用于排序与回填文件名 */
    readonly stamp: string;
    readonly kind: BackupKind;
    /** 改动前该文件是否存在（true 表示「原本不存在」） */
    readonly absent: boolean;
    /** 是否带 `.keep` 保护后缀 */
    readonly protected: boolean;
    /** 毫秒时间，用于比较与淘汰 */
    readonly time: number;
}
/** 由各字段拼出快照文件名。 */
export declare function buildSnapshotName(stamp: string, kind: BackupKind, absent: boolean, protectedFlag: boolean): string;
/** 解析快照文件名；不是快照则返回 undefined。 */
export declare function parseSnapshotName(name: string): ParsedSnapshotName | undefined;
/** 给快照文件名加上或去掉 `.keep` 保护后缀。 */
export declare function withProtection(name: string, protectedFlag: boolean): string;
