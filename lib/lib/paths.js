/**
 * 工作区边界强制。
 *
 * 工具碰到的每一个路径，都先相对 **agent 工作目录**解析，越界即拒绝。
 * 符号链接会被解析到「最深的已存在祖先」，所以工作区里埋一个软链接，
 * 也不能把写入偷运到外面去。
 */
import { realpath } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
/** 路径越界时抛出；携带原始输入与判定用到的根目录，便于排查。 */
export class WorkspaceBoundaryError extends Error {
    target;
    root;
    constructor(target, root) {
        super(`路径越界：${target} 解析后位于工作区 ${root} 之外，已拒绝本次操作`);
        this.target = target;
        this.root = root;
        this.name = 'WorkspaceBoundaryError';
    }
}
/**
 * 判断 `absolute` 是根本身，还是位于其下。
 *
 * 用 `relative` 而不是字符串前缀比较：前者能正确处理 `..`、重复分隔符，
 * 也不会把 `C:\work2` 误判成在 `C:\work` 里面。
 */
export function isInside(root, absolute) {
    const rel = relative(root, absolute);
    return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}
/** 找到 `absolute` 在磁盘上真实存在的最深祖先（用于解软链接）。 */
async function deepestExisting(absolute) {
    let current = absolute;
    for (;;) {
        try {
            await realpath(current);
            return current;
        }
        catch {
            const parent = dirname(current);
            if (parent === current)
                return current;
            current = parent;
        }
    }
}
/**
 * 把调用方给的路径解析成「工作区内的绝对路径」。
 *
 * 顺序很重要：先解析符号链接，再判断是否越界——否则一个指向 `C:\Windows`
 * 的链接就能绕过检查。
 *
 * @param root - 工作区绝对路径
 * @param target - 绝对路径，或相对工作区的路径
 * @returns 解析后的绝对路径，保证在 `root` 之内
 * @throws WorkspaceBoundaryError 解析后越界时
 */
export async function resolveInsideWorkspace(root, target) {
    const realRoot = await realpath(root).catch(() => resolve(root));
    const absolute = isAbsolute(target) ? resolve(target) : resolve(realRoot, target);
    if (!isInside(realRoot, absolute))
        throw new WorkspaceBoundaryError(target, realRoot);
    // 目标可能还不存在（新建文件），所以要沿父目录往上找「最深的已存在节点」
    // 先把那一段的软链接解掉，再把剩余的不存在部分拼回去。
    const existing = await deepestExisting(absolute);
    const realExisting = await realpath(existing).catch(() => existing);
    if (!isInside(realRoot, realExisting))
        throw new WorkspaceBoundaryError(target, realRoot);
    const tail = relative(existing, absolute);
    return tail === '' ? realExisting : resolve(realExisting, tail);
}
