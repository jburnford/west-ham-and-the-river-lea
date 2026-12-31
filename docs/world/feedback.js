// Readers report mistakes and send comments through a form kept by Google. Nothing is sent until they press Submit there.
const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSfJrr1wbomUp-0JcmSDv4CUtZ4FApXw7hWHUnyXUec-7g_jmA/viewform';
export const WORDS = 'Report a mistake or send feedback';
// `about` names the page or card, and starts the message for them.
export const feedback = (about) =>
  about ? `${FORM}?usp=pp_url&entry.2065892129=${encodeURIComponent(`About: ${about}\n\n`)}` : FORM;
