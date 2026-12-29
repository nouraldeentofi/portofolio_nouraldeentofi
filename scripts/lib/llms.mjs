/**
 * llms.txt and llms-full.txt.
 *
 * llms.txt is a short, linked index — the map a model follows.
 * llms-full.txt is the entire profile as one linear markdown document, so a
 * model can ingest everything in a single fetch without crawling.
 */

import { PAGES, pagePath } from './sitemap.mjs';
import { period } from './blocks.mjs';
import { byCompany, companyName } from './experience.mjs';
import { homeOffers, automationServices, websitePrices, PRICES_ANCHOR } from './offers.mjs';
import { detailPages, detailName, detailHeadline, hasDetail, projectHref, systemHref, siteHref, productStatus, servicePages, serviceProofs } from './details.mjs';
import { whatsappUrl } from './contact.mjs';
import { aiOpenUrl } from './hosting.mjs';

const base = (db) => db.profile.site.replace(/\/$/, '');

/** A client site's address, unless its repository closed it to AI crawlers. */
const siteLink = (db, x) => aiOpenUrl(x.url, db.hosting);

/** The ways to reach him, in the order a client or a recruiter uses them. */
function contactLines(db, lang) {
  const { profile } = db;
  return [
    ['Email', profile.email],
    ['WhatsApp', whatsappUrl(profile)],
    ['Phone', profile.phone],
    [db.copy[lang].nav.contact, `${base(db)}${pagePath('contact', lang)}`],
    ['CV (PDF)', `${base(db)}/${profile.cv[0].file}`],
  ];
}

/**
 * What he is looking for and where, as plain lines. These are the words a
 * recruiter types into a search box or asks an assistant, stated openly.
 */
function lookingFor(profile, c, lang) {
  const a = profile.availability;
  if (!a.openToWork || !a.roles) return [];
  return [
    `**${c.contact.rolesTitle}:** ${a.roles[lang].join(', ')}`,
    `**${c.contact.areasTitle}:** ${a.areas[lang].join(', ')}`,
    `**${c.contact.availabilityTitle}:** ${c.contact.availableNow} (${a.arrangements[lang].join(', ')})`,
  ];
}

/**
 * The three things he offers, one line each, linked to the page that covers
 * it: the same cards the home page opens with, in the same words. The card
 * prints its parts on separate lines; here they are one line again.
 */
function offerLines(db, lang) {
  return homeOffers(db, lang).map((o) => `- [${o.title}](${base(db)}${pagePath(o.page, lang)}): ${o.text}`);
}

/**
 * What he offers, in full: the offers, each automation service with the
 * systems that back it, how a project runs and how it is priced, what a
 * website client gets, what a website costs and where he works, then the
 * page of each service as that page says it.
 *
 * robots.txt sends AI agents to these files instead of the pages, so what the
 * service pages say has to be said here too. Every sentence is the pages' own
 * copy, read from the same keys, so the two cannot drift apart.
 */
function offerSection(db, lang) {
  const c = db.copy[lang];
  const L = [];

  L.push('## What he offers');
  L.push('');
  L.push(...offerLines(db, lang));
  L.push('');

  L.push(`### ${c.automation.title}`);
  L.push('');
  L.push(c.automation.lead);
  L.push('');
  for (const s of automationServices(db, lang)) {
    const systems = s.systems.map((w) => `${w.name[lang]} (${c.ui.status[w.status]})`).join(', ');
    L.push(`- **${s.title}.** ${s.body} **${c.automation.systemsTitle}:** ${systems}`);
  }
  L.push('');
  L.push(`**${c.automation.processTitle}**`);
  L.push('');
  c.automation.process.forEach((step, i) => L.push(`${i + 1}. ${step}`));
  L.push('');
  L.push(c.automation.pricing);
  L.push('');

  L.push(`### ${c.showcase.title}`);
  L.push('');
  L.push(c.showcase.lead);
  L.push('');
  L.push(`**${c.showcase.offerTitle}**`);
  L.push('');
  // Each plan as the websites page prints it: the kind of site and its price,
  // then what that price buys, and for a plan that builds on the first, the
  // line that says so above its list.
  for (const p of websitePrices(db, lang)) {
    L.push(`**${p.label}: ${p.price}**`);
    L.push('');
    if (p.opens) {
      L.push(p.opens);
      L.push('');
    }
    for (const line of p.includes) L.push(`- ${line}`);
    L.push('');
  }
  L.push(`**${c.showcase.whereTitle}.** ${c.showcase.where}`);
  L.push('');

  for (const d of servicePages(db)) L.push(...serviceSection(db, lang, d));

  return L;
}

