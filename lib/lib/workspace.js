/**
 * 解析一次执行所属的工作区。
 *
 * 工作目录**只能来自执行上下文**（这次调用代表哪个 agent），绝不从工具参数里读：
 * 一旦允许调用方传入根目录，模型就能自己重定义边界，边界就形同虚设。
 */
/**
 * 取本次执行的工作目录。
 *
 * 优先级：agent 的会话 cwd → 部署默认目录 → 进程 cwd（最后兜底）。
 *
 * @param ctx - 注入了 `workingDirectory` 服务的插件上下文
 * @param exec - 带调用方 agent 与取消信号的执行身份
 */
export async function workspaceOf(ctx, exec) {
    const services = ctx;
    const agent = exec.agent;
    if (agent !== undefined) {
        return await services.workingDirectory.ensure(agent, exec.signal);
    }
    const fallback = services.workingDirectory.defaultDirectory;
    if (typeof fallback === 'string' && fallback !== '')
        return fallback;
    return process.cwd();
}
