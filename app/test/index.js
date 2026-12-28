// node 26 runs `node --test test/` by loading the folder as a module, so this file is what it loads.
const { readdirSync } = require('node:fs');
for (const f of readdirSync(__dirname)) if (f.endsWith('.test.mjs')) import('./' + f);
