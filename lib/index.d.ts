/**
 * 安全工具包的插件入口。
 *
 * 做三件事：注册 7 个工具、对外发布机器可读的工具契约、为自家工具的每次
 * 调用写一条审计记录。
 *
 * 审计监听挂在 `tools/result` 上：这是一个 **emit 型**观察点，收到的是
 * 冻结后的最终结果，因此它既改不了结果，抛异常也不会让调用失败。
 */
import { Service, type Context } from '@deepseek-ai/cordis';
import { TOOL_CONTRACT, type ToolContract } from './contract.js';
export { TOOL_CONTRACT };
export type { ToolContract, ToolContractEntry } from './contract.js';
export declare const name = "safety-toolkit";
export declare const inject: string[];
/**
 * Exposes the contract as the `safetyToolkit` service, so a guard can
 * `inject: ['safetyToolkit']` and read `.contract` without importing this
 * package. Registering is best-effort: a failure must not cost the tools.
 */
export declare class SafetyToolkitContractService extends Service {
    readonly contract: ToolContract;
    constructor(ctx: Context);
}
export declare function apply(ctx: Context): void;
