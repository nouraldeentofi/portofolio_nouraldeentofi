/**
 * The public, machine-readable API.
 *
 * Served with `Access-Control-Allow-Origin: *` so any agent can fetch it
 * cross-origin. `resume.json` follows the JSON Resume open standard
 * (https://jsonresume.org/schema/) so existing tooling can parse it directly.
 */

import { LANGS, pagePath } from './sitemap.mjs';
import { companyName } from './experience.mjs';
import { projectHref, systemHref, siteHref, productStatus, servicePages, detailName } from './details.mjs';
import { homeOffers, websitePrices } from './offers.mjs';
import { whatsappUrl } from './contact.mjs';
import { aiOpenUrl } from './hosting.mjs';

const base = (db) => db.profile.site.replace(/\/$/, '');
// A month becomes its first day; a bare year stays a year, since its month is not known.
const iso = (ym) => (ym ? (/^\d{4}$/.test(ym) ? ym : `${ym}-01`) : undefined);

/** An address on this site in each language, as `{ en, ar }`. */
const inEachLanguage = (db, hrefIn) => Object.fromEntries(LANGS.map((lang) => [lang, `${base(db)}${hrefIn(lang)}`]));

/**
 * When the files were generated: the date handed in on `db.build.modified`,
 * not a reading of the clock. `buildSite` hands in the day the newest page
 * changed, so two builds from the same data write the same bytes on any
 * day, and with no date the key is left out.
 */
const generated = (db) => db.build?.modified;

export function buildApiProfile(db) {
  const { profile } = db;
  return {
    generated: generated(db),
    name: profile.name,
    // Alternate spellings people actually use — same list as the JSON-LD
    // alternateName, so agents can match any of them to this profile.
    nameVariants: profile.nameVariants ?? [],
    title: profile.title,
    headline: profile.headline,
    tagline: profile.tagline,
    location: profile.location,
    email: profile.email,
    phone: profile.phone,
    whatsapp: whatsappUrl(profile),
    url: base(db),
    languages: profile.languages,
    links: profile.sameAs.filter((s) => s.url),
    availability: profile.availability,
    // What he offers and what a website costs, as the pages print them: the
    // page of each service first, newest work first as everywhere, then the
    // three offers of the home page.
    services: Object.fromEntries(
      LANGS.map((lang) => [
        lang,
        [
          ...servicePages(db).map((d) => ({ title: detailName(d, lang), page: `${base(db)}${pagePath(d.page, lang)}` })),
          ...homeOffers(db, lang).map((o) => ({ title: o.title, page: `${base(db)}${pagePath(o.page, lang)}` })),
        ],
      ]),
    ),
    prices: Object.fromEntries(LANGS.map((lang) => [lang, websitePrices(db, lang).map(({ label, price, includes }) => ({ label, price, includes }))])),
    automationPricing: Object.fromEntries(LANGS.map((lang) => [lang, db.copy[lang].automation.pricing])),
    skills: db.skills,
    documents: {
      llms: `${base(db)}/llms.txt`,
      llmsFull: `${base(db)}/llms-full.txt`,
      resume: `${base(db)}/api/resume.json`,
      projects: `${base(db)}/api/projects.json`,
      cv: profile.cv.map((c) => ({ id: c.id, url: `${base(db)}/${c.file}` })),
    },
  };
}

