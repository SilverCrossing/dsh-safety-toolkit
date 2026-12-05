/**
 * 安全治理插件。
 *
 * 三件事，按机制从弱到强排列：
 *
 * 1. **提示词段落**：按本部署**实际存在**的 shell 写软约束（探测到 `bash`
 *    还是 `pwsh`，而不是硬编码其中一种）。
 * 2. **逐 agent 的 `tools.restrict({ deny })`**：让 `write` / `edit` 从工具表
 *    和提示词里彻底消失——模型没法「回退」到一个它从没见过的名字。
 * 3. **全局单调守卫兜底**：`ctx.tools.guard()` 拒绝运行期调用。守卫不会被
 *    后续监听器翻案；而且与作用域限制不同，它同样覆盖 subagent（子 agent
 *    不继承作用域注册）。
 *
 * shell **是刻意不做硬拦截的**：重定向写文件的方式，工具层守卫根本无法
 * 可靠识别，假装拦得住只是安全表演。
 */
import type { Context } from '@deepseek-ai/cordis';
export declare const name = "safety-governance";
export declare const inject: string[];
export declare function apply(ctx: Context): void;
