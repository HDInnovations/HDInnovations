// The benchmark results in src/data/benchmarks.json, which unit3d-benchmarks' summarize.py writes:
// for each of announce, API and RSS, the same server measured as UNIT3D alone, with Tuner, with the
// add-on, and with both, and that server's specs and settings in each setup.

import data from '../data/benchmarks.json';

export type Kind = 'announce' | 'api' | 'rss';
export type SetupId = 'php-default' | 'php-tuner' | 'rust-default' | 'rust-tuner';

/** A value sampled once a second through a run: its average and its highest. */
export interface Stat {
    avg: number;
    peak: number;
}

/** What every run records about the server and its services. */
interface Measured {
    cpu_cores: number;
    cpu_by_service: Record<string, number>;
    memory_mb: Record<string, number>;
    system?: Record<string, Stat>;
    services?: Record<string, { cpu_cores: Stat; memory_mb: Stat }>;
    disk?: string;
}

export interface Peak extends Measured {
    rate: number;
    rate_runs?: number[];
    latency_ms?: Record<string, number>;
    p50_ms: number;
    p99_ms: number;
    failed_pct: number;
    queue_peak: number;
    queue_drain_s: number;
    queue_not_caught_up: number;
}

export interface Max extends Measured {
    rate: number;
    rate_runs: number[];
    failed_pct: number;
}

export interface Setup {
    id: SetupId;
    label: string;
    tuner: boolean;
    addon: boolean;
    /** At the same fixed rate for every setup. */
    peak?: Peak;
    /** Flat out. */
    max?: Max;
    /** CPU cores busy flat out, counting only what serves this kind of request. */
    cpu: number;
    /** Memory flat out: MySQL's, which is mostly its cache, and everything else's. */
    mysqlMb: number;
    otherMb: number;
    cpuByService: [string, number][];
    memoryByService: [string, number][];
}

export interface Benchmark {
    kind: Kind;
    title: string;
    addonTitle: string;
    /** The fixed rate every setup was given, a second. */
    peakRate: number;
    setups: Setup[];
}

/** The server as specs.sh found it at the start of a setup. */
export interface Specs {
    setup: SetupId;
    at: string;
    hardware: {
        cpu: string;
        cores: number;
        memory_mb: number;
        swap_mb: number;
        disk: string;
        disk_gb: number;
        disk_rotational: number;
        virtualization: string;
    };
    software: Record<string, string>;
    products: Record<string, string>;
    settings: {
        mysql: Record<string, number>;
        php_fpm: { pm: string; max_children: number };
        redis: { maxmemory_mb: number; maxmemory_policy: string };
        queue_workers: number;
    };
}

export const ORDER: SetupId[] = ['php-default', 'php-tuner', 'rust-default', 'rust-tuner'];
const ADDONS = ['unit3d-announce', 'unit3d-api', 'unit3d-rss'];

/** The add-ons run side by side on the server: each kind counts only its own. */
const counts = (kind: Kind, service: string) => !ADDONS.includes(service) || service === `unit3d-${kind}`;

const SERVICE_NAMES: Record<string, string> = {
    'php-fpm': 'PHP',
    mysql: 'MySQL',
    'redis-server': 'Redis',
    nginx: 'nginx',
    meilisearch: 'Meilisearch',
    'unit3d-queue': 'Queue workers',
    'unit3d-announce': 'Announce add-on',
    'unit3d-api': 'API add-on',
    'unit3d-rss': 'RSS add-on',
};

export const serviceName = (service: string) => SERVICE_NAMES[service] ?? service;

function setup(kind: Kind, id: SetupId, raw: any): Setup {
    const max: Max | undefined = raw.max;
    const cpuByService = Object.entries(max?.cpu_by_service ?? {})
        .filter(([s]) => counts(kind, s))
        .sort((a, b) => b[1] - a[1]);
    const memoryByService = Object.entries(max?.memory_mb ?? {})
        .filter(([s]) => counts(kind, s))
        .sort((a, b) => b[1] - a[1]);
    const mysqlMb = max?.memory_mb.mysql ?? 0;
    return {
        id,
        label: raw.label,
        tuner: id.endsWith('tuner'),
        addon: id.startsWith('rust'),
        peak: raw.peak,
        max,
        cpu: cpuByService.reduce((sum, [, v]) => sum + v, 0),
        mysqlMb,
        otherMb: memoryByService.reduce((sum, [s, v]) => (s === 'mysql' ? sum : sum + v), 0),
        cpuByService,
        memoryByService,
    };
}

export const benchmarks: Benchmark[] = Object.entries((data as any).kinds).map(([kind, raw]: [string, any]) => ({
    kind: kind as Kind,
    title: raw.title,
    addonTitle: raw.addon,
    peakRate: raw.peak,
    setups: ORDER.filter((id) => raw.setups[id]).map((id) => setup(kind as Kind, id, raw.setups[id])),
}));

export const benchmark = (kind: string) => benchmarks.find((b) => b.kind === kind);

/** Each setup's server, in setup order. */
export const specs: Specs[] = ORDER.flatMap((id) => ((data as any).specs?.[id] ? [(data as any).specs[id]] : []));

/** The rows the runs were measured on, counted once they were done. */
export const rows: Record<'users' | 'torrents' | 'peers' | 'peers_active' | 'history' | 'files' | 'apikeys' | 'rss', number> | undefined =
    (data as any).data;

/** A setup's name on a kind's chart: the add-on named for that kind. */
export function setupName(b: Benchmark, s: Setup): string {
    const base = s.addon ? b.addonTitle : 'UNIT3D';
    return s.tuner ? `${base} + Tuner` : s.addon ? base : 'UNIT3D alone';
}

const number = new Intl.NumberFormat('en-US');

export const count = (n: number) => number.format(Math.round(n));

export function ms(n: number): string {
    if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)} s`;
    if (n >= 100) return `${Math.round(n)} ms`;
    return `${n.toFixed(1)} ms`;
}

export function memory(mb: number): string {
    return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}

export const cores = (n: number) => n.toFixed(1);

