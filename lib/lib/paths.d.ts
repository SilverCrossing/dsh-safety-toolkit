/**
 * 工作区边界强制。
 *
 * 工具碰到的每一个路径，都先相对 **agent 工作目录**解析，越界即拒绝。
 * 符号链接会被解析到「最深的已存在祖先」，所以工作区里埋一个软链接，
 * 也不能把写入偷运到外面去。
 */
/** 路径越界时抛出；携带原始输入与判定用到的根目录，便于排查。 */
export declare class WorkspaceBoundaryError extends Error {
    readonly target: string;
    readonly root: string;
    constructor(target: string, root: string);
}
/**
 * 判断 `absolute` 是根本身，还是位于其下。
 *
 * 用 `relative` 而不是字符串前缀比较：前者能正确处理 `..`、重复分隔符，
 * 也不会把 `C:\work2` 误判成在 `C:\work` 里面。
 */
export declare function isInside(root: string, absolute: string): boolean;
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
export declare function resolveInsideWorkspace(root: string, target: string): Promise<string>;