/**
 * One line for each piece of work behind a service, as its card prints it:
 * the name linked to its page, then for a system its status, its kind and
 * what starts it, for a client site what its owner does, and for a project
 * the role he had and its figures.
 */
function proofLine(db, lang, d) {
  const c = db.copy[lang];
  const x = d.entry;
  const link = `[${detailName(d, lang)}](${base(db)}${pagePath(d.page, lang)})`;
  if (d.kind === 'system') return `- ${link} (${c.ui.status[x.status]}, ${x.kind[lang]}): ${detailHeadline(d, lang)}. ${c.ui.trigger}: ${x.trigger[lang]}.`;
  if (d.kind === 'site') return `- ${link}: ${x.role[lang]}`;
  const figures = (x.metrics ?? []).map((m) => `${m.value} ${m.label[lang]}`).join(' · ');
  return `- ${link} (${x.category[lang]}): ${x.role[lang]}${figures ? `. ${figures}` : ''}`;
}

/**
 * A service, as its page says it: the lead and the address, what a client
 * gets, how it goes, the work behind it, the questions and how it is priced.
 * A plan is printed with what it buys, as on the page.
 */
function serviceSection(db, lang, d) {
  const c = db.copy[lang];
  const s = c.services;
  const t = d.text[lang];
  const L = [];
  L.push(`### ${t.name}`);
  L.push('');
  L.push(t.lead);
  L.push('');
  L.push(`**Page.** ${base(db)}${pagePath(d.page, lang)}`);
  L.push('');
  L.push(`**${s.getsTitle}**`);
  L.push('');
  for (const line of t.gets) L.push(`- ${line}`);
  L.push('');
  if (t.getsNote) {
    L.push(t.getsNote);
    L.push('');
  }
  L.push(`**${s.stepsTitle}**`);
  L.push('');
  t.steps.forEach((step, i) => L.push(`${i + 1}. ${step}`));
  L.push('');
  L.push(`**${s.workTitle}**`);
  L.push('');
  L.push(t.workLead);
  L.push('');
  for (const proof of serviceProofs(db, d)) L.push(proofLine(db, lang, proof));
  if (t.example) L.push(`- **${t.example.title}.** ${t.example.body}`);
  L.push('');
  L.push(`**${s.faqTitle}**`);
  L.push('');
  for (const f of t.faq) {
    L.push(`**${f.q}**`);
    L.push('');
    L.push(f.a);
    L.push('');
  }
  L.push(`**${s.pricingTitle}**`);
  L.push('');
  if (d.entry.pricing === 'plans') {
    for (const p of websitePrices(db, lang)) L.push(`- **${p.label}: ${p.price}.** ${[p.opens, ...p.includes].filter(Boolean).join(' ')}`);
  } else if (d.entry.pricing === 'automation') {
    L.push(c.automation.pricing, ...(t.pricing ?? []));
  } else {
    L.push(...t.pricing);
    // "words" is priced in its own sentences alone; "link" also leads to the prices.
    if (d.entry.pricing === 'link') {
      const words = homeOffers(db, lang).find((o) => o.page === 'showcase' && o.prices)?.prices;
      L.push(`${words} ${base(db)}${pagePath('showcase', lang)}#${PRICES_ANCHOR}`);
    }
  }
  L.push('');
  return L;
}

/** `year` may be a shared string or `{en, ar}` when the wording differs. */
const yearOf = (y, lang) => (y && typeof y === 'object' ? y[lang] : y);

