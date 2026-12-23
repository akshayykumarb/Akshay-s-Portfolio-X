/* ==========================================================
   Projects — PUBLIC part only.
   ----------------------------------------------------------
   Open projects carry their full page here. Locked projects
   carry only what the password page shows (name, line, Role,
   Period). Their content is stored on the server
   (content/private/) and is fetched only after unlocking.
   Any text containing [[...]] is hidden on the site.
   ========================================================== */
(() => {
  'use strict';

  const GH = 'https://github.com/akshayykumarb';
  const steps = (a) => `<div class="steps">${a.map(([t, d]) => `<div><b>${t}</b><span>${d}</span></div>`).join('')}</div>`;

  window.PROJECTS = {
    'true-lens': {
      scene: 16, group: 'Security & Systems', name: 'True Lens', line: 'Image verification dApp', year: '2026',
      meta: { Role: 'Developer', Stack: 'React, Express, Solidity, Truffle', Period: '2025 – 2026' },
      hero: steps([
        ['1. Check', 'Only real JPEG or PNG files pass'],
        ['2. Fingerprint', 'SHA-256 plus a 64-bit perceptual hash'],
        ['3. Attest', 'Hash, signer and time in one fixed record'],
        ['4. Sign', 'The record is signed with a key pair'],
        ['5. Anchor', 'Its hash is stored in a smart contract'],
        ['6. Verify', 'Exact match, near match or no match'],
      ]),
      sections: [
        ['What it does', 'Proves an image is the one that was registered.',
          ['Exact copies', 'The image hash is looked up and <b>confirmed against the contract</b>, with the time it was stored.'],
          ['Edited copies', 'A perceptual hash compares brightness patterns, so <b>resized or re-saved images can still be matched</b>.']],
        ['How it works', 'A small Solidity contract stores each attestation once, and refuses duplicates.',
          ['Extra signals', 'Missing EXIF data and unusual dimensions are <b>flagged as hints</b>, not as proof.']],
        ['Limits', 'Built and tested on a local blockchain.',
          ['Next steps', 'Attestations and signing keys are held in memory, so <b>a restart clears them</b>. Permanent storage comes first.']],
      ],
      repo: GH + '/True-Lens',
    },

    'sharding-plugin': {
      scene: 17, group: 'Security & Systems', name: 'Sharding Plugin', line: 'Code study of a MySQL storage engine', year: '2026',
      meta: { Role: 'Code study', Author: 'Alexey Bereznikov, 2012 (GPL-3.0)', Stack: 'C++, MySQL 5.5, hiredis', Period: '2026' },
      hero: steps([
        ['MySQL server', 'Calls the storage engine for every row'],
        ['ha_sharding', 'The handler class MySQL talks to'],
        ['Node', 'Shared interface for a place to store data'],
        ['SingleNode', 'One server behind one connector'],
        ['MultiNode', 'Many servers. Still a stub in this code'],
        ['Connectors', 'MySQL and Redis back ends'],
      ]),
      sections: [
        ['What it is', 'An early plugin that aims to split one database across servers.',
          ['Credit', 'Original work by <b>Alexey Bereznikov</b>, released under GPL-3.0. I republished it to study how storage engines are built.']],
        ['What I learned', 'MySQL hands every read and write to a handler class.',
          ['Clean seams', 'The connector interface lets <b>MySQL and Redis sit behind the same node</b>.']],
        ['Status', 'A skeleton, not a finished sharding system.',
          ['Open work', 'The multi-node part <b>returns nothing yet</b>, and server integration is on the author’s to-do list.']],
      ],
      repo: GH + '/Sharding-Plugin',
    },

    // Locked: the page itself comes from /api/project after unlocking
    'android-espion': {
      scene: 18, group: 'Security & Systems', name: 'Android Espion 2.0', line: 'ADB device manager', year: '2025',
      locked: 'This project is private for security reasons.',
      meta: { Role: 'Developer', Period: '2025' },
    },

    'heart-function': {
      scene: 19, group: 'ML & Math', name: 'Heart Function', line: 'A heart from one equation', year: '2025',
      meta: { Role: 'Developer', Stack: 'Python, NumPy, Matplotlib', Period: '2025' },
      hero: '<canvas id="heart"></canvas><label class="eq"><span>x = 16 sin³t &nbsp; y = 13 cos t − 5 cos 2t − 2 cos 3t − cos 4t</span><input type="range" min="0" max="1000" value="1000" aria-label="How much of the curve is drawn"></label>',
      sections: [
        ['What it does', 'Draws a heart from two parametric equations.',
          ['The idea', 'One value, t, runs from 0 to 2π. <b>1,000 points</b> are enough for a smooth outline.']],
        ['Why build it?', 'A small, complete example of turning a formula into a picture.'],
        ['Outcome', 'Thirty-three lines of Python. Drag the slider above to draw it yourself.'],
      ],
      repo: GH + '/Heart-Function',
    },

    'gen-ai': {
      scene: 20, group: 'ML & Math', name: 'Gen AI Project', line: 'Under NDA', year: 'NDA',
      locked: 'This project is under NDA.',
      meta: {},
    },
  };
})();
