/* npm run hash-password
   Asks for the password with hidden input (twice) and prints a salted scrypt hash
   for PROTECTED_PASSWORD_HASH, plus a fresh random SESSION_SECRET.
   The password itself is never printed or stored. */
'use strict';

const crypto = require('crypto');

function askHidden(prompt) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let pw = '';
    const onData = (chunk) => {
      for (const c of chunk) {
        if (c === '\r' || c === '\n') { done(); return; }
        if (c === '\u0003') { cleanup(); process.stdout.write('\n'); process.exit(130); }
        if (c === '\u007f' || c === '\b') { pw = Array.from(pw).slice(0, -1).join(''); continue; }
        if (c >= ' ') pw += c;
      }
    };
    const cleanup = () => { stdin.setRawMode(false); stdin.pause(); stdin.removeListener('data', onData); };
    const done = () => { cleanup(); process.stdout.write('\n'); resolve(pw); };
    stdin.on('data', onData);
  });
}

function readPiped() { // non-interactive use: first line of stdin
  return new Promise((resolve) => {
    let buf = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (d) => { buf += d; });
    process.stdin.on('end', () => resolve(buf.split(/\r?\n/)[0]));
  });
}

(async () => {
  let pw;
  if (process.stdin.isTTY) {
    pw = await askHidden('Password for locked projects: ');
    const again = await askHidden('Type it again: ');
    if (pw !== again) { console.error('The two entries differ. Nothing was printed.'); process.exit(1); }
  } else pw = await readPiped();
  if (Array.from(pw).length < 8) { console.error('Use at least 8 characters.'); process.exit(1); }

  const N = 32768, r = 8, p = 1, salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw.normalize('NFC'), salt, 32, { N, r, p, maxmem: 256 * N * r });
  pw = '';
  console.log('\nAdd these two lines to .env.local and to your host\'s environment variables.');
  console.log('Never commit them, paste them in chat, or put them in client files.\n');
  console.log('PROTECTED_PASSWORD_HASH=' + ['scrypt', N, r, p, salt.toString('base64url'), key.toString('base64url')].join(':'));
  console.log('SESSION_SECRET=' + crypto.randomBytes(32).toString('base64url'));
  console.log('\n(SESSION_SECRET only needs setting once. Changing either value signs everyone out.)');
})();
