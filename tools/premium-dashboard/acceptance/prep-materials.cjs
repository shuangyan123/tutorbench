// Writes synthetic acceptance materials (config + tape, two replay tutors) into a new folder inside the checkout.
// Run from the checkout: node prep-materials.cjs <new folder>
const fs = require('fs'), path = require('path');
const dir = path.resolve(process.argv[2]);
if (fs.existsSync(dir)) throw new Error('already exists: ' + dir);
fs.mkdirSync(dir, { recursive: true });
const c = JSON.parse(fs.readFileSync('examples/premium/config.json', 'utf8'));
Object.assign(c, { batchId: 'acceptance-base', purpose: 'Observatory Windows acceptance (synthetic)', repeats: 12, budgetUsd: 2, reserveUsd: 0.05 });
c.tutors.push(Object.assign({}, c.tutors[0], { id: 'tiles-b', requestedModel: 'tiles-b', pinnedVersion: 'tiles-b-v1', label: 'Synthetic tutor B' }));
const t = JSON.parse(fs.readFileSync('examples/premium/tape.json', 'utf8'));
for (const l of ['en', 'zh-CN']) { const a = Object.assign({}, t['synthetic-tiles/' + l + '/tiles']); a['tiles-b'] = a.tiles; delete a.tiles; t['synthetic-tiles/' + l + '/tiles-b'] = a; }
fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(c, null, 2) + '\n');
fs.writeFileSync(path.join(dir, 'tape.json'), JSON.stringify(t, null, 2) + '\n');
console.log('materials in', dir);
