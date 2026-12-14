import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export async function websites({ sites = [], run = 'billworld', browse = false } = {}) {
  const root = process.env.VIBESTACK_EMULATORS_DIR;
  if (!root || !isAbsolute(root)) throw new Error('Set VIBESTACK_EMULATORS_DIR to the absolute path of a trusted vibestack-emulators checkout.');
  const { websiteCommand } = await import(pathToFileURL(join(root, 'qa/consumer.mjs')).href);
  return websiteCommand({ sites: sites.length ? sites : ['chase', 'gmail', 'google', 'spotify'], run, browse });
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { run: { type: 'string' }, browse: { type: 'boolean' }, json: { type: 'boolean' } },
  });
  try {
    const { lines, data } = await websites({ sites: positionals, run: values.run, browse: values.browse });
    process.stdout.write((values.json ? JSON.stringify(data) : lines.join('\n')) + '\n');
  } catch (error) {
    if (values.json) process.stdout.write(JSON.stringify({ ok: false, error: error.message }) + '\n');
    else process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
