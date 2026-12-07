import fs from 'fs';
import path from 'path';

export interface ArchTableColumn {
  name: string;
  type: string;
  isPrimary?: boolean;
  isForeign?: boolean;
  isUnique?: boolean;
}

export interface ArchDatabaseTable {
  name: string;
  source: string;
  columns: ArchTableColumn[];
  category?: string;
}

export interface ArchApiEndpoint {
  path: string;
  methods: string[];
  source: string;
  description: string;
}

export interface ArchModuleInfo {
  id: string;
  name: string;
  path: string;
  fileCount: number;
  files: string[];
}

export interface ArchServiceInfo {
  name: string;
  file: string;
  description: string;
  exports: string[];
}

export interface SystemArchitectureSnapshot {
  version: string;
  appName: string;
  builtAt: string;
  nodeEngine: string;
  stack: Array<{ name: string; version: string; kind: 'runtime' | 'dev' }>;
  modules: ArchModuleInfo[];
  directorsApps: Array<{ name: string; file: string }>;
  services: ArchServiceInfo[];
  endpoints: ArchApiEndpoint[];
  databaseTables: ArchDatabaseTable[];
  edgeConfig: {
    framework: string;
    rewrites: Array<{ source: string; destination: string }>;
    securityHeaders: Array<{ key: string; value: string }>;
  };
}

function safeReadFile(filePath: string): string {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

function listFilesRecursive(dir: string, rootDir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, rootDir));
    } else if (/\.(ts|tsx|js|jsx|sql|json)$/.test(entry.name)) {
      results.push(path.relative(rootDir, full));
    }
  }
  return results;
}

function extractSqlTables(content: string, sourceLabel: string): ArchDatabaseTable[] {
  const tables: ArchDatabaseTable[] = [];
  const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_]+)\s*\(([\s\S]*?)\)\s*;/gi;

  let match: RegExpExecArray | null;
  while ((match = tableRegex.exec(content)) !== null) {
    const tableName = match[1];
    const body = match[2];
    const columns: ArchTableColumn[] = [];

    // Strip SQL inline comments before splitting lines
    const lines = body
      .split('\n')
      .map((l) => l.replace(/--.*$/, '').trim())
      .filter(Boolean);

    for (const rawLine of lines) {
      const cleanLine = rawLine.replace(/,$/, '').trim();
      if (!cleanLine) continue;
      if (/^(PRIMARY\s+KEY|UNIQUE|CONSTRAINT|FOREIGN\s+KEY|CHECK|INDEX)/i.test(cleanLine)) {
        continue;
      }

      const colMatch = cleanLine.match(/^([a-zA-Z0-9_]+)\s+([A-Z0-9_]+(?:\([^)]*\))?(?:\s+(?:WITH|TIME\s+ZONE)+)*)(.*)$/i);
      if (colMatch) {
        const name = colMatch[1];
        const rawType = colMatch[2].replace(/\s+/g, ' ').trim().toUpperCase();
        const rest = colMatch[3] || '';
        columns.push({
          name,
          type: rawType,
          isPrimary: /PRIMARY\s+KEY/i.test(rest) || name === 'id',
          isForeign: /REFERENCES/i.test(rest),
          isUnique: /UNIQUE/i.test(rest),
        });
      }
    }

    if (tableName && columns.length > 0) {
      tables.push({
        name: tableName,
        source: sourceLabel,
        columns,
      });
    }
  }

  return tables;
}

