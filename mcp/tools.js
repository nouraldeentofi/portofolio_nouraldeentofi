/**
 * Pure query functions over the profile dataset.
 *
 * No I/O, no protocol — every function takes `(db, args)` and returns a plain
 * object. That keeps them unit-testable without a running server.
 */

const LANGS = new Set(['en', 'ar']);

// An employer is one name; self-employment is a label in each language.
const companyOf = (company, lang) => (typeof company === 'string' ? company : company[lang]);

function assertLang(lang) {
  if (!LANGS.has(lang)) throw new Error(`lang: expected "en" or "ar", got "${lang}"`);
}

/** A year is one string, or a pair when its wording differs by language ("2025 to 2026"). */
const yearIn = (year, lang) => (year && typeof year === 'object' ? year[lang] : year);

export function getProfile(db, { lang = 'en' } = {}) {
  assertLang(lang);
  const p = db.profile;
  return {
    name: p.name[lang],
    title: p.title[lang],
    headline: p.headline[lang],
    summary: p.tagline[lang],
    location: `${p.location.city[lang]}, ${p.location.region[lang]}, ${p.location.country[lang]}`,
    email: p.email,
    phone: p.phone,
    whatsapp: `https://wa.me/${String(p.phone).replace(/\D/g, '')}`,
    cv: `${p.site.replace(/\/$/, '')}/${p.cv[0].file}`,
    languages: p.languages.map((l) => `${l.name[lang]} (${l.level[lang]})`),
    // His own profiles; a product link is not one.
    links: p.sameAs.filter((s) => s.url && s.identity !== false).map((s) => ({ platform: s.platform, url: s.url })),
    openToWork: p.availability.openToWork,
    lookingFor: db.copy[lang].home.availability,
    roles: p.availability.roles?.[lang] ?? [],
    areas: p.availability.areas?.[lang] ?? [],
    arrangements: p.availability.arrangements[lang],
    // What a website costs, as the websites page prints it; automation is priced per project.
    websitePrices: db.showcase.prices.items.map((i) => ({ label: i.label[lang], amount: i.amount, currency: db.showcase.prices.currency[lang], includes: i.includes[lang] })),
    automationPricing: db.copy[lang].automation.pricing,
    clientsMet: db.copy[lang].showcase.where,
    skills: db.skills.map((g) => ({ category: g.category[lang], items: g.items })),
  };
}

export function searchProjects(db, { query = '', tech = null, limit = db.projects.length, lang = 'en' } = {}) {
  assertLang(lang);
  if (!Number.isInteger(limit) || limit < 1) throw new Error('limit: expected a positive integer');

  const q = String(query).toLowerCase();
  return db.projects
    .filter((p) => {
      const hay = `${p.name} ${p.tagline.en} ${p.tagline.ar} ${p.category.en} ${p.stack.join(' ')}`.toLowerCase();
      const matchesQuery = hay.includes(q);
      const matchesTech = !tech || p.stack.some((s) => s.toLowerCase().includes(String(tech).toLowerCase()));
      return matchesQuery && matchesTech;
    })
    .slice(0, limit)
    .map((p) => ({
      id: p.id,
      name: p.name,
      year: yearIn(p.year, lang),
      category: p.category[lang],
      tagline: p.tagline[lang],
      problem: p.problem[lang],
      built: p.built[lang],
      role: p.role[lang],
      metrics: (p.metrics ?? []).map((m) => `${m.value} ${m.label[lang]}`),
      // The status of the workflow that is its engine: a product in private beta says so. Without an engine, its own.
      status: db.workflows.find((w) => w.id === p.workflow)?.status ?? p.status ?? null,
      stack: p.stack,
      url: p.url,
    }));
}

export function getWorkflows(db, { query = '', lang = 'en' } = {}) {
  assertLang(lang);
  const q = String(query).toLowerCase();
  return db.workflows
    .filter((w) => `${w.name.en} ${w.summary.en} ${w.services.join(' ')}`.toLowerCase().includes(q))
    .map((w) => ({
      id: w.id,
      name: w.name[lang],
      year: yearIn(w.year, lang),
      kind: w.kind[lang],
      summary: w.summary[lang],
      trigger: w.trigger[lang],
      services: w.services,
      highlights: w.highlights[lang],
      outcome: w.outcome[lang],
      status: w.status,
      workflowCount: w.workflowCount,
      flow: w.flow ? w.flow.nodes.map((n) => n.label[lang]) : null,
    }));
}

