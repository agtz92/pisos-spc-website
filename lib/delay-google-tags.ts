/**
 * Delays the Google tag loaders (gtag.js / gtm.js) pasted in CMS → Custom Code.
 *
 * Together they weigh ~500 KB of JS and compete with hydration and LCP. The
 * HTML is rewritten on the server so those <script> tags arrive inert
 * (`type="text/plain"`), and a tiny inline loader activates them on the first
 * interaction or DELAY_MS after the `load` event, whichever comes first.
 *
 * Only the loaders are delayed: the inline `gtag(...)` stub keeps running right
 * away and queues into `dataLayer`. Any other vendor's snippet is untouched.
 *
 * NOT delayed (loads immediately, as before):
 * - Visits with an ad-click or tag-debug param in the URL, and visitors with a
 *   Google Ads click cookie (`_gcl_*`). Otherwise an SPA navigation could drop
 *   the gclid, or a fast WhatsApp tap could miss its conversion listener.
 */

const DELAY_MS = 5_000;
const MARKER = 'data-delayed-google-tag';

const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const TYPE_RE = /\stype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
const LOADER_URL_RE = /googletagmanager\.com\/(?:gtag\/js|gtm\.js)/i;

function delayScripts(html: string): string {
  return html.replace(SCRIPT_RE, (tag, attrs: string, body: string) => {
    if (!LOADER_URL_RE.test(attrs) && !LOADER_URL_RE.test(body)) return tag;
    const type = TYPE_RE.exec(attrs);
    const typeValue = type ? (type[1] ?? type[2] ?? type[3] ?? '') : '';
    // JSON, templates, modules… are not classic scripts — leave them alone.
    if (typeValue && !/javascript/i.test(typeValue)) return tag;
    return `<script type="text/plain" ${MARKER}${attrs.replace(TYPE_RE, '')}>${body}</script>`;
  });
}

// Scripts inserted through the DOM execute; the inert originals stay untouched.
// `done` is keyed by content, not by node: if React re-creates the custom-code
// markup on the client, the same loader must not run twice.
const LOADER = `<script>(function(){
var d=document,w=window,done={},events=['pointerdown','touchstart','keydown','scroll','wheel','mousemove'];
function activate(){
var list=d.querySelectorAll('script[${MARKER}]');
for(var i=0;i<list.length;i++){var o=list[i],k=o.src||o.text;if(done[k])continue;done[k]=1;var n=d.createElement('script');
for(var j=0;j<o.attributes.length;j++){var a=o.attributes[j];if(a.name!=='type'&&a.name!=='${MARKER}')n.setAttribute(a.name,a.value);}
if(o.nonce)n.nonce=o.nonce;if(!o.src)n.text=o.text;d.head.appendChild(n);}
}
function start(){
events.forEach(function(e){w.removeEventListener(e,start,true);});
activate();
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',activate,{once:true});
}
if(/[?&](gclid|gbraid|wbraid|dclid|gad_source|gtm_debug|gtm_preview|_dbg)=/.test(w.location.search)||/(^|;\s*)_gcl_(aw|dc|gb|ag|gs)=/.test(d.cookie)){start();return;}
events.forEach(function(e){w.addEventListener(e,start,{capture:true,passive:true});});
function arm(){setTimeout(start,${DELAY_MS});}
if(d.readyState==='complete')arm();else w.addEventListener('load',arm,{once:true});
})();</script>`;

export interface CustomCode {
  head: string;
  bodyStart: string;
  bodyEnd: string;
}

export function delayGoogleTags(code: CustomCode): CustomCode {
  const delayed: CustomCode = {
    head: delayScripts(code.head),
    bodyStart: delayScripts(code.bodyStart),
    bodyEnd: delayScripts(code.bodyEnd),
  };
  const changed =
    delayed.head !== code.head ||
    delayed.bodyStart !== code.bodyStart ||
    delayed.bodyEnd !== code.bodyEnd;
  if (!changed) return code;
  return { ...delayed, head: `${delayed.head}\n${LOADER}` };
}