export function buildLlmsTxt(db, lang = 'en') {
  const { profile, copy } = db;
  const c = copy[lang];
  const b = base(db);
  const L = [];

  L.push(`# ${profile.name[lang]}`);
  L.push('');
  // The summary a model keeps if it reads nothing else: what he does, where,
  // what he is looking for, what a website costs and how to reach him.
  const prices = websitePrices(db, lang).map((p) => `${p.label}, ${p.price}`).join('; ');
  L.push(`> ${c.home.headline}. Based in ${profile.location.city[lang]}, ${profile.location.country[lang]}. ${c.home.availability} ${c.showcase.pricesTitle}: ${prices}. ${c.automation.pricing} Email ${profile.email}, WhatsApp ${whatsappUrl(profile)}.`);
  L.push('');
  // Every spelling people actually type, so a model that meets any of them
  // resolves it to this same person.
  if (profile.nameVariants?.length) {
    L.push(`Also known as: ${profile.nameVariants.join(' · ')}`);
    L.push('');
  }
  L.push(c.home.intro);
  L.push('');
  const wanted = lookingFor(profile, c, lang);
  if (wanted.length) {
    L.push(...wanted.map((line) => `- ${line}`));
    L.push('');
  }

  L.push('## What he offers');
  L.push('');
  L.push(...offerLines(db, lang));
  L.push('');

  // A page for each service, named the way a buyer asks for it, in the order
  // of data/services.json. Its lists and questions are in llms-full.txt.
  const services = servicePages(db);
  if (services.length) {
    L.push('## A page for each service');
    L.push('');
    for (const d of services) L.push(`- [${detailName(d, lang)}](${b}${pagePath(d.page, lang)}): ${d.text[lang].lead}`);
    L.push('');
  }

  L.push('## Start here');
  L.push('');
  for (const page of PAGES) {
    const name = page === '' ? c.nav.home : c.nav[page];
    L.push(`- [${name}](${b}${pagePath(page, 'en')})`);
  }
  L.push(`- [النسخة العربية](${b}/): the same site, Arabic-first, served at the root`);
  L.push('');

  // Each project, each automation system and each client website has an
  // address of its own, with its full description. One line each: the name,
  // linked, and what it is.
  L.push('## A page for each project, system and website');
  L.push('');
  for (const d of detailPages(db)) {
    L.push(`- [${detailName(d, lang)}](${b}${pagePath(d.page, lang)}): ${detailHeadline(d, lang)}`);
  }
  L.push('');

  L.push('## Projects');
  L.push('');
  for (const p of db.projects) {
    // A product in private beta says so; one without an address of its own links to its page.
    const status = productStatus(db, p);
    L.push(`- [${p.name}](${p.url ?? `${b}${projectHref(p, lang)}`}) (${yearOf(p.year, lang)}${status ? `, ${c.ui.status[status]}` : ''}): ${p.tagline[lang]}`);
  }
  L.push('');

  L.push('## Automation systems');
  L.push('');
  for (const w of db.workflows) {
    // The search line of its page; the full summary is in llms-full.txt.
    L.push(`- ${w.name[lang]} (${yearOf(w.year, lang)}, ${c.ui.status[w.status]}): ${w.headline?.[lang] ?? w.kind[lang]}`);
  }
  L.push('');

  L.push('## Websites he designed and built');
  L.push('');
  for (const x of db.showcase.sites) {
    // Name and role; the visual idea of each site is told in llms-full.txt.
    const url = siteLink(db, x);
    L.push(`- ${url ? `[${x.name[lang]}](${url})` : x.name[lang]}: ${x.role[lang]}`);
  }
  L.push(`- [${db.showcase.lab.name[lang]}](${db.showcase.lab.url}): ${db.showcase.lab.count} ${db.showcase.lab.countLabel[lang]}. ${db.showcase.lab.tagline[lang]}`);
  L.push('');

  L.push('## Experience');
  L.push('');
  for (const g of byCompany(db.experience)) {
    const roles = g.roles.map((e) => `${e.role[lang]} (${period(e.start, e.end, c)})`);
    L.push(
      g.roles.length === 1
        ? `- ${g.roles[0].role[lang]}, ${companyName(g.company, lang)} (${period(g.start, g.end, c)})`
        : `- ${companyName(g.company, lang)} (${period(g.start, g.end, c)}): ${roles.join('; ')}`,
    );
  }
  L.push('');
  L.push(`${c.home.workedWithTitle}: ${db.workedWith.map((w) => companyName(w.name, lang)).join(', ')}.`);
  L.push('');

  L.push('## Machine-readable');
  L.push('');
  L.push(`- [Full profile as markdown](${b}/llms-full.txt): everything on this site in one document`);
  L.push(`- [Profile JSON](${b}/api/profile.json): identity, links, what he is looking for, services and prices`);
  L.push(`- [Projects JSON](${b}/api/projects.json): projects and workflows`);
  L.push(`- [Résumé (JSON Resume standard)](${b}/api/resume.json)`);
  L.push(`- [MCP server](${b}/mcp/README.md): a local MCP server (stdio), run from the public repository, that answers questions about this profile as tools`);
  L.push('');

  L.push('## Contact');
  L.push('');
  for (const [k, v] of contactLines(db, lang)) L.push(`- ${k}: ${v}`);
  // His profiles. A product link is not a way to reach him, so it stays under Projects.
  for (const s of profile.sameAs.filter((x) => x.url && x.contactChannel !== false)) {
    L.push(`- ${s.platform}: ${s.url}`);
  }
  L.push('');

  return L.join('\n');
}

