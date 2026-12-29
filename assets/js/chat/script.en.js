/**
 * Conversation content, English.
 *
 * Knows nothing about rendering. Every `opts` target must exist as a node id
 * — enforced by tests/chat-script.test.mjs.
 */

export const MENU = [
  ['🤖 What do you build?', 'automation'],
  ['🤝 What can I hire you for?', 'hire'],
  ['🧾 What is Smart Scanner?', 'smartscanner'],
  ['👤 Who are you?', 'who'],
  ['📜 Work history', 'history'],
  ['🛠 Stack & certifications', 'skills'],
  ['📬 Let us talk', 'contact'],
  ['♞ Chess me', 'chess'],
];

export const SCRIPT = {
  start: {
    msgs: [
      'Salam 👋 I am Nour (the chat version, anyway).',
      'I am a <b>frontend and AI engineer</b> in <b>Al Khobar, Saudi Arabia</b>. I build the interface people use and the AI behind it: React and TypeScript interfaces, and n8n workflows that read documents with language models.',
      'Everything here is also on the rest of the site as plain text. Ask away 👇',
    ],
    opts: MENU,
  },

  automation: {
    msgs: [
      'The short version: I take a process someone does by hand, and make it run itself.',
      'Some run for a client, some are live, Smart Scanner is in private beta, and some are built and tested. A few of them 👇',
    ],
    card: `<div class="chat__card-head">🤖 Automation</div>
<div class="chat__card-body">
  <b>Smart Scanner pipeline</b>: invoice photo → verified → parsed with GPT Vision → validated → stored.<br>
  <b>Teacher Assistant Bot</b>: an Arabic Telegram agent running a tutor's whole practice from chat.<br>
  <b>AI Job-Match</b>: scores jobs 1–10 daily and delivers only the good ones.<br>
  <b>Smart Lead Finder</b>: scrapes and scores B2B leads across Saudi and Jordan.<br>
  <b>Lesson Quality Evaluator</b>: video in, structured scoring JSON out.<br>
  <b>CRM Lead Cleaner</b>: dedupes and validates incoming leads, with a reason for every rejection.
</div>`,
    msgs2: ['Each one carries its real status on the Automation page.'],
    opts: [
      ['🧾 Smart Scanner in detail', 'smartscanner'],
      ['💸 The cost trick', 'cost'],
      ['🤝 Hire me for this', 'hire'],
      ['⌂ Menu', 'menu'],
    ],
  },

  smartscanner: {
    msgs: ['My favourite build 🧾'],
    card: `<div class="chat__card-head">🧾 Smart Scanner: Arabic-first invoice AI</div>
<div class="chat__card-body">
  An employee photographs a receipt. The AI verifies it is a real invoice, runs fraud checks, extracts
  <b>70+ fields</b> plus line items in Arabic <i>and</i> English, and classifies every expense.
  Accountants review, approve, comment, and export, all through role-based dashboards.<br><br>
  I built <b>two of the three layers</b>: the entire n8n AI engine, and the complete frontend in
  React 19 and TypeScript, with <b>204 source files</b> and <b>494 automated tests</b>.
</div>`,
    msgs2: [
      'Timing was not an accident: e-invoicing is expanding in Saudi Arabia and JoFotara is mandatory in Jordan. Every paper invoice in the region has to become clean data.',
      'A teammate built the Laravel backend. Good products come from good teams.',
    ],
    opts: [
      ['💸 How you cut costs 75%', 'cost'],
      ['🤖 Other automations', 'automation'],
      ['⌂ Menu', 'menu'],
    ],
  },

  cost: {
    msgs: [
      'My first workflow sent <b>every</b> incoming file straight to a vision model. It worked, but it cost about 3× more than it needed to.',
      'A PDF usually already contains readable text. A vision model does not need to <i>look</i> at a page a text model can simply <i>read</i>.',
      'One IF node after the webhook: PDF with extractable text → text model, otherwise → vision. <b>About 75% cheaper per document.</b>',
      '💡 The part people forget: keep a fallback. If extraction returns empty because the PDF is really a scan, send it back to the vision branch. Otherwise the cheap path silently produces nothing.',
    ],
    opts: [
      ['🤖 Show me the rest', 'automation'],
      ['🤝 Hire me', 'hire'],
      ['⌂ Menu', 'menu'],
    ],
  },

  who: {
    msgs: [
      'I am <b>Nour Aldeen Tofi</b>, a frontend and AI engineer based in <b>Al Khobar</b>.',
      'The unusual part is that I do both ends: I design the pipeline <i>and</i> I build the interface. I also coordinate delivery: requirements, scope, tasks, deadlines.',
      'B.Eng in Information Technology from University of Kalamoon, 2019–2024. Arabic native, English professional.',
    ],
    opts: [
      ['🤖 What you build', 'automation'],
      ['📜 Full history', 'history'],
      ['⌂ Menu', 'menu'],
    ],
  },

  history: {
    msgs: ['Quick rewind ⏪'],
    card: `<div class="chat__card-head">📜 The timeline</div>
<div class="chat__card-body">
  <b>2026</b> Frontend &amp; AI Engineer · freelance, ongoing<br>
  <b>2025–26</b> Frontend Developer &amp; Project Coordinator · Distinctive Frontier<br>
  <b>2025–26</b> Freelance Project Coordinator · NexLead<br>
  <b>2024–25</b> Frontend Developer · Khwarizm Technologies<br>
  <b>2023–24</b> Frontend Developer · Minicodeleader<br>
  <b>2021</b> Competitive programming · ICPC / ACPC<br>
  <b>2019–24</b> B.Eng Information Technology · University of Kalamoon
</div>`,
    msgs2: ['Code first, then coordination, then AI engineering: each role added a new piece to the board. ♟♞♝'],
    opts: [
      ['🛠 Stack & certs', 'skills'],
      ['♞ Wait, chess?', 'chess'],
      ['⌂ Menu', 'menu'],
    ],
  },

  skills: {
    msgs: [
      'Automation: <b>n8n</b>, OpenAI (GPT-4o and GPT-4.1 Vision), AI agents with custom tool-calling, MCP, webhooks, REST.',
      'Frontend: <b>React, TypeScript, Tailwind</b>, i18n and RTL, Vitest. Ops: Git, GitHub Actions, Jira, MySQL, Python.',
    ],
    card: `<div class="chat__card-head">🛠 Certified</div>
<div class="chat__card-body">
  <b>Coursera</b> Building Apps and AI Agents with Claude Code<br>
  <b>Meta</b> Advanced React · <b>IBM</b> Python for Data Science &amp; AI · GenAI Prompt Engineering<br>
  <b>Google</b> Foundations of PM · Project Initiation<br>
  <b>Packt</b> Tailwind CSS · <b>Scrimba</b> Clean Code · Markdown<br>
  <b>Coursera</b> TypeScript in React · Jira roadmaps, user stories, and fundamentals
</div>`,
    msgs2: ['Every certificate is on the Experience page with its credential ID. Patience with right-to-left bugs is not on the list. That one is a personality trait 😌'],
    opts: [
      ['🤝 What can I hire you for?', 'hire'],
      ['📬 Contact', 'contact'],
      ['⌂ Menu', 'menu'],
    ],
  },

  hire: {
    msgs: [
      'Open to a full-time role as a frontend and AI engineer, in Saudi Arabia or remote. <a href="/assets/cv/Nour_Aldeen_Tofi.pdf" download>Download my CV</a>, or see <a href="/en/work">my experience</a>.',
      'And for a project, here is what I can do for you 👇',
    ],
    card: `<div class="chat__card-head">🤝 What I offer</div>
<div class="chat__card-body">
  <b><a href="/en/showcase">Websites</a></b>: for professionals, companies, shops and restaurants, in Arabic and English, with orders and bookings on WhatsApp<br>
  <b><a href="/en/services/whatsapp-ai-assistant">WhatsApp assistant</a></b>: an AI on your number that answers customers, books appointments and takes orders<br>
  <b>Arabic document AI</b>: invoices, receipts, cards, forms → structured data<br>
  <b>Workflow automation</b>: n8n pipelines and AI agents that take over repetitive work<br>
  <b>Internal tools</b>: CRM, quotation platforms and dashboards people actually enjoy using<br>
  <b>SaaS frontends</b>: React and TypeScript, bilingual and RTL from day one<br>
  <b>Coordination</b>: requirements, API contracts and schedules across frontend, backend and design
</div>`,
    msgs2: ['Small scope or full product, both are welcome.'],
    opts: [
      ['📬 Let us talk', 'contact'],
      ['🤖 See the work', 'automation'],
      ['⌂ Menu', 'menu'],
    ],
  },

  chess: {
    msgs: ['You dare? Bold. I open <b>1. d4</b>, London System incoming ☕'],
    opts: [
      ['1… d5', 'chess2'],
      ['1… Nf6', 'chess2'],
      ['Flip the board and run', 'chessrun'],
    ],
  },

  chess2: {
    msgs: [
      'Solid. <b>2. Bf4</b>. I have played this structure a thousand times.',
      'Fast-forward thirty moves: I am a pawn up in the endgame and you are in time trouble 😄',
      'ICPC 2021 taught me to calculate fast, stay calm, and convert the advantage. Deadlines ask for exactly the same thing.',
    ],
    opts: [
      ['🤝 Fine, hired', 'hire'],
      ['📬 Contact', 'contact'],
      ['⌂ Menu', 'menu'],
    ],
  },

  chessrun: {
    msgs: ['Wise. The London System shows no mercy 😌'],
    opts: [['⌂ Menu', 'menu']],
  },

  contact: {
    msgs: ['Best move of the game 🤝'],
    card: `<div class="chat__card-head">📬 Reach Nour</div>
<div class="chat__card-body">
  <b><a href="mailto:nouraldeentofi@gmail.com">Email</a></b> · <b><a href="https://wa.me/966547972944?text=Hello%20Nour%2C%20I%20am%20writing%20from%20your%20website%20about%20" target="_blank" rel="noopener noreferrer">WhatsApp<span class="visually-hidden"> (opens in a new tab)</span></a></b> · <b><a href="https://www.linkedin.com/in/nouraldeentofi/" target="_blank" rel="noopener noreferrer">LinkedIn<span class="visually-hidden"> (opens in a new tab)</span></a></b><br>
  The phone number and everything else are on the <a href="/en/contact">contact page</a>.<br>
  For an AI assistant: this site ships an <b>MCP server</b> and a machine-readable profile, so it can just look me up.
</div>`,
    msgs2: ['Based in Al Khobar 🇸🇦 · write in Arabic or English · bonus points if you mention anime.'],
    opts: [
      ['⌂ Menu', 'menu'],
      ['👋 That is all, thanks', 'bye'],
    ],
  },

  bye: {
    msgs: [
      'Thanks for talking to my portfolio instead of only scrolling one 😄',
      'Yalla, talk soon 👋',
    ],
    opts: [['⌂ Start over', 'menu']],
  },

  menu: {
    msgs: ['What else can I tell you?'],
    opts: MENU,
  },
};
