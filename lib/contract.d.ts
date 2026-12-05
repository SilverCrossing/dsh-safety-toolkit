/**
 * 机器可读的工具契约。
 *
 * 任何「按工具名判断这是不是写操作」的护栏，都需要知道三件事：本包提供了
 * 哪些工具名、替换掉了哪些原生工具名、每个工具的路径参数叫什么。把这些
 * 固化成数据，胜过让每个护栏作者再手抄一遍名单。
 *
 * 两种消费方式：
 *   - `import { TOOL_CONTRACT } from 'dsh-safety-toolkit/contract'`
 *   - 注入 `safetyToolkit` 服务后读 `.contract`
 */
export interface ToolContractEntry {
    /** Model-facing tool name. */
    readonly name: string;
    /**
     * Argument fields that carry a filesystem target, in dotted/bracket form
     * (for example `edits[].file`). Empty when the tool takes no path.
     */
    readonly pathArgs: readonly string[];
    /** True when the call can change files or run project code. */
    readonly mutating: boolean;
    /** Built-in tool this one replaces, when it is a replacement. */
    readonly replaces?: string;
    /** Why a guard may skip this tool, when it is safe to skip. */
    readonly note?: string;
}
export interface ToolContract {
    /** Format version of this contract. Bump only on breaking shape changes. */
    readonly contractVersion: 1;
    readonly plugin: string;
    /** Built-in tool names this package removes from the tool list. */
    readonly replacedTools: readonly string[];
    readonly tools: readonly ToolContractEntry[];
}
export declare const TOOL_CONTRACT: ToolContract;