export function getExperience(db, { company = null, lang = 'en' } = {}) {
  assertLang(lang);
  const rows = company
    ? db.experience.filter((e) => companyOf(e.company, lang).toLowerCase().includes(String(company).toLowerCase()))
    : db.experience;

  return rows.map((e) => ({
    id: e.id,
    role: e.role[lang],
    company: companyOf(e.company, lang),
    location: e.location[lang],
    type: e.type[lang],
    start: e.start,
    end: e.end,
    current: e.end === null,
    highlights: e.bullets[lang],
    stack: e.stack,
  }));
}

export function getCredentials(db, { kind = null, lang = 'en' } = {}) {
  assertLang(lang);
  const rows = kind ? db.credentials.filter((c) => c.kind === kind) : db.credentials;
  return rows.map((c) => ({
    id: c.id,
    kind: c.kind,
    name: c.name[lang],
    issuer: c.issuer,
    issued: c.issued,
    credentialId: c.credentialId,
    url: c.url,
  }));
}

export function getTestimonials(db, { lang = 'en' } = {}) {
  assertLang(lang);
  return db.testimonials.map((t) => ({
    author: t.author,
    title: t.title[lang],
    relationship: t.relationship[lang],
    date: t.date,
    originalLanguage: t.lang,
    quote: t.quote[lang],
  }));
}

export function answerFaq(db, { question = '', lang = 'en' } = {}) {
  assertLang(lang);
  const faq = db.copy[lang].about.faq;
  const words = String(question)
    .toLowerCase()
    // Letters of any script: \W would cut an Arabic question into nothing.
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2);

  const scored = faq
    .map((f) => {
      const hay = `${f.q} ${f.a}`.toLowerCase();
      return { ...f, score: words.filter((w) => hay.includes(w)).length };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.score > 0
    ? { matched: true, question: scored[0].q, answer: scored[0].a }
    : { matched: false, available: faq.map((f) => f.q) };
}

/** Tool registry — name, description, schema, and handler in one place. */
export const TOOLS = [
  {
    name: 'get_profile',
    description:
      'Get Nour Aldeen Tofi\'s identity: name, headline, location, contact details, languages, his profile links, the roles he is open to, website prices and how automation is priced, and skills by category. Call this first for any general question about who he is.',
    inputSchema: {
      type: 'object',
      properties: { lang: { type: 'string', enum: ['en', 'ar'], description: 'Response language' } },
    },
    handler: getProfile,
  },
  {
    name: 'search_projects',
    description:
      'Search his products and applications, such as Smart Scanner, CV Screener, the Universal Web Scraper, Khatm and the Umrah Guide. Returns the problem, what he built, his role, measured outcomes, stack and status: "client" (running for a client), "live", "beta" (in private beta), "built" (built and tested), "concept" (a proof of concept) or none. Use an empty query to list everything.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Free-text search across name, tagline, and stack' },
        tech: { type: 'string', description: 'Filter by a technology, e.g. "React" or "n8n"' },
        limit: { type: 'integer', minimum: 1, description: 'Maximum results (default: all)' },
        lang: { type: 'string', enum: ['en', 'ar'] },
      },
    },
    handler: searchProjects,
  },
  {
    name: 'get_workflows',
    description:
      'List his n8n automation workflows and AI agents, with trigger, connected services, implementation highlights, and business outcome. Each carries its status: "client" (running for a client), "live", "beta" (in private beta) or "built" (built and tested). Use this for questions about automation, n8n, LLM agents, or document AI.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional filter across name, summary, and services' },
        lang: { type: 'string', enum: ['en', 'ar'] },
      },
    },
    handler: getWorkflows,
  },
  {
    name: 'get_experience',
    description:
      'Get his employment history, newest first, with role, company, dates, responsibilities, and stack. Optionally filter by company name.',
    inputSchema: {
      type: 'object',
      properties: {
        company: { type: 'string', description: 'Filter by company name substring' },
        lang: { type: 'string', enum: ['en', 'ar'] },
      },
    },
    handler: getExperience,
  },
  {
    name: 'get_credentials',
    description:
      'Get his certifications, education, and awards, including issuer and verifiable credential IDs.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['certification', 'education', 'award'] },
        lang: { type: 'string', enum: ['en', 'ar'] },
      },
    },
    handler: getCredentials,
  },
  {
    name: 'get_testimonials',
    description:
      'Get professional recommendations written about him by colleagues and mentors, with each author\'s role and working relationship.',
    inputSchema: {
      type: 'object',
      properties: { lang: { type: 'string', enum: ['en', 'ar'] } },
    },
    handler: getTestimonials,
  },
  {
    name: 'answer_faq',
    description:
      'Answer a natural-language question about Nour using his curated FAQ. Falls back to listing the available questions when nothing matches.',
    inputSchema: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'The question to answer' },
        lang: { type: 'string', enum: ['en', 'ar'] },
      },
      required: ['question'],
    },
    handler: answerFaq,
  },
];
