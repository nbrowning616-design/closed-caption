// `node --test test/` runs this file (Node 22 resolves the directory as a module); it pulls in every suite.
'use strict';
const fs = require('fs');
const path = require('path');
for (const f of fs.readdirSync(__dirname).sort()) if (f.endsWith('.test.js')) require(path.join(__dirname, f));
