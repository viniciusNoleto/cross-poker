import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Garante que todo arquivo que fala com o banco (repositories, `db/client`, `db/schema`) ou com o Redis
// (`libs/redis`, `ioredis`) — direta ou indiretamente, via libs que fazem isso — começa com
// `import 'server-only'`, para que nenhum deles possa ser puxado para um bundle do navegador.
const root = path.resolve(__dirname, '../../..');
const SCANNED_DIRS = ['app', 'libs', 'resources', 'db', 'src'];
const IGNORED_DIRS = new Set(['node_modules', '.next', 'migrations']);

// Imports que tornam o arquivo sensível: repositories, cliente do banco, Redis e as libs do servidor
// (inclusive por import relativo entre libs, ex. `./realtimeHub`).
const SERVER_LIBS = 'redis|realtimeHub|roomExpiry|staleGames|observability|gameMetrics|telemetry|session|rateLimiter|queryClient';
const SENSITIVE_IMPORT = new RegExp(`/repositories/|(^|/)db/(client|schema)$|^ioredis$|(^|/)libs/(${SERVER_LIBS})$|^\\./(${SERVER_LIBS})$`);

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];

  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) return IGNORED_DIRS.has(entry.name) ? [] : walk(full);

    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

function importSpecifiers(source: string): string[] {
  return [...source.matchAll(/(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)]
    .map((match) => match[1] ?? match[2]);
}

const files = SCANNED_DIRS.flatMap((dir) => walk(path.join(root, dir)));

const offenders = files
  .filter((file) => {
    const source = fs.readFileSync(file, 'utf8');
    const sensitive = importSpecifiers(source).some((specifier) => SENSITIVE_IMPORT.test(specifier));

    return sensitive && !/^import 'server-only';$/m.test(source);
  })
  .map((file) => path.relative(root, file));

describe('server-only', () => {
  it('protege todo arquivo que acessa repositories, banco ou Redis', () => {
    expect(offenders).toEqual([]);
  });

  it('protege os próprios repositories, o schema e os clientes do banco e do Redis', () => {
    const repositories = files.filter((file) => file.includes(`${path.sep}repositories${path.sep}`));
    const schema = files.filter((file) => file.includes(`${path.sep}db${path.sep}schema${path.sep}`));
    const guarded = [...repositories, ...schema, path.join(root, 'db/client.ts'), path.join(root, 'libs/redis.ts')];

    expect(repositories.length).toBeGreaterThan(0);

    expect(guarded.filter((file) => !/^import 'server-only';$/m.test(fs.readFileSync(file, 'utf8'))).map((file) => path.relative(root, file))).toEqual([]);
  });
});
