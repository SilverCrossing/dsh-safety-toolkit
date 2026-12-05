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
export const TOOL_CONTRACT = {
    contractVersion: 1,
    plugin: 'dsh-safety-toolkit',
    replacedTools: ['write', 'edit'],
    tools: [
        { name: 'safe_edit', pathArgs: ['filepath'], mutating: true, replaces: 'edit' },
        { name: 'safe_write', pathArgs: ['filepath'], mutating: true, replaces: 'write' },
        { name: 'multi_edit', pathArgs: ['edits[].file'], mutating: true },
        { name: 'safe_rollback', pathArgs: ['filepath'], mutating: true },
        { name: 'safe_backups', pathArgs: ['filepath'], mutating: false, note: '只读查询；pin/unpin 只改快照文件名的保护后缀' },
        { name: 'syntax_check', pathArgs: ['filepath'], mutating: false, note: '只读检查' },
        { name: 'test_runner', pathArgs: [], mutating: true, note: '无路径参数；会执行项目测试代码' },
    ],
};
