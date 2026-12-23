/* npm run pack-private
   Prints content/private/projects.private.json as one base64 line for the
   PRIVATE_PROJECTS_B64 environment variable. Use it when your host builds from
   git, where the git-ignored content/private/ folder does not exist. */
'use strict';

const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'content', 'private', 'projects.private.json');
let text;
try { text = fs.readFileSync(file, 'utf8'); } catch (e) { console.error('Missing ' + path.relative(process.cwd(), file)); process.exit(1); }
try { JSON.parse(text); } catch (e) { console.error('That file is not valid JSON: ' + e.message); process.exit(1); }
console.log('PRIVATE_PROJECTS_B64=' + Buffer.from(JSON.stringify(JSON.parse(text))).toString('base64'));
