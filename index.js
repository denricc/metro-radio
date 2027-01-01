// 新城電台串流中轉（Cloudflare Worker）
// 用法：/metro/finance.m3u8  /metro/info.m3u8  /metro/plus.m3u8
const STATIONS = {
  finance: "https://1716664847.rsc.cdn77.org/1716664847/tracks-a1/mono.ts.m3u8",
  info: "https://1603884249.rsc.cdn77.org/1603884249/tracks-a1/mono.ts.m3u8",
  plus: "https://1946218710.rsc.cdn77.org/1946218710/tracks-a1/mono.ts.m3u8"
};

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const parts = url.pathname.split("/").filter(Boolean);

    // /metro/<station>.m3u8 -> 取得播放清單，改寫片段連結經中轉
    if (parts[0] === "metro" && parts[1] && parts[1].endsWith("-master.m3u8")) { const key=parts[1].replace("-master.m3u8",""); return new Response("#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=100000,CODECS=\"mp4a.40.5\"\n/metro/"+key+".m3u8\n",{headers:{"Content-Type":"application/vnd.apple.mpegurl","Access-Control-Allow-Origin":"*"}}); }
    if (parts[0] === "metro" && parts[1] && parts[1].endsWith(".m3u8")) {
      const key = parts[1].replace(".m3u8", "");
      const upstream = STATIONS[key];
      if (!upstream) return new Response("unknown station", { status: 404 });
      const res = await fetch(upstream, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!res.ok) return new Response("upstream error", { status: 502 });
      let text = await res.text();
      text = text.replace(/^#EXT-X-PROGRAM-DATE-TIME:.*$/gm, "").replace("#EXT-X-VERSION:3", "#EXT-X-VERSION:2");
      const base = upstream.substring(0, upstream.lastIndexOf("/") + 1);
      text = text.split("\n").map(line => {
        line = line.trim();
        if (!line || line.startsWith("#")) return line;
        const abs = line.startsWith("http") ? line : base + line;
        return url.origin + "/seg/audio.ts?u=" + encodeURIComponent(abs);
      }).join("\n");
      return new Response(text, {
        headers: {
          "Content-Type": "application/vnd.apple.mpegurl",
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-cache"
        }
      });
    }

    // /seg?u=<片段網址> -> 中轉音訊片段
    if (parts[0] === "seg") {
      const target = url.searchParams.get("u");
      if (!target || !target.includes(".rsc.cdn77.org/")) {
        return new Response("bad segment", { status: 400 });
      }
      const res = await fetch(target, { headers: { "User-Agent": "Mozilla/5.0" } });
      return new Response(res.body, {
        status: res.status,
        headers: {
          "Content-Type": "audio/mp2t",
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-cache"
        }
      });
    }

    return new Response("Metro radio proxy OK. Use /metro/finance.m3u8, /metro/info.m3u8, /metro/plus.m3u8", {
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }
};
