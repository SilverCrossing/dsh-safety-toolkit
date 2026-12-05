/**
 * 本插件自有工具调用的追加式审计日志。
 *
 * 布局：`<根>/<YYYY-MM-DD>.jsonl`，根目录默认
 * `$DSH_HOME/logs/safety-toolkit`。`logs/<插件名>/` 这棵树和护栏插件共用，
 * 各家一个子目录，各自清理各自的。
 *
 * 刻意保留 `.jsonl` 而不叫 `.log`：内容就是「一行一个 JSON」，扩展名如实
 * 表达格式；用 `logs/<插件名>/` 通配即可同时覆盖两类日志。
 *
 * 目标（按重要性排序）：
 *  1. 事后能回答「谁在什么时候动了哪个文件、结果如何」。
 *  2. 绝不能弄挂工具调用：每次写入都是尽力而为，异常一律吞掉。
 *  3. 保持小：一次调用一行、按天滚动、单文件有硬上限。
 *
 * **刻意不记录文件内容**，只记路径、结果和简短原因。内容已经在快照里了，
 * 这里再抄一份只会让日志更大、更敏感，而对排查没有任何额外帮助。
 */
import { appendFile, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
const DAY_MS = 24 * 60 * 60 * 1000;
function positiveInt(raw, fallback) {
    if (raw === undefined || raw.trim() === '')
        return fallback;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : fallback;
}
/** Audit root — one subdirectory per plugin under the shared `logs` tree. */
export function auditRoot() {
    const override = (process.env.DSH_SAFETY_LOG_DIR ?? process.env.DSH_SAFETY_AUDIT_DIR)?.trim();
    if (override !== undefined && override !== '') {
        return override.startsWith('~')
            ? join(homedir(), override.slice(1))
            : override;
    }
    const home = process.env.DSH_HOME?.trim();
    const base = home !== undefined && home !== '' ? home : join(homedir(), '.dsh');
    return join(base, 'logs', 'safety-toolkit');
}
export function loadAuditPolicy(env = process.env) {
    // `DSH_SAFETY_LOG*` matches the guard plugins' naming; the older
    // `DSH_SAFETY_AUDIT*` names stay supported so existing patches keep working.
    const disabled = (env.DSH_SAFETY_LOG ?? env.DSH_SAFETY_AUDIT ?? '').trim().toLowerCase();
    return {
        enabled: disabled !== 'off' && disabled !== '0' && disabled !== 'false',
        root: auditRoot(),
        retentionDays: positiveInt(env.DSH_SAFETY_LOG_DAYS ?? env.DSH_SAFETY_AUDIT_DAYS, 7),
        maxFileBytes: positiveInt(env.DSH_SAFETY_LOG_MAX_MB ?? env.DSH_SAFETY_AUDIT_MAX_MB, 10) * 1024 * 1024,
    };
}
function pad(value, width = 2) {
    return String(value).padStart(width, '0');
}
/** Local-time ISO with offset — readable without conversion. */
export function localIso(date) {
    const offsetMinutes = -date.getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absolute = Math.abs(offsetMinutes);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
        + `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
        + `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
}
/** Local date used as the file name, e.g. `2026-10-24`. */
export function dayOf(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
const LOG_NAME = /^(\d{4})-(\d{2})-(\d{2})\.jsonl$/;
let lastWarnAt = 0;
let lastPruneAt = 0;
/** Serialises appends so lines land in causal order, not completion order. */
let writeChain = Promise.resolve();
const WARN_INTERVAL_MS = 5 * 60 * 1000;
/**
 * Prune cadence. Files rotate daily, so hourly sweeping buys nothing: six hours
 * keeps a deleted day's data around for at most a few extra hours, which costs
 * a few hundred KB at most.
 */
const PRUNE_INTERVAL_MS = 6 * 60 * 60 * 1000;
function warnOnce(message) {
    if (Date.now() - lastWarnAt < WARN_INTERVAL_MS)
        return;
    lastWarnAt = Date.now();
    console.warn(`[safety-toolkit] ${message}`);
}
/** Test hooks. */
export function resetAuditState() {
    lastWarnAt = 0;
    lastPruneAt = 0;
    writeChain = Promise.resolve();
}
/** Remove day files older than the retention window. Best effort. */
export async function pruneAudit(policy, now = Date.now()) {
    if (policy.retentionDays <= 0)
        return 0;
    let removed = 0;
    try {
        const entries = await readdir(policy.root, { withFileTypes: true });
        for (const entry of entries) {
            if (!entry.isFile())
                continue;
            const match = LOG_NAME.exec(entry.name);
            if (match === null)
                continue;
            const dayStart = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime();
            if (Number.isNaN(dayStart))
                continue;
            // Keep the whole day the cutoff falls in, so "7 days" means 7 complete days.
            if (now - dayStart > policy.retentionDays * DAY_MS + DAY_MS) {
                await rm(join(policy.root, entry.name), { force: true }).catch(() => { });
                removed += 1;
            }
        }
    }
    catch {
        // Missing root or unreadable directory: nothing to prune.
    }
    return removed;
}
/**
 * Append one entry. Never throws: a broken audit trail must not break the tool
 * call it is describing. Concurrent calls are queued, so lines keep the order
 * the calls actually happened in.
 */
export function appendAudit(entry, policy = loadAuditPolicy()) {
    writeChain = writeChain.then(() => writeEntry(entry, policy)).catch(() => { });
    return writeChain;
}
async function writeEntry(entry, policy) {
    if (!policy.enabled)
        return;
    const now = new Date();
    const file = join(policy.root, `${dayOf(now)}.jsonl`);
    try {
        await mkdir(policy.root, { recursive: true, mode: 0o700 });
        const size = await stat(file).then(info => info.size).catch(() => 0);
        if (size >= policy.maxFileBytes) {
            warnOnce(`审计日志 ${file} 已达上限 ${policy.maxFileBytes} 字节，今日后续操作不再记录`);
            return;
        }
        await appendFile(file, `${JSON.stringify(entry)}\n`, { encoding: 'utf8', mode: 0o600 });
    }
    catch (error) {
        warnOnce(`审计日志写入失败（不影响本次操作）：${error.message}`);
        return;
    }
    // Hourly, not per write: pruning is maintenance, not part of the hot path.
    if (Date.now() - lastPruneAt > PRUNE_INTERVAL_MS) {
        lastPruneAt = Date.now();
        void pruneAudit(policy).catch(() => { });
    }
}
/** Extract string values addressed by a contract path such as `edits[].file`. */
export function extractPaths(args, path) {
    let current = [args];
    for (const segment of path.split('.')) {
        const isArray = segment.endsWith('[]');
        const key = isArray ? segment.slice(0, -2) : segment;
        const next = [];
        for (const item of current) {
            if (item === null || typeof item !== 'object')
                continue;
            const value = item[key];
            if (isArray) {
                if (Array.isArray(value))
                    next.push(...value);
            }
            else {
                next.push(value);
            }
        }
        current = next;
    }
    return current.filter((value) => typeof value === 'string' && value !== '');
}
