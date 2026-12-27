export interface HomeContent {
  hero: {
    title: string;
    tagline: string;
    description: string;
    cta: string;
  };
  what_is_letdown: {
    title: string;
    paragraphs: string[];
    bullets: string[];
  };
  mission: {
    title: string;
    intro: string;
    pillars: Array<{ title: string; description: string; color: string }>;
  };
  why_now: {
    title: string;
    content: Array<{ text: string; bold?: boolean; continuation?: string }>;
  };
  how_it_works: {
    title: string;
    steps: Array<{
      number: number;
      title: string;
      description: string;
      color: string;
    }>;
  };
  inspired_by: {
    title: string;
    intro: string;
    websites: Array<{
      name: string;
      url: string;
      description: string;
      logo: string;
    }>;
  };
  support: {
    title: string;
    description: string;
    breakdown_title: string;
    breakdown: Array<{ percentage: number; category: string }>;
  };
  footer: {
    title: string;
    tagline: string;
    quote: string;
    links: Array<{ text: string; href: string }>;
  };
}

export const HOME_CONTENT: HomeContent = {
  hero: {
    title: 'Letdown',
    tagline: 'Because the truth is less exciting than the lie.',
    description:
      "We use social media's own manipulation tactics to teach you how to recognize fake news and partisan clickbait.",
    cta: 'Learn How It Works',
  },
  what_is_letdown: {
    title: 'What is Letdown?',
    paragraphs: [
      "Letdown is an automated media literacy project that uses social media's own manipulation tactics to teach people how to recognize fake news and partisan clickbait.",
      'We post provocative, partisan headlines on X (formerly Twitter) and Facebook that look like typical rage bait. But when people click, instead of finding an article that confirms their biases, they land on an educational page that:',
    ],
    bullets: [
      'Reveals the manipulation tactics used in the headline',
      'Shows side-by-side comparisons of how both sides spin the same story',
      'Teaches pattern recognition to spot future manipulation',
      'Exposes the financial incentives behind polarizing content',
    ],
  },
  mission: {
    title: 'The Mission',
    intro:
      "Multi-billion dollar tech companies profit from stealing our attention and driving us apart. We're no match for their algorithms alone—but we can learn to recognize the patterns.",
    pillars: [
      {
        title: 'Non-partisan',
        description: 'We expose manipulation on both sides',
        color: 'blue',
      },
      {
        title: 'Transparent',
        description: 'All tactics and funding are public',
        color: 'purple',
      },
      {
        title: 'Educational',
        description: 'The goal is awareness, not more division',
        color: 'green',
      },
      {
        title: 'Automated',
        description: 'AI-powered to scale the message',
        color: 'red',
      },
    ],
  },
  why_now: {
    title: 'Why Now?',
    content: [
      {
        text: 'In January 2025',
        bold: true,
        continuation:
          ', Meta eliminated its third-party fact-checking program in the US, transitioning to a Community Notes model and removing policies that limited political content.',
      },
      {
        text: 'Meanwhile, AI-generated misinformation has become nearly indistinguishable from real news.',
      },
      {
        text: 'The landscape has changed—and we need new approaches to media literacy.',
        bold: true,
      },
    ],
  },
  how_it_works: {
    title: 'How It Works',
    steps: [
      {
        number: 1,
        title: 'Monitor Trending Topics',
        description: "Track what's going viral on social platforms",
        color: 'blue',
      },
      {
        number: 2,
        title: 'Generate Clickbait',
        description:
          'AI creates partisan headlines and images (both left and right versions)',
        color: 'purple',
      },
      {
        number: 3,
        title: 'Post to Social Media',
        description: 'Automated posting via account rotation',
        color: 'red',
      },
      {
        number: 4,
        title: 'Educate on Landing',
        description:
          'Clicks lead to educational content, not confirmation bias',
        color: 'green',
      },
      {
        number: 5,
        title: 'Track Impact',
        description: 'Analytics measure effectiveness and optimize messaging',
        color: 'yellow',
      },
    ],
  },
  inspired_by: {
    title: 'Inspired By',
    intro:
      "We're inspired by organizations leading the fight against misinformation and promoting media literacy:",
    websites: [
      {
        name: 'FactCheck.org',
        url: 'https://www.factcheck.org',
        description:
          'Nonpartisan fact-checking from the Annenberg Public Policy Center',
        logo: '/logos/factcheck.png',
      },
      {
        name: 'PolitiFact',
        url: 'https://www.politifact.com',
        description:
          'Pulitzer Prize-winning fact-checking from the Poynter Institute',
        logo: '/logos/politifact.png',
      },
      {
        name: 'Snopes',
        url: 'https://www.snopes.com',
        description:
          'Pioneer in investigating misinformation and urban legends',
        logo: '/logos/snopes.svg',
      },
      {
        name: 'Media Bias/Fact Check',
        url: 'https://mediabiasfactcheck.com',
        description:
          'Independent media bias ratings and news literacy education',
        logo: '/logos/mediabias.jpg',
      },
      {
        name: 'News Literacy Project',
        url: 'https://newslit.org',
        description:
          'Teaching students critical thinking skills for the digital age',
        logo: '/logos/newslit.webp',
      },
      {
        name: 'MediaWise',
        url: 'https://www.poynter.org/mediawise',
        description: 'Fact-checking and digital literacy from Poynter Institute',
        logo: '/logos/mediawise.svg',
      },
      {
        name: 'International Fact-Checking Network',
        url: 'https://www.poynter.org/ifcn',
        description:
          'Global coalition of fact-checkers promoting best practices',
        logo: '/logos/ifcn.svg',
      },
      {
        name: 'Reuters Fact Check',
        url: 'https://www.reuters.com/fact-check',
        description: 'Professional fact-checking from trusted news agency',
        logo: '/logos/reuters.svg',
      },
      {
        name: 'The Washington Post Fact Checker',
        url: 'https://www.washingtonpost.com/news/fact-checker',
        description: 'In-depth analysis of political claims and statements',
        logo: '/logos/washingtonpost.svg',
      },
    ],
  },
  support: {
    title: 'Support the Mission',
    description:
      'Fighting algorithmic manipulation takes resources. If this project opened your eyes, help us open others.',
    breakdown_title: 'Where donations go',
    breakdown: [
      { percentage: 40, category: 'AI costs (text generation, image creation)' },
      { percentage: 30, category: 'Social media API fees (X, Facebook)' },
      { percentage: 20, category: 'Infrastructure (hosting, database)' },
      { percentage: 10, category: 'Content quality assurance' },
    ],
  },
  footer: {
    title: 'Letdown',
    tagline: 'Because the truth is less exciting than the lie.',
    quote:
      'The best way to expose a lie is to tell the truth. The best way to expose the truth is to tell it louder than the lie.',
    links: [
      { text: 'Stories', href: '/stories' },
      { text: 'Transparency', href: '/transparency' },
      { text: 'Donate', href: '/donate' },
      { text: 'Dashboard', href: '/dashboard' },
    ],
  },
};
