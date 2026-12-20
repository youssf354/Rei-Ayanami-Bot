return (async () => {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');

  const IGNORE_DIRS = new Set(['node_modules', '.git', 'sessions', 'data', 'tmp', 'image', 'videos']);
  const EXTS = new Set(['.js', '.mjs', '.cjs', '.json']);
  const PATTERN = /better-sqlite3|\.pragma\s*\(|\.transaction\s*\(/;

  const hits = [];

  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (EXTS.has(path.extname(entry.name))) {
        const content = await fs.readFile(fullPath, 'utf8').catch(() => '');
        const lines = content.split('\n');
        lines.forEach((line, i) => {
          if (PATTERN.test(line)) {
            hits.push({
              file: path.relative(process.cwd(), fullPath),
              line: i + 1,
              code: line.trim().slice(0, 120)
            });
          }
        });
      }
    }
  }

  await walk(process.cwd());
  return { clean: hits.length === 0, totalMatches: hits.length, hits };
})()