function extractEndpointsFromServerApi(content: string, sourceLabel: string): ArchApiEndpoint[] {
  const endpoints: ArchApiEndpoint[] = [];
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const routeMatch = line.match(/pathname\s*===\s*['"]([^'"]+)['"]|pathname\.includes\(\s*['"]([^'"]+)['"]\s*\)/);
    if (!routeMatch) continue;

    const rawPath = routeMatch[1] || routeMatch[2];
    const normalizedPath = rawPath.startsWith('/api') ? rawPath : `/api${rawPath.startsWith('/') ? '' : '/'}${rawPath}`;

    // Inspect comment above and next ~130 lines for HTTP methods
    let description = 'Backend API Handler';
    for (let j = Math.max(0, i - 3); j < i; j++) {
      const commentMatch = lines[j].match(/\/\/\s*(?:\d+\.\s*)?(.+)/);
      if (commentMatch) {
        description = commentMatch[1].trim();
      }
    }

    const block = lines.slice(i, Math.min(lines.length, i + 130)).join('\n');
    const methods = new Set<string>();
    const methodMatches = block.matchAll(/req\.method\s*===\s*['"]([A-Z]+)['"]/g);
    for (const m of methodMatches) {
      methods.add(m[1]);
    }
    if (methods.size === 0) {
      methods.add('GET');
    }

    endpoints.push({
      path: normalizedPath,
      methods: Array.from(methods),
      source: sourceLabel,
      description,
    });
  }

  return endpoints;
}

function extractStandaloneApiFiles(rootDir: string): ArchApiEndpoint[] {
  const apiDir = path.join(rootDir, 'api');
  if (!fs.existsSync(apiDir)) return [];

  const endpoints: ArchApiEndpoint[] = [];
  const files = listFilesRecursive(apiDir, rootDir);

  for (const rel of files) {
    if (rel === 'api/index.ts' || rel === 'api/index.js') continue;
    const content = safeReadFile(path.join(rootDir, rel));
    if (!/export\s+default\s+/.test(content)) continue;
    const routePath = '/' + rel.replace(/\.(ts|js)$/, '');

    const methods = new Set<string>();
    if (/req\.method\s*!==\s*['"]POST['"]/.test(content)) {
      methods.add('POST');
    }
    for (const m of content.matchAll(/req\.method\s*===\s*['"]([A-Z]+)['"]/g)) {
      methods.add(m[1]);
    }
    if (methods.size === 0) methods.add('POST');

    endpoints.push({
      path: routePath,
      methods: Array.from(methods),
      source: rel,
      description: 'Serverless API Endpoint',
    });
  }

  return endpoints;
}

export function scanSystemArchitecture(rootDir = process.cwd()): SystemArchitectureSnapshot {
  const pkgRaw = safeReadFile(path.join(rootDir, 'package.json'));
  const pkg = pkgRaw ? JSON.parse(pkgRaw) : {};

  const stack: SystemArchitectureSnapshot['stack'] = [];
  for (const [name, version] of Object.entries(pkg.dependencies || {})) {
    stack.push({ name, version: String(version), kind: 'runtime' });
  }
  for (const [name, version] of Object.entries(pkg.devDependencies || {})) {
    if (['vite', 'typescript', 'tailwindcss'].includes(name)) {
      stack.push({ name, version: String(version), kind: 'dev' });
    }
  }

  // Scan src/modules/*
  const modulesDir = path.join(rootDir, 'src/modules');
  const modules: ArchModuleInfo[] = [];
  if (fs.existsSync(modulesDir)) {
    for (const entry of fs.readdirSync(modulesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const modDir = path.join(modulesDir, entry.name);
      const files = listFilesRecursive(modDir, rootDir);
      modules.push({
        id: entry.name,
        name: entry.name.charAt(0).toUpperCase() + entry.name.slice(1),
        path: `src/modules/${entry.name}`,
        fileCount: files.length,
        files: files.slice(0, 12),
      });
    }
  }

  // Scan src/modules/directors/apps/*.tsx
  const appsDir = path.join(rootDir, 'src/modules/directors/apps');
  const directorsApps: Array<{ name: string; file: string }> = [];
  if (fs.existsSync(appsDir)) {
    for (const entry of fs.readdirSync(appsDir, { withFileTypes: true })) {
      if (entry.isFile() && /\.(tsx|ts)$/.test(entry.name)) {
        const base = entry.name.replace(/\.(tsx|ts)$/, '').replace(/App$/, '');
        const formatted = base.replace(/([a-z])([A-Z])/g, '$1 $2');
        directorsApps.push({
          name: formatted,
          file: `src/modules/directors/apps/${entry.name}`,
        });
      }
    }
    directorsApps.sort((a, b) => a.name.localeCompare(b.name));
  }

  // Scan src/services/*.ts
  const servicesDir = path.join(rootDir, 'src/services');
  const services: ArchServiceInfo[] = [];
  if (fs.existsSync(servicesDir)) {
    for (const entry of fs.readdirSync(servicesDir, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.(ts|tsx)$/.test(entry.name)) continue;
      const rel = `src/services/${entry.name}`;
      const content = safeReadFile(path.join(rootDir, rel));
      const docMatch = content.match(/\/\*\*([\s\S]*?)\*\//);
      const docLines = docMatch
        ? docMatch[1]
            .split('\n')
            .map((l) => l.replace(/^\s*\*?\s?/, '').trim())
            .filter(Boolean)
        : [];
      const exportsList = Array.from(
        content.matchAll(/export\s+(?:async\s+)?(?:function|const|class)\s+([a-zA-Z0-9_]+)/g)
      ).map((m) => m[1]);

      services.push({
        name: entry.name.replace(/\.(ts|tsx)$/, ''),
        file: rel,
        description: docLines[0] || 'Enterprise Application Service',
        exports: exportsList.slice(0, 6),
      });
    }
  }

  // Scan API endpoints
  const endpointMap = new Map<string, ArchApiEndpoint>();
  const serverApiContent = safeReadFile(path.join(rootDir, 'server/api.ts'));
  const vercelApiContent = safeReadFile(path.join(rootDir, 'api/index.ts'));

  for (const ep of [
    ...extractEndpointsFromServerApi(serverApiContent, 'server/api.ts'),
    ...extractEndpointsFromServerApi(vercelApiContent, 'api/index.ts'),
    ...extractStandaloneApiFiles(rootDir),
  ]) {
    const existing = endpointMap.get(ep.path);
    if (existing) {
      const mergedMethods = Array.from(new Set([...existing.methods, ...ep.methods]));
      const mergedSource = existing.source.includes(ep.source)
        ? existing.source
        : `${existing.source}, ${ep.source}`;
      endpointMap.set(ep.path, {
        ...existing,
        methods: mergedMethods,
        source: mergedSource,
        description: existing.description === 'Backend API Handler' ? ep.description : existing.description,
      });
    } else {
      endpointMap.set(ep.path, ep);
    }
  }

  // Scan SQL table definitions across schema.sql, server/api.ts, api/index.ts, seed-database.js
  const tableMap = new Map<string, ArchDatabaseTable>();
  const sqlSources: Array<{ rel: string; content: string }> = [
    { rel: 'src/db/schema.sql', content: safeReadFile(path.join(rootDir, 'src/db/schema.sql')) },
    { rel: 'server/api.ts', content: serverApiContent },
    { rel: 'api/index.ts', content: vercelApiContent },
    { rel: 'scripts/seed-database.js', content: safeReadFile(path.join(rootDir, 'scripts/seed-database.js')) },
  ];

  for (const src of sqlSources) {
    for (const tbl of extractSqlTables(src.content, src.rel)) {
      const existing = tableMap.get(tbl.name);
      if (!existing || tbl.columns.length > existing.columns.length) {
        tableMap.set(tbl.name, {
          ...tbl,
          source: existing && !existing.source.includes(tbl.source)
            ? `${existing.source}, ${tbl.source}`
            : tbl.source,
        });
      }
    }
  }

  // Parse vercel.json edge routing & headers
  const vercelRaw = safeReadFile(path.join(rootDir, 'vercel.json'));
  const vercelJson = vercelRaw ? JSON.parse(vercelRaw) : {};
  const securityHeaders: Array<{ key: string; value: string }> = [];
  if (Array.isArray(vercelJson.headers)) {
    for (const rule of vercelJson.headers) {
      if (Array.isArray(rule.headers)) {
        for (const h of rule.headers) {
          securityHeaders.push({ key: h.key, value: h.value });
        }
      }
    }
  }

  return {
    version: pkg.version || '1.0.0',
    appName: pkg.name || 'zynocs-app',
    builtAt: new Date().toISOString(),
    nodeEngine: pkg.engines?.node || process.version,
    stack,
    modules,
    directorsApps,
    services,
    endpoints: Array.from(endpointMap.values()),
    databaseTables: Array.from(tableMap.values()),
    edgeConfig: {
      framework: vercelJson.framework || 'vite',
      rewrites: Array.isArray(vercelJson.rewrites) ? vercelJson.rewrites : [],
      securityHeaders,
    },
  };
}
