const https = require("https");
const http = require("http");
const zlib = require("zlib");
const fs = require("fs");
const path = require("path");

const STORY_URL = process.argv[2] || "https://www.wattpad.com/story/67276926-the-last-virgin-standing";
const DELAY_MS = 1500; // delay between requests to be polite

function fetch(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https") ? https : http;
    client.get(
      url,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept-Encoding": "gzip, deflate",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const loc = res.headers.location.startsWith("http")
            ? res.headers.location
            : new URL(res.headers.location, url).href;
          return fetch(loc).then(resolve, reject);
        }

        // Handle compressed responses
        let stream = res;
        const encoding = res.headers["content-encoding"];
        if (encoding === "gzip") {
          stream = res.pipe(zlib.createGunzip());
        } else if (encoding === "deflate") {
          stream = res.pipe(zlib.createInflate());
        } else if (encoding === "br") {
          stream = res.pipe(zlib.createBrotliDecompress());
        }

        const chunks = [];
        stream.on("data", (chunk) => chunks.push(chunk));
        stream.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
        stream.on("error", reject);
      }
    ).on("error", reject);
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function stripHtml(html) {
  // Replace <br> and </p> with newlines, then strip remaining tags
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function getChapterList(storyUrl) {
  console.log(`Fetching story page: ${storyUrl}`);
  const html = await fetch(storyUrl);

  // Extract story title
  const titleMatch = html.match(/<title>([^<]+)<\/title>/);
  const storyTitle = titleMatch
    ? titleMatch[1].replace(/ - .+$/, "").trim()
    : "Unknown Story";

  // Extract chapter links from the table of contents
  const chapters = [];
  // Pattern: links like /237764262-the-last-virgin-standing-one
  const tocRegex = /href="\/(\d+)-[^"]*"[^>]*class="story-parts__part"[^>]*>[\s\S]*?<div[^>]*class="part__label"[^>]*>[\s\S]*?<div[^>]*>([^<]+)<\/div>/g;
  let match;
  while ((match = tocRegex.exec(html)) !== null) {
    chapters.push({ id: match[1], title: match[2].trim() });
  }

  // Fallback: try a simpler pattern
  if (chapters.length === 0) {
    const simpleRegex = /href="\/(\d+)-[^"]*"[^>]*>/g;
    const seen = new Set();
    while ((match = simpleRegex.exec(html)) !== null) {
      const id = match[1];
      if (!seen.has(id) && id.length > 6) {
        seen.add(id);
        chapters.push({ id, title: null });
      }
    }
  }

  // Fallback: extract from JSON data in page
  if (chapters.length === 0) {
    const jsonRegex = /"parts"\s*:\s*(\[[\s\S]*?\])\s*[,}]/;
    const jsonMatch = html.match(jsonRegex);
    if (jsonMatch) {
      try {
        const parts = JSON.parse(jsonMatch[1]);
        for (const part of parts) {
          chapters.push({ id: String(part.id), title: part.title || null });
        }
      } catch (e) {
        // ignore parse errors
      }
    }
  }

  return { storyTitle, chapters };
}

async function getChapterText(chapterId) {
  // Try fetching from the API first
  let fullText = "";
  let page = 1;
  while (true) {
    const url = `https://www.wattpad.com/apiv2/?m=storytext&id=${chapterId}&page=${page}`;
    const html = await fetch(url);
    if (!html || html.trim().length === 0 || html.includes('"error"')) break;
    const text = stripHtml(html);
    if (!text || text.length === 0) break;
    fullText += (fullText ? "\n\n" : "") + text;
    // Check if there's more pages - if page content is very short, likely done
    if (html.length < 200) break;
    page++;
    await sleep(500);
    // Safety: max 20 pages per chapter
    if (page > 20) break;
  }

  // If API failed, fall back to scraping the chapter page
  if (!fullText) {
    const pageHtml = await fetch(`https://www.wattpad.com/${chapterId}`);
    const storyTextMatch = pageHtml.match(/"storyText"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    if (storyTextMatch) {
      const decoded = storyTextMatch[1]
        .replace(/\\u003c/g, "<")
        .replace(/\\u003e/g, ">")
        .replace(/\\n/g, "\n")
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, "\\");
      fullText = stripHtml(decoded);
    } else {
      // Try extracting from <pre> or story content divs
      const contentMatch = pageHtml.match(/<pre[^>]*>([\s\S]*?)<\/pre>/);
      if (contentMatch) {
        fullText = stripHtml(contentMatch[1]);
      }
    }
  }

  return fullText;
}

function sanitizeFilename(name) {
  return name.replace(/[<>:"/\\|?*]/g, "_").replace(/\s+/g, " ").trim();
}

async function main() {
  try {
    const { storyTitle, chapters } = await getChapterList(STORY_URL);
    console.log(`\nStory: ${storyTitle}`);
    console.log(`Found ${chapters.length} chapters\n`);

    if (chapters.length === 0) {
      console.error("No chapters found. The page structure may have changed.");
      process.exit(1);
    }

    // Create output directory
    const outDir = path.join(__dirname, sanitizeFilename(storyTitle));
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }

    // Also build a combined file
    let combined = `# ${storyTitle}\n\n`;

    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      const chapterTitle = ch.title || `Chapter ${i + 1}`;
      console.log(`[${i + 1}/${chapters.length}] Downloading: ${chapterTitle} (id: ${ch.id})`);

      const text = await getChapterText(ch.id);
      if (!text) {
        console.warn(`  Warning: No text found for chapter ${chapterTitle}`);
        continue;
      }

      // Write individual chapter file
      const filename = `${String(i + 1).padStart(2, "0")}_${sanitizeFilename(chapterTitle)}.md`;
      const chapterMd = `# ${chapterTitle}\n\n${text}\n`;
      fs.writeFileSync(path.join(outDir, filename), chapterMd, "utf-8");
      console.log(`  Saved: ${filename} (${text.length} chars)`);

      // Append to combined
      combined += `## ${chapterTitle}\n\n${text}\n\n---\n\n`;

      if (i < chapters.length - 1) await sleep(DELAY_MS);
    }

    // Write combined file
    const combinedPath = path.join(outDir, `${sanitizeFilename(storyTitle)}_full.md`);
    fs.writeFileSync(combinedPath, combined, "utf-8");
    console.log(`\nDone! All chapters saved to: ${outDir}`);
    console.log(`Combined file: ${combinedPath}`);
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  }
}

main();