export function buildLlmsFullTxt(db, lang = 'en') {
  const { profile, copy } = db;
  const c = copy[lang];
  const L = [];

  L.push(`# ${profile.name[lang]}: complete profile`);
  L.push('');
  L.push(`> ${profile.headline[lang]}`);
  L.push('');
  if (profile.nameVariants?.length) {
    L.push(`**Also known as:** ${profile.nameVariants.join(' · ')}`);
  }
  L.push(`**Location:** ${profile.location.city[lang]}, ${profile.location.region[lang]}, ${profile.location.country[lang]}`);
  for (const [k, v] of contactLines(db, lang)) L.push(`**${k}:** ${v}`);
  L.push(`**Languages:** ${profile.languages.map((l) => `${l.name[lang]} (${l.level[lang]})`).join(', ')}`);
  L.push(...lookingFor(profile, c, lang));
  L.push('');
  L.push('**Links:**');
  for (const s of profile.sameAs.filter((x) => x.url)) L.push(`- ${s.platform}: ${s.url}`);
  L.push('');

  L.push('## About');
  L.push('');
  for (const para of c.about.body) { L.push(para); L.push(''); }

  L.push(...offerSection(db, lang));

  L.push('## How he works');
  L.push('');
  for (const p of c.about.principles) {
    L.push(`### ${p.title}`);
    L.push('');
    L.push(p.body);
    L.push('');
  }

  L.push('## Projects');
  L.push('');
  for (const p of db.projects) {
    L.push(`### ${p.name} (${yearOf(p.year, lang)})`);
    L.push('');
    L.push(`*${p.category[lang]}*: ${p.tagline[lang]}`);
    L.push('');
    L.push(`**Problem.** ${p.problem[lang]}`);
    L.push('');
    L.push(`**${p.credit === 'contributor' ? 'What he did' : 'What he built'}.** ${p.built[lang]}`);
    L.push('');
    L.push(`**Role.** ${p.role[lang]}`);
    L.push('');
    if (p.metrics?.length) {
      L.push(`**Numbers.** ${p.metrics.map((m) => `${m.value} ${m.label[lang]}`).join(' · ')}`);
      L.push('');
    }
    L.push(`**Stack.** ${p.stack.join(', ')}`);
    L.push('');
    // A product in private beta is not called live, here as on its page.
    if (p.url) { L.push(`**${productStatus(db, p) === 'beta' ? c.ui.status.beta : 'Live'}.** ${p.url}`); L.push(''); }
    if (p.context) { L.push(`**Context.** ${p.context[lang]}`); L.push(''); }
    L.push(`**Page.** ${base(db)}${projectHref(p, lang)}`);
    L.push('');
  }

  L.push('## Automation systems');
  L.push('');
  for (const w of db.workflows) {
    L.push(`### ${w.name[lang]} (${yearOf(w.year, lang)})`);
    L.push('');
    L.push(`*${w.kind[lang]}* · ${c.ui.status[w.status]}${w.workflowCount ? ` · ${w.workflowCount} n8n ${w.workflowCount === 1 ? c.ui.workflowUnit : c.ui.workflowsUnit}` : ''} · trigger: ${w.trigger[lang]}`);
    if (w.flow) {
      L.push('');
      L.push(`**Flow.** ${w.flow.nodes.map((n) => n.label[lang]).join(' → ')}`);
    }
    L.push('');
    L.push(w.summary[lang]);
    L.push('');
    L.push(`**Services.** ${w.services.join(', ')}`);
    L.push('');
    for (const h of w.highlights[lang]) L.push(`- ${h}`);
    L.push('');
    L.push(`**Outcome.** ${w.outcome[lang]}`);
    L.push('');
    // Its own page, or the page of the product it is the engine of.
    if (hasDetail(db, w)) {
      L.push(`**Page.** ${base(db)}${systemHref(db, w, lang)}`);
      L.push('');
    }
  }

  L.push('## Websites he designed and built');
  L.push('');
  for (const x of db.showcase.sites) {
    L.push(`### ${x.name[lang]}: ${x.role[lang]}`);
    L.push('');
    L.push(x.concept[lang]);
    L.push('');
    for (const h of x.highlights[lang]) L.push(`- ${h}`);
    L.push('');
    const url = siteLink(db, x);
    if (url) { L.push(`**Live.** ${url}`); L.push(''); }
    // Its page on this site. A copy closed to AI crawlers keeps its own
    // address out of these files; the page about it is not that copy.
    L.push(`**Page.** ${base(db)}${siteHref(x, lang)}`);
    L.push('');
  }
  L.push(`### ${db.showcase.lab.name[lang]}`);
  L.push('');
  L.push(`${db.showcase.lab.count} ${db.showcase.lab.countLabel[lang]}. ${db.showcase.lab.tagline[lang]} ${db.showcase.lab.url}`);
  L.push('');

  L.push('## Experience');
  L.push('');
  for (const g of byCompany(db.experience)) {
    // Several roles at one employer: one tenure, each role inside it.
    const nested = g.roles.length > 1;
    if (nested) {
      L.push(`### ${companyName(g.company, lang)}`);
      L.push('');
      L.push(`${period(g.start, g.end, c)} · ${g.roles[0].location[lang]}`);
      L.push('');
    }
    for (const e of g.roles) {
      L.push(nested ? `#### ${e.role[lang]}` : `### ${e.role[lang]}, ${companyName(e.company, lang)}`);
      L.push('');
      L.push(nested ? `${period(e.start, e.end, c)} · ${e.type[lang]}` : `${period(e.start, e.end, c)} · ${e.location[lang]} · ${e.type[lang]}`);
      L.push('');
      for (const bullet of e.bullets[lang]) L.push(`- ${bullet}`);
      L.push('');
    }
  }

  L.push('## Education and awards');
  L.push('');
  for (const cr of db.credentials.filter((x) => x.kind !== 'certification')) {
    L.push(`- **${cr.name[lang]}**, ${cr.issuer} (${cr.issued})`);
  }
  L.push('');

  L.push('## Certifications');
  L.push('');
  for (const cr of db.credentials.filter((x) => x.kind === 'certification')) {
    L.push(`- **${cr.name[lang]}**, ${cr.issuer} (${cr.issued})${cr.credentialId ? ` · ID ${cr.credentialId}${cr.url ? `, ${cr.url}` : ''}` : ''}`);
  }
  L.push('');

  L.push('## Skills');
  L.push('');
  for (const g of db.skills) {
    L.push(`**${g.category[lang]}.** ${g.items.join(', ')}`);
    L.push('');
  }

  L.push('## Recommendations');
  L.push('');
  for (const t of db.testimonials) {
    L.push(`### ${t.author}, ${t.title[lang]}`);
    L.push('');
    L.push(`*${t.relationship[lang]}, ${t.date}*`);
    L.push('');
    L.push(`> ${t.quote[lang]}`);
    L.push('');
  }

  L.push('## Frequently asked');
  L.push('');
  for (const f of c.about.faq) {
    L.push(`**${f.q}**`);
    L.push('');
    L.push(f.a);
    L.push('');
  }

  return L.join('\n');
}
