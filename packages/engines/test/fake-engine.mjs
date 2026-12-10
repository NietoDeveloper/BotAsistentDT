// Motor falso para probar el cliente: node fake-engine.mjs <modo> [archivo-marca]
import { existsSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const [, , mode, marker] = process.argv;
const first = marker ? !existsSync(marker) : true;
if (marker && first) writeFileSync(marker, '1');

const summary = { count: 3, min: 1, max: 3, mean: 2, stddev: 1, median: 2 };
const reply = (id, result) => process.stdout.write(JSON.stringify({ v: 1, id, ok: true, result }) + '\n');

if (mode === 'oversize') process.stdout.write('x'.repeat(5 * 1024 * 1024));

createInterface({ input: process.stdin }).on('line', (line) => {
  const req = JSON.parse(line);
  switch (mode) {
    case 'ok': return reply(req.id, summary);
    case 'hang': return;
    case 'hang-first': return first ? undefined : reply(req.id, summary);
    case 'crash-first': return first ? process.exit(3) : reply(req.id, summary);
    case 'garbage': return process.stdout.write('esto no es json\n');
    case 'badresult': return reply(req.id, { count: 3, mean: 'NaN' });
    case 'client-error': return process.stdout.write(JSON.stringify({ v: 1, id: req.id, ok: false, error: { code: 'bad_request', message: 'x' } }) + '\n');
    case 'late-id': return reply('otro-id', summary);
    default: return;
  }
});
