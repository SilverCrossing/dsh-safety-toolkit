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
/** 一次子进程执行的缓冲结果。 */
export interface ProcessResult {
    readonly code: number | null;
    readonly signal: NodeJS.Signals | null;
    readonly stdout: string;
    readonly stderr: string;
    readonly timedOut: boolean;
}
export interface ProcessOptions {
    readonly cwd: string;
    readonly timeoutMs?: number;
    /** 写入子进程 stdin 的内容 */
    readonly input?: string;
    /** stdout/stderr 各自的最大保留字节，超出截断 */
    readonly maxOutput?: number;
}
/** 测试用：清空解析缓存。 */
export declare function resetExecutableCache(): void;
/**
 * 只按 `PATH` 把命令解析成绝对路径。
 *
 * 刻意不查工作目录，也刻意不做「解析失败就用裸名字」的兜底：
 * 解析不出来就报 127，而不是让操作系统去我们没打算的地方搜索。
 */
export declare function resolveExecutable(command: string): Promise<string | undefined>;
/**
 * 执行一条命令并收集输出（不经过 shell，因此没有命令拼接注入面）。
 *
 * @param command - 命令名（按 PATH 解析）或绝对路径
 * @param args - 参数数组，原样传给子进程
 * @returns 缓冲结果；命令解析不到时 code 为 127
 */
export declare function runProcess(command: string, args: readonly string[], options: ProcessOptions): Promise<ProcessResult>;
