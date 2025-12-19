(() => {
  const getMetaDescription = () => {
    const tag = [...document.querySelectorAll("meta")]
      .find(m => m.getAttribute("name")?.toLowerCase() === "description");
    return tag ? tag.content : "";
  };

  const headingTree = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")]
    .map(h => ({
      level: h.tagName,
      text: h.innerText.trim()
    }));

  const getSchemaGrouped = () => {
    const groups = {
      FAQ: ["FAQPage"],
      HowTo: ["HowTo"],
      Breadcrumb: ["BreadcrumbList"],
      Product: ["Product"],
      Article: ["Article", "BlogPosting"],
      Organization: ["Organization"],
      Other: []
    };

    const result = {
      FAQ: [],
      HowTo: [],
      Breadcrumb: [],
      Product: [],
      Article: [],
      Organization: [],
      Other: []
    };

    document.querySelectorAll('script[type="application/ld+json"]').forEach(s => {
      try {
        const json = JSON.parse(s.innerText);
        const types = [];

        const scan = o => {
          if (!o) return;
          if (o["@type"]) types.push(o["@type"]);
          Object.values(o).forEach(v => typeof v === "object" && scan(v));
        };

        scan(json);

        types.forEach(t => {
          let matched = false;
          for (const g in groups) {
            if (groups[g].includes(t)) {
              result[g].push(t);
              matched = true;
            }
          }
          if (!matched) result.Other.push(t);
        });

      } catch {}
    });

    return result;
  };

  const images = [...document.images]
    .filter(i => {
      const src = i.currentSrc || i.src;
      return !src.includes("50-percent-off-banner-ds7j8w9f.png");
    })
    .map(i => ({
      src: i.currentSrc || i.src,
      alt: i.alt || "",
      name: (i.currentSrc || i.src).split("/").pop(),
      width: i.naturalWidth,
      height: i.naturalHeight
    }));

  const imageUrls = images.map(i => i.src);

  // Keyword detection
  const bodyText = document.body.innerText.toLowerCase();
  const titleLower = document.title.toLowerCase();
  const metaDescLower = getMetaDescription().toLowerCase();

  const h1Texts = headingTree
    .filter(h => h.level === 'H1')
    .map(h => h.text.toLowerCase());

  // Extract potential keyword from URL path
  let urlKeyword = "";
  try {
    const path = new URL(document.location.href).pathname;
    const segments = path.split('/').filter(s => s);
    if (segments.length > 0) {
      let last = segments[segments.length - 1];
      last = last.replace(/\.[^.]+$/, '');
      urlKeyword = last.replace(/[-_]+/g, ' ').trim();
    }
  } catch(e) {}

  const getPhrases = (text) => {
    const words = text.split(/\s+/).filter(w => w.length > 2);
    const set = new Set();
    for (let len = 2; len <= 4; len++) {
      for (let i = 0; i <= words.length - len; i++) {
        set.add(words.slice(i, i + len).join(' '));
      }
    }
    return [...set];
  };

  const candidates = new Map();

  if (urlKeyword.split(/\s+/).length >= 2) {
    candidates.set(urlKeyword, 100);
  }

  [...getPhrases(titleLower).map(p => [p, 3]),
   ...getPhrases(metaDescLower).map(p => [p, 2]),
   ...h1Texts.flatMap(getPhrases).map(p => [p, 4])]
    .forEach(([phrase, score]) => {
      candidates.set(phrase, (candidates.get(phrase) || 0) + score);
    });

  const likelyPrimary = [...candidates.entries()]
    .sort((a, b) => b[1] - a[1])[0]?.[0] || "";

  let secondaryFreq = [];

  if (likelyPrimary) {
    const bodyPhrases = getPhrases(bodyText);
    const related = bodyPhrases
      .filter(p => p.includes(likelyPrimary) && p !== likelyPrimary)
      .slice(0, 15);

    secondaryFreq = related.map(p => {
      const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const count = (bodyText.match(new RegExp('\\b' + escaped + '\\b', 'gi')) || []).length;

      const presence = [];
      if (titleLower.includes(p)) presence.push("Title");
      if (metaDescLower.includes(p)) presence.push("Description");
      if (headingTree.some(h => h.level === 'H1' && h.text.toLowerCase().includes(p))) presence.push("H1");
      if (headingTree.some(h => h.level === 'H2' && h.text.toLowerCase().includes(p))) presence.push("H2");
      if (headingTree.some(h => h.level === 'H3' && h.text.toLowerCase().includes(p))) presence.push("H3");
      if (headingTree.some(h => h.level === 'H4' && h.text.toLowerCase().includes(p))) presence.push("H4");
      if (count > 0) presence.push("Content");

      return {
        phrase: p,
        count,
        presence: presence.length ? presence.join(", ") : "None"
      };
    }).filter(item => item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }

  const keywordData = {
    likelyPrimary,
    inTitle: titleLower.includes(likelyPrimary),
    inDescription: metaDescLower.includes(likelyPrimary),
    inH1: h1Texts.some(t => t.includes(likelyPrimary)),
    secondaryFreq
  };

  chrome.runtime.sendMessage({
    type: "SEO_DATA",
    payload: {
      title: document.title,
      metaDescription: getMetaDescription(),
      canonical: document.querySelector("link[rel='canonical']")?.href || "",
      robots: document.querySelector("meta[name='robots']")?.content || "default",
      wordCount: document.body.innerText.trim().split(/\s+/).length,
      headings: headingTree,
      images,
      imageUrls,
      schema: getSchemaGrouped(),
      keywordData
    }
  });
})();