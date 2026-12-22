/* ==========================================================
   Site content — the ONLY file you need to edit for text.
   Everything on the Home and About screens is rendered from here.
   ========================================================== */
window.SITE = {
  profile: {
    name: 'Akshay',
    role: 'Software Engineer',
    location: 'Hosur, India',
    current: 'Currently building things at Company',
    previous: 'ex-Company, Company',
    // Each array item is one line
    pitch: ['Interfaces built with intent, shaped', 'to the pixel, engineered to last.'],
    email: 'personalakshay17@gmail.com',
    links: {
      linkedin: 'https://www.linkedin.com/in/akshaykumarb17',
      github: 'https://github.com/Ak-shay-n',
    },
    resume: '',              // TODO: https:// link to your resume (PDF)
  },

  // Home scroll story: one caption per scene (max 2 lines, '\n' breaks a line).
  // Scene order: monogram, zoom, noise, sphere, cards, arrow, wave, code, tunnel.
  story: {
    captions: [
      '',
      "I'm Akshay,\na software engineer.",
      'Every dataset starts as noise.',
      'My work is finding its shape.',
      'I build models that scale.',
      'I refine them to the last error.',
      'I tune them step by step.',
      'I ship them in code.',
      'This way to the work\n20XX–2026',        // TODO: your start year
    ],
    // Typed out by the particles in the code scene — swap in a real snippet of yours
    code: [
      'model = Pipeline([',
      '  ("scale", StandardScaler()),',
      '  ("clf", LogisticRegression())])',
      '',
      'model.fit(X_train, y_train)',
      'proba = model.predict_proba(X_val)',
      'score = roc_auc_score(',
      '  y_val, proba[:, 1])',
    ].join('\n'),
  },

  // Work: one scroll step per project, grouped in the nav.
  // status: 'View project' (whole screen links to url) or 'Coming soon'.
  projects: [
    { group: 'TODO Group A', title: 'Project One', line: 'TODO: one sentence, max 60 characters.', role: 'TODO Role', year: '2026', status: 'View project', url: '' },
    { group: 'TODO Group A', title: 'Project Two', line: 'TODO: one sentence, max 60 characters.', role: 'TODO Role', year: '2025', status: 'View project', url: '' },
    { group: 'TODO Group B', title: 'Project Three', line: 'TODO: one sentence, max 60 characters.', role: 'TODO Role', year: '2024', status: 'View project', url: '' },
    { group: 'TODO Group B', title: 'Project Four', line: 'TODO: one sentence, max 60 characters.', role: 'TODO Role', year: '2026', status: 'Coming soon', url: '' },
  ],

  about: {
    heading: 'Who am I?',
    tagline: 'TODO: one short line about you.',
  },

  // Rendered top → bottom along the spine, alternating right / left.
  // images: optional list of image paths (e.g. 'img/2024-1.jpg'), shown as small stacked thumbnails.
  timeline: [
    {
      year: '20XX',          // TODO: birth year
      city: 'TODO City',
      text: 'Hello, world.',
      tags: [],
      images: [],
    },
    {
      year: '2021',
      city: 'TODO City',
      text: 'TODO: Started your degree in … at …',
      tags: ['TODO', 'Skill', 'Skill'],
      images: [],
    },
    {
      year: '2023',
      city: 'TODO City',
      text: 'TODO: First project or internship worth telling.',
      tags: ['Python', 'TODO'],
      images: [],
    },
    {
      year: '2025',
      city: 'TODO City',
      text: 'TODO: Something you built, shipped or won.',
      tags: ['TODO', 'TODO'],
      images: [],
    },
    {
      year: 'Now',
      city: 'TODO City',
      text: 'TODO: What you are doing right now.',
      tags: ['TODO'],
      images: [],
    },
    {
      year: 'Next',
      city: '',
      text: 'TODO: Where you are heading.',
      tags: [],
      images: [],
    },
  ],
};
