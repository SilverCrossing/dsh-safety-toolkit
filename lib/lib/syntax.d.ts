/**
 * 尽力而为的语法门禁。
 *
 * 两条规则让它值得信任：
 *  1. 返回 ok **永远意味着检查器真的跑过并且通过**，不是「没检查也算过」。
 *  2. 「检查器不可用」绝不能被报成「语法错误」——Windows 上的 `python3`
 *     常常是应用执行别名占位符，真解释器缺失时退出码是 9009；把它当语法
 *     错误处理，会导致每一次合法写入都被回滚。
 */
/** ok = 通过；error = 明确的语法问题；skipped = 没跑或跑不了 */
export type SyntaxStatus = 'ok' | 'error' | 'skipped';
export interface SyntaxResult {
    readonly status: SyntaxStatus;
    /** 由扩展名推断出的语言标识 */
    readonly language: string;
    /** status 为 error 时，检查器输出的末尾几行 */
    readonly detail?: string;
    /** 得出结论的检查器，或没跑的原因 */
    readonly checker: string;
}
/** 按扩展名判语言；未知返回 'unknown'。 */
export declare function detectLanguage(filePath: string): string;
/** 测试用：清空解释器探测缓存。 */
export declare function resetPythonProbe(): void;
/**
 * 对单个文件运行可用的语法检查器。
 * @param cwd - 检查器进程的工作目录
 * @param filePath - 要检查的文件绝对路径
 */
export declare function checkSyntax(cwd: string, filePath: string): Promise<SyntaxResult>;
