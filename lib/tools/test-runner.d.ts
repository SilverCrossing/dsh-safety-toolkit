/**
 * `test_runner` — 把原始测试输出变成带计数的结论。
 *
 * 只有本包确实能解析的框架才给结构化计数；其余照样执行，但如实返回原始
 * 输出，而不是编一个数字出来。
 */
import type { Context } from '@deepseek-ai/cordis';
export declare function testRunnerTool(ctx: Context): import("@deepseek-ai/dsh-tools").ToolDefinition;
