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
  },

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
