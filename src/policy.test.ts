import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

const sourceRoot = new URL('.', import.meta.url);

async function sourceFiles(directory: URL): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const entryUrl = new URL(entry.name, directory);
    if (entry.isDirectory()) files.push(...await sourceFiles(new URL(`${entry.name}/`, directory)));
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) files.push(entryUrl.pathname);
  }
  return files;
}

test('production source does not contain an adb or child-process escape hatch', async () => {
  const files = await sourceFiles(sourceRoot);
  for (const file of files) {
    const contents = await readFile(file, 'utf8');
    assert.doesNotMatch(contents, /node:child_process|\badb\b/i, join('source policy', file));
  }
});
