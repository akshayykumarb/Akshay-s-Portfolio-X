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

  // Scroll story after the "a": one caption per scene (index = scene).
  // '\n' breaks a line. Scenes 16–20 are the projects: title, then one line.
  story: {
    captions: [
      '',
      'I\u2019m Akshay Kumar B.\nI build, test and secure systems.',
      'Every system starts as noise.',
      'I look for the signal in it.',
      'I train models to find the pattern.',
      'I tune them until the loss settles.',
      'I tune them until the loss settles.',
      'I map how systems talk.',
      'I find the gap before someone else does.',
      'I find the gap before someone else does.',
      'I find the gap before someone else does.',
      'I test until nothing breaks.',
      'I test until nothing breaks.',
      'I test until nothing breaks.',
      'I ship it in code.',
      'This way to the work\n2025\u20132026',
      'True Lens \u2192\nProves an image is original.',
      'Sharding Plugin \u2192\nA code study of a MySQL storage engine.',
      '\u{1F512}\uFE0E Android Espion 2.0 \u2192\nADB device monitoring, for devices you own.',
      'Heart Function \u2192\nA heart, drawn by one equation.',
      '\u{1F512}\uFE0E Gen AI Project \u2192\nUnder NDA.',
      'Let\u2019s build something that holds.',
    ],
  },

  // Projects live in js/projects.js (public part only).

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
