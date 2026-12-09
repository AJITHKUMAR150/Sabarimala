const FEED = "https://news.google.com/rss/search?q=Sabarimala+when:2d&hl=en-IN&gl=IN&ceid=IN:en";

const decode = s => (s || "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const tag = (x, t) => { const m = x.match(new RegExp("<" + t + "[^>]*>([\\s\\S]*?)</" + t + ">")); return m ? decode(m[1]) : ""; };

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
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=0, s-maxage=600" },
      body: JSON.stringify({ items, fetchedAt: new Date().toISOString() })
    };
  } catch (e) {
    return { statusCode: 502, body: JSON.stringify({ error: String(e.message || e) }) };
  }
};
