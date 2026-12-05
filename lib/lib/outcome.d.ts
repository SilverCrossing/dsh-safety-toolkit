/** 统一的结果形状：结构化、可 grep、对「发生了什么」说得明白。 */
/** 所有工具共用的返回结构。 */
export interface ToolOutcome {
    /** 请求的改动是否已生效并保留下来 */
    readonly ok: boolean;
    /** 一句话的人类可读摘要 */
    readonly message: string;
    /** 涉及的文件；写过快照时带备份 id */
    readonly files?: readonly FileOutcome[];
    /** 落盘前收集的语法门禁结论 */
    readonly syntax?: readonly SyntaxVerdict[];
    /** 失败时给出可执行的下一步 */
    readonly next?: string;
}
/** 单个文件的处理结果。 */
export interface FileOutcome {
    readonly path: string;
    readonly backupId?: string;
    readonly changed: boolean;
}
/** 一次语法门禁的结论。 */
export interface SyntaxVerdict {
    readonly path: string;
    readonly status: string;
    readonly checker: string;
    readonly detail?: string;
}
/**
 * 把结果渲染成模型读到的那一个文本块。
 *
 * 格式刻意做成「一行一件事」：模型容易读，人用 grep 也容易筛。
 */
export declare function renderOutcome(outcome: ToolOutcome): string;
/** 本工具包所有工具共用的输出 schema。 */
export declare const OUTCOME_SCHEMA: {
    readonly type: "object";
    readonly additionalProperties: false;
    readonly properties: {
        readonly ok: {
            readonly type: "boolean";
            readonly description: "是否成功";
        };
        readonly message: {
            readonly type: "string";
            readonly description: "一句话结果摘要";
        };
        readonly files: {
            readonly type: "array";
            readonly description: "涉及的文件";
            readonly items: {
                readonly type: "object";
                readonly additionalProperties: false;
                readonly properties: {
                    readonly path: {
                        readonly type: "string";
                    };
                    readonly backupId: {
                        readonly type: "string";
                    };
                    readonly changed: {
                        readonly type: "boolean";
                    };
                };
            };
        };
        readonly syntax: {
            readonly type: "array";
            readonly description: "语法门禁结果";
            readonly items: {
                readonly type: "object";
                readonly additionalProperties: false;
                readonly properties: {
                    readonly path: {
                        readonly type: "string";
                    };
                    readonly status: {
                        readonly type: "string";
                    };
                    readonly checker: {
                        readonly type: "string";
                    };
                    readonly detail: {
                        readonly type: "string";
                    };
                };
            };
        };
        readonly next: {
            readonly type: "string";
            readonly description: "失败时的可执行建议";
        };
    };
};
