// Site-wide words and switches. Text follows V's mockup with the changes in SPEC.md section 7.
// SITE_ANALYTICS_TOKEN and SITE_CODE_URL are set only for a release (batches 4 and 5): without them the
// analytics snippet, its privacy line and the "How this site is built" link are left out.
export default {
  name: 'Hariharan Mohan',
  title: 'Hariharan Mohan: AI builds, product, and UI and UX design',
  role: 'AI product builder: document Q&A, automation, agents and AI apps',
  does: 'I build AI tools from scratch and test each one before it ships. Product management and UI and UX design come with every build.',
  hire: 'To work with me, send a message on the platform where you found me.',
  fine: 'Samples are mock projects with made-up data, built to show how I work.',
  privacy: 'Visits are counted by Cloudflare Web Analytics, without cookies.',
  analyticsToken: process.env.SITE_ANALYTICS_TOKEN ?? '',
  codeUrl: process.env.SITE_CODE_URL ?? '',
  sampleNote: 'Sample projects with made-up data, each designed, built and tested end to end. Each ticked line held in every case of its release run, on the model its case study names.',
  facts: [
    { key: 'Product', line: 'About 5 years: Provakil, then Avanti Finance', proof: 'Provakil from 2021, software for enterprise legal teams. Then Avanti Finance, a fintech lender in India: Senior Product Manager from April 2025 to November 2026, on systems that risk and operations teams use every day.' },
    { key: 'Design', line: 'B.Arch, IIT Kharagpur; I design each build', proof: "Trained as an architect. At Provakil I designed a low-code configurator that cut client deployment time by 75%. Each sample's screens are my own design." },
    { key: 'AI study', line: 'SMU Master of IT in Business (AI), from 2027', proof: 'Master of IT in Business, AI track, at Singapore Management University, from January 2027.' },
  ],
  how: [
    { h: 'Spec first', p: 'We agree in plain words what done means before any code.' },
    { h: 'Tests first', p: 'Known cases with pass marks; you see every result, misses included.' },
    { h: 'Your model, your keys', p: 'OpenAI, Claude or another provider can be swapped in.' },
    { h: 'Cost caps and handover', p: 'Caps, a cost estimate and a handover your team can run.' },
  ],
  aboutAfter: 'I have also built a loan-risk rules engine with Claude Code. I have about five years in product. At Provakil from 2021, on software for enterprise legal teams, I designed a low-code configurator that cut client deployment time by 75%. At Avanti Finance, a fintech lender in India, I was Senior Product Manager from April 2025 to November 2026, shipping systems that risk and operations teams use every day. Trained as an architect at IIT Kharagpur. From January 2027 I study for a Master of IT in Business (AI track) at Singapore Management University.',
};
