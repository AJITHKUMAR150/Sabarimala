// Reads the free Google News RSS feed for Sabarimala. No API key or signup needed.
const FEED = "https://news.google.com/rss/search?q=Sabarimala+when:2d&hl=en-IN&gl=IN&ceid=IN:en";

const decode = s => (s || "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const tag = (x, t) => { const m = x.match(new RegExp("<" + t + "[^>]*>([\\s\\S]*?)</" + t + ">")); return m ? decode(m[1]) : ""; };


// Crowd signal: counts rush-related headlines from the last 24 hours. It is a media signal, not a measurement.
const HIGH = /heavy rush|huge rush|unprecedented rush|rush continues|long queue|hours-long|hours long|waits? for hours|packed|suspend|stopped at|restrict|barricade|crowd control|crush|stampede/i;
const EASE = /less rush|rush eases|eased|smooth|no rush|normal(cy)?|fewer pilgrims/i;
const PLACES = { nilakkal: /nilakkal/i, pamba: /pamba/i, sannidhanam: /sannidhanam|18 steps|darshan|marakoottam/i };
function crowd(items) {
  const cut = Date.now() - 24 * 3600 * 1000;
  const recent = items.filter(i => i.publishedAt && new Date(i.publishedAt).getTime() >= cut);
  const score = list => {
    const hi = list.filter(i => HIGH.test(i.title) && !EASE.test(i.title)).length;
    const lo = list.filter(i => EASE.test(i.title)).length;
    return { level: hi >= 2 && hi > lo ? "very" : hi >= 1 && hi >= lo ? "busy" : lo > 0 ? "easing" : "none", reports: hi };
  };
  const out = { overall: score(recent), basedOn: recent.length, asOf: new Date().toISOString() };
  Object.keys(PLACES).forEach(k => { out[k] = score(recent.filter(i => PLACES[k].test(i.title))); });
  return out;
}

exports.handler = async () => {
  try {
    const res = await fetch(FEED, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error("Feed returned " + res.status);
    const xml = await res.text();
    const seen = new Set();
    const items = (xml.match(/<item>[\s\S]*?<\/item>/g) || []).map(it => {
      const source = tag(it, "source");
      let title = tag(it, "title");
      if (source && title.endsWith(" - " + source)) title = title.slice(0, -(source.length + 3));
      const d = new Date(tag(it, "pubDate"));
      return { title, source, url: tag(it, "link"), publishedAt: isNaN(d) ? "" : d.toISOString() };
    }).filter(i => {
      const k = i.title.toLowerCase();
      if (!i.title || !i.url || seen.has(k)) return false;
      seen.add(k); return true;
    }).sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || "")).slice(0, 12);
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        // Everyone shares one fetch every 10 minutes.
        "Cache-Control": "public, max-age=0, s-maxage=600"
      },
      body: JSON.stringify({ items, crowd: crowd(items), fetchedAt: new Date().toISOString() })
    };
  } catch (e) {
    return { statusCode: 502, body: JSON.stringify({ error: String(e.message || e) }) };
  }
};