export function buildApiProjects(db) {
  return {
    generated: generated(db),
    projects: db.projects.map((p) => ({
      id: p.id,
      name: p.name,
      year: p.year,
      featured: p.featured,
      category: p.category,
      tagline: p.tagline,
      problem: p.problem,
      built: p.built,
      role: p.role,
      metrics: p.metrics ?? [],
      stack: p.stack,
      url: p.url,
      // A product in private beta is not a live product.
      status: productStatus(db, p) ?? null,
      // Where the project is described in full on this site.
      page: inEachLanguage(db, (lang) => projectHref(p, lang)),
    })),
    workflows: db.workflows.map((w) => ({
      id: w.id,
      name: w.name,
      year: w.year,
      kind: w.kind,
      summary: w.summary,
      trigger: w.trigger,
      services: w.services,
      highlights: w.highlights,
      outcome: w.outcome,
      status: w.status,
      workflowCount: w.workflowCount,
      flow: w.flow,
      // Its own page, the section of its product's page, or its card on the list.
      page: inEachLanguage(db, (lang) => systemHref(db, w, lang)),
    })),
    showcase: db.showcase.sites.map((x) => ({
      id: x.id,
      name: x.name,
      segment: x.segment,
      year: x.year,
      role: x.role,
      concept: x.concept,
      highlights: x.highlights,
      url: aiOpenUrl(x.url, db.hosting),
      image: `${base(db)}/${x.images.desktop}`,
      // Where the site is described in full on this site: its own page.
      page: inEachLanguage(db, (lang) => siteHref(x, lang)),
    })),
    designLab: {
      name: db.showcase.lab.name,
      count: db.showcase.lab.count,
      tagline: db.showcase.lab.tagline,
      url: db.showcase.lab.url,
    },
  };
}

export function buildResumeJson(db, lang = 'en') {
  const { profile } = db;
  const education = db.credentials.find((c) => c.kind === 'education');

  return {
    $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
    basics: {
      name: profile.name[lang],
      label: profile.title[lang],
      email: profile.email,
      phone: profile.phone,
      url: base(db),
      summary: `${profile.tagline[lang]} ${db.copy[lang].home.availability}`,
      ...(profile.image ? { image: `${base(db)}/${profile.image}` } : {}),
      location: {
        city: profile.location.city[lang],
        region: profile.location.region[lang],
        countryCode: profile.location.countryCode,
      },
      // His own profiles; a product link is not one.
      profiles: profile.sameAs
        .filter((s) => s.url && s.identity !== false)
        .map((s) => ({ network: s.platform, url: s.url })),
    },
    work: db.experience.map((e) => ({
      name: companyName(e.company, lang),
      position: e.role[lang],
      location: e.location[lang],
      startDate: iso(e.start),
      ...(e.end ? { endDate: iso(e.end) } : {}),
      highlights: e.bullets[lang],
    })),
    education: education
      ? [
          {
            institution: education.issuer,
            area: 'Information Technology Engineering',
            studyType: 'Bachelor',
            startDate: iso(education.start),
            endDate: iso(education.issued),
          },
        ]
      : [],
    certificates: db.credentials
      .filter((c) => c.kind === 'certification')
      .map((c) => ({
        name: c.name[lang],
        issuer: c.issuer,
        date: iso(c.issued),
        // Only the page that confirms it goes in `url`: JSON Resume defines the
        // field as an address, and a parser will render whatever is here as a
        // link. The ID itself is in the JSON-LD `identifier` and llms-full.txt.
        ...(c.url ? { url: c.url } : {}),
      })),
    awards: db.credentials
      .filter((c) => c.kind === 'award')
      .map((c) => ({
        title: c.name[lang],
        awarder: c.issuer,
        date: iso(c.issued),
        ...(c.note ? { summary: c.note[lang] } : {}),
      })),
    skills: db.skills.map((g) => ({ name: g.category[lang], keywords: g.items })),
    languages: profile.languages.map((l) => ({ language: l.name[lang], fluency: l.level[lang] })),
    projects: db.projects.map((p) => ({
      name: p.name,
      description: productStatus(db, p) === 'beta' ? `${p.tagline[lang]} (${db.copy[lang].ui.status.beta})` : p.tagline[lang],
      highlights: (p.metrics ?? []).map((m) => `${m.value} ${m.label[lang]}`),
      keywords: p.stack,
      url: p.url ?? `${base(db)}${projectHref(p, lang)}`,
      roles: [p.role[lang]],
    })),
    references: db.testimonials.map((t) => ({
      name: `${t.author}, ${t.title[lang]}`,
      reference: t.quote[lang],
    })),
  };
}
