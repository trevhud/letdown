import Link from 'next/link';
import Image from 'next/image';
import { readFileSync } from 'fs';
import { join } from 'path';
import yaml from 'js-yaml';

type HomeContent = {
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
};

const colorMap: Record<string, string> = {
  blue: 'text-blue-600',
  purple: 'text-purple-600',
  green: 'text-green-600',
  red: 'text-red-600',
  yellow: 'text-yellow-600',
};

const bgColorMap: Record<string, string> = {
  blue: 'bg-blue-500',
  purple: 'bg-purple-500',
  green: 'bg-green-500',
  red: 'bg-red-500',
  yellow: 'bg-yellow-500',
};

function getHomeContent(): HomeContent {
  const filePath = join(process.cwd(), 'src', 'content', 'homepage.yaml');
  const fileContents = readFileSync(filePath, 'utf8');
  return yaml.load(fileContents) as HomeContent;
}

export default function Home() {
  const content = getHomeContent();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50 to-blue-50">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-purple-600/90 via-blue-600/90 to-indigo-700/90 text-white overflow-hidden">
        {/* Animated background gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-red-500/20 via-purple-500/20 to-blue-500/20 animate-pulse"></div>

        <div className="relative container mx-auto px-4 py-24 md:py-32 text-center">
          <h1 className="text-6xl md:text-8xl font-black mb-8 tracking-tight">
            {content.hero.title}
          </h1>
          <p className="text-3xl md:text-4xl mb-12 italic font-light tracking-wide">
            {content.hero.tagline}
          </p>

          {/* Glassmorphic description card */}
          <div className="max-w-3xl mx-auto mb-12 bg-white/10 backdrop-blur-lg rounded-2xl p-8 border border-white/20 shadow-2xl">
            <p className="text-xl md:text-2xl leading-relaxed">
              {content.hero.description}
            </p>
          </div>

          <Link
            href="#how-it-works"
            className="inline-block bg-white text-purple-700 px-10 py-5 rounded-full text-xl font-bold hover:bg-purple-50 hover:scale-105 transition-all duration-300 shadow-xl hover:shadow-2xl"
          >
            {content.hero.cta}
          </Link>
        </div>
      </section>

      {/* What is Letdown */}
      <section className="container mx-auto px-4 py-24">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-5xl md:text-6xl font-black mb-12 text-center bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
            {content.what_is_letdown.title}
          </h2>
          <div className="bg-white/80 backdrop-blur-sm p-10 rounded-3xl shadow-xl border border-purple-100 hover:shadow-2xl transition-shadow duration-300">
            {content.what_is_letdown.paragraphs.map((paragraph, idx) => (
              <p
                key={idx}
                className="text-xl mb-6 leading-relaxed text-gray-800"
              >
                {paragraph}
              </p>
            ))}
            <ul className="space-y-4 mt-8">
              {content.what_is_letdown.bullets.map((bullet, idx) => (
                <li key={idx} className="flex items-start text-lg">
                  <span className="text-purple-500 font-bold mr-4 text-2xl mt-1">
                    →
                  </span>
                  <span className="text-gray-700 leading-relaxed">
                    {bullet}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* The Mission */}
      <section className="bg-gradient-to-br from-white to-purple-50/30 py-24">
        <div className="container mx-auto px-4">
          <h2 className="text-5xl md:text-6xl font-black mb-16 text-center bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
            {content.mission.title}
          </h2>
          <div className="max-w-5xl mx-auto">
            <p className="text-2xl mb-16 text-center text-gray-700 leading-relaxed max-w-4xl mx-auto">
              {content.mission.intro}
            </p>
            <div className="grid md:grid-cols-2 gap-8">
              {content.mission.pillars.map((pillar, idx) => (
                <div
                  key={idx}
                  className="group bg-white/60 backdrop-blur-md p-8 rounded-2xl border border-gray-200 hover:border-purple-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1"
                >
                  <h3
                    className={`text-3xl font-black mb-4 ${colorMap[pillar.color]} group-hover:scale-105 transition-transform duration-300`}
                  >
                    {pillar.title}
                  </h3>
                  <p className="text-xl text-gray-700 leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Why Now */}
      <section className="container mx-auto px-4 py-24">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-5xl md:text-6xl font-black mb-12 text-center bg-gradient-to-r from-yellow-600 to-orange-600 bg-clip-text text-transparent">
            {content.why_now.title}
          </h2>
          <div className="bg-gradient-to-br from-yellow-50 to-orange-50 border-l-8 border-yellow-500 p-10 rounded-2xl shadow-xl">
            {content.why_now.content.map((item, idx) => (
              <p
                key={idx}
                className={`text-xl leading-relaxed ${idx < content.why_now.content.length - 1 ? 'mb-6' : ''} ${item.bold ? 'font-bold text-gray-900' : 'text-gray-800'}`}
              >
                {item.bold && !item.continuation ? (
                  <strong className="text-2xl">{item.text}</strong>
                ) : item.bold && item.continuation ? (
                  <>
                    <strong className="text-2xl">{item.text}</strong>
                    {item.continuation}
                  </>
                ) : (
                  item.text
                )}
              </p>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="bg-gradient-to-br from-blue-50 via-purple-50 to-indigo-50 py-24"
      >
        <div className="container mx-auto px-4">
          <h2 className="text-5xl md:text-6xl font-black mb-16 text-center bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
            {content.how_it_works.title}
          </h2>
          <div className="max-w-5xl mx-auto space-y-8">
            {content.how_it_works.steps.map(step => (
              <div
                key={step.number}
                className="group flex items-start bg-white/70 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-purple-100 hover:shadow-2xl hover:border-purple-300 transition-all duration-300 hover:-translate-y-1"
              >
                <div
                  className={`${bgColorMap[step.color]} text-white text-3xl font-black rounded-2xl w-16 h-16 flex items-center justify-center mr-8 flex-shrink-0 shadow-lg group-hover:scale-110 transition-transform duration-300`}
                >
                  {step.number}
                </div>
                <div>
                  <h3 className="text-3xl font-black mb-3 text-gray-900">
                    {step.title}
                  </h3>
                  <p className="text-xl text-gray-700 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Inspired By */}
      <section className="bg-gradient-to-br from-slate-800 via-gray-800 to-slate-900 py-24">
        <div className="container mx-auto px-4">
          <div className="max-w-6xl mx-auto">
            <h2 className="text-5xl md:text-6xl font-black mb-12 text-center bg-gradient-to-r from-green-400 to-teal-400 bg-clip-text text-transparent">
              {content.inspired_by.title}
            </h2>
            <p className="text-2xl mb-16 text-center text-gray-300 leading-relaxed max-w-4xl mx-auto">
              {content.inspired_by.intro}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-12 md:gap-16">
              {content.inspired_by.websites.map((site, idx) => (
                <a
                  key={idx}
                  href={site.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group opacity-70 hover:opacity-100 transition-all duration-300 hover:scale-110"
                  title={site.description}
                >
                  <div className="relative w-32 h-16 md:w-40 md:h-20">
                    <Image
                      src={site.logo}
                      alt={`${site.name} logo`}
                      fill
                      className="object-contain"
                    />
                  </div>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Support the Mission */}
      <section className="relative bg-gradient-to-br from-purple-700 via-blue-700 to-indigo-800 text-white py-24 overflow-hidden">
        {/* Animated background */}
        <div className="absolute inset-0 bg-gradient-to-br from-purple-500/20 via-transparent to-blue-500/20 animate-pulse"></div>

        <div className="relative container mx-auto px-4 text-center">
          <h2 className="text-5xl md:text-6xl font-black mb-8">
            {content.support.title}
          </h2>
          <p className="text-2xl mb-12 max-w-3xl mx-auto leading-relaxed font-light">
            {content.support.description}
          </p>
          <div className="flex flex-col sm:flex-row gap-6 justify-center items-center mb-16">
            <Link
              href="/donate"
              className="bg-white text-purple-700 px-12 py-5 rounded-full text-xl font-black hover:bg-purple-50 hover:scale-105 transition-all duration-300 shadow-2xl"
            >
              Donate Now
            </Link>
            <Link
              href="/transparency"
              className="bg-transparent border-3 border-white text-white px-12 py-5 rounded-full text-xl font-black hover:bg-white hover:text-purple-700 transition-all duration-300 shadow-2xl"
            >
              See Transparency Report
            </Link>
          </div>
          <div className="max-w-3xl mx-auto text-left bg-white/15 backdrop-blur-lg p-10 rounded-3xl border border-white/30 shadow-2xl">
            <p className="font-black mb-6 text-center text-2xl">
              {content.support.breakdown_title}:
            </p>
            <ul className="space-y-4">
              {content.support.breakdown.map((item, idx) => (
                <li key={idx} className="text-xl flex items-center">
                  <span className="font-black text-2xl mr-4">→</span>
                  <span className="font-bold">{item.percentage}%</span>
                  <span className="mx-3">-</span>
                  <span>{item.category}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gradient-to-br from-gray-900 via-slate-900 to-gray-950 text-white py-16">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row justify-between items-center mb-12">
            <div className="mb-8 md:mb-0 text-center md:text-left">
              <p className="text-3xl font-black bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent mb-2">
                {content.footer.title}
              </p>
              <p className="text-lg text-gray-400 italic">
                {content.footer.tagline}
              </p>
            </div>
            <div className="flex gap-8">
              {content.footer.links.map((link, idx) => (
                <Link
                  key={idx}
                  href={link.href}
                  className="text-lg font-bold hover:text-purple-400 transition-colors duration-300 hover:scale-110 transform"
                >
                  {link.text}
                </Link>
              ))}
            </div>
          </div>
          <div className="pt-8 border-t border-gray-800 text-center">
            <p className="text-lg text-gray-400 italic max-w-4xl mx-auto leading-relaxed">
              &quot;{content.footer.quote}&quot;
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
