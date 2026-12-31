// Counts which stories are opened and finished, through the GoatCounter script that scripts/make_site.py puts on every
// published page. No cookies. Where that script is missing or blocked, nothing happens.
const sent = new Set();
let waiting = [],
  tries = 0;
function send() {
  if (window.goatcounter?.count) {
    waiting.forEach((event) => window.goatcounter.count(event));
    waiting = [];
  } else if (tries++ < 20) setTimeout(send, 1000);
  else waiting = [];
}
export function count(name, title) {
  if (sent.has(name) || !document.querySelector('script[data-goatcounter]')) return;
  sent.add(name);
  waiting.push({ path: `west-ham-${name}`, title, event: true });
  if (waiting.length === 1) send();
}
