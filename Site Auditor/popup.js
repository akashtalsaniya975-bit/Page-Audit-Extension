let data;

chrome.runtime.onMessage.addListener(msg => {
  if (msg.type === "SEO_DATA") {
    data = msg.payload;

    const sizesPromises = data.imageUrls.map(url =>
      new Promise(resolve => {
        chrome.runtime.sendMessage({ type: "GET_HEADERS", url }, resp => {
          resolve(resp.size);
        });
      })
    );

    Promise.all(sizesPromises).then(sizes => {
      data.images.forEach((img, i) => img.fileSize = sizes[i]);
      renderMeta();
      renderHeaders();
      renderImages();
      renderSchema();
      renderKeyword();
    });
  }
});

chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
  chrome.scripting.executeScript({
    target: { tabId: tabs[0].id },
    files: ["content.js"]
  });
});

document.querySelectorAll(".tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
  });
});

document.getElementById("download-btn").addEventListener("click", () => {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    const pageUrl = tabs[0].url || "Unknown";

    let md = `# SEO Audit Report\n\n`;
    md += `**URL:** ${pageUrl}\n\n`;
    md += `**Date:** ${new Date().toLocaleDateString()}\n\n`;

    md += `## Meta Details\n`;
    md += `- Title: ${data.title} (${data.title.length} chars)\n`;
    md += `- Meta Description: ${data.metaDescription || "Missing"} (${data.metaDescription.length} chars)\n`;
    md += `- Canonical: ${data.canonical || "Missing"}\n`;
    md += `- Robots: ${data.robots}\n`;
    md += `- Word Count: ${data.wordCount}\n\n`;

        md += `## Headings\n\n`;
    data.headings.forEach(h => {
      const level = parseInt(h.level[1]);
      const indent = '    '.repeat(level);  // 4 spaces for H1, 8 for H2, 12 for H3, etc.
      const text = h.text.trim() || "(empty)";
      md += `${indent}${h.level} ${text}\n`;
    });
    md += `\n`;

    md += `## Images\n\n`;
    md += `| Image URL | File Size (KB) | Alt Text |\n`;
    md += `|-----------|----------------|----------|\n`;
    data.images.forEach(i => {
      const size = i.fileSize !== null && i.fileSize !== undefined ? (i.fileSize / 1024).toFixed(1) : '-';
      const alt = i.alt || "Missing";
      md += `| ${i.src} | ${size} | ${alt} |\n`;
    });
    md += `\n`;

    md += `## Schema\n`;
    const schemaEntries = Object.entries(data.schema).filter(([_, v]) => v.length);
    if (schemaEntries.length) {
      schemaEntries.forEach(([k, v]) => {
        md += `- ${k}: ${[...new Set(v)].join(", ")}\n`;
      });
    } else {
      md += `- No recognized structured data\n`;
    }
    md += `\n`;

    md += `## Keywords\n`;
    if (data.keywordData && data.keywordData.likelyPrimary) {
      const kd = data.keywordData;
      md += `**Primary Keyword:** "${kd.likelyPrimary}"\n\n`;

      md += `| Location          | Present |\n`;
      md += `|-------------------|---------|\n`;
      md += `| Title             | ${kd.inTitle ? "Yes" : "No"}     |\n`;
      md += `| Meta Description  | ${kd.inDescription ? "Yes" : "No"}     |\n`;
      md += `| H1                | ${kd.inH1 ? "Yes" : "No"}     |\n\n`;

      if (kd.secondaryFreq.length) {
        md += `### Related Phrases\n\n`;
        md += `| Phrase                  | Count | Presence                  |\n`;
        md += `|-------------------------|-------|---------------------------|\n`;
        kd.secondaryFreq.forEach(s => {
          md += `| ${s.phrase} | ${s.count} | ${s.presence} |\n`;
        });
      }
    } else {
      md += `- No primary keyword detected\n`;
    }

    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "seo-audit-report.md";
    a.click();
    URL.revokeObjectURL(url);
  });
});

function renderMeta() {
  const titleLen = data.title.length;
  const descLen = data.metaDescription.length;

  document.getElementById("meta").innerHTML = `
    <b>SEO Title</b>: ${data.title}<br>
    <small>${titleLen} characters</small><br><br>
    <b>Meta Description</b>: ${data.metaDescription || "Missing"}<br>
    <small>${descLen} characters</small><br><br>
    <b>Canonical</b>: ${data.canonical || "Missing"}<br>
    <b>Robots</b>: ${data.robots}<br>
    <b>Word Count</b>: ${data.wordCount}
  `;
}

function renderHeaders() {
  const html = data.headings.map(h => {
    const text = h.text.trim() || "(empty)";
    const levelClass = h.level.toLowerCase();
    return `<li class="${levelClass}"><strong>&lt;${h.level}&gt;</strong> ${text}</li>`;
  }).join("");

  document.getElementById("headers").innerHTML = `<ul class="heading-tree">${html}</ul>`;
}

function renderImages() {
  const total = data.images.length;
  const withAlt = data.images.filter(i => i.alt).length;

  const imagesHtml = data.images.map(i => `
    <div>
      <img src="${i.src}" width="40" height="40">
      ${i.name}<br>
      Alt: ${i.alt || "Missing"}<br>
      Size: ${i.width}x${i.height}<br>
      File size: ${i.fileSize !== null && i.fileSize !== undefined ? (i.fileSize / 1024).toFixed(1) + ' KB' : '-'}
      <hr>
    </div>
  `).join("");

  document.getElementById("images").innerHTML = `
    <b>Total Images</b>: ${total}<br>
    <b>With Alt</b>: ${withAlt}<br>
    <b>Without Alt</b>: ${total - withAlt}<br><br>
    ${imagesHtml}
  `;
}

function renderSchema() {
  const usable = { ...data.schema };
  delete usable.Other;

  const entries = Object.entries(usable)
    .filter(([_, v]) => v.length)
    .map(([k, v]) => `<b>${k}</b>: ${[...new Set(v)].join(", ")}`)
    .join("<br>");

  document.getElementById("schema").innerHTML = entries || "No recognized structured data found";
}

function renderKeyword() {
  if (!data.keywordData || !data.keywordData.likelyPrimary) {
    document.getElementById("keyword").innerHTML = "No primary keyword detected";
    return;
  }

  const kd = data.keywordData;

  let html = `
    <b>Primary Keyword:</b> "${kd.likelyPrimary}"<br><br>
    <b>Presence:</b><br>
    <table style="width:100%; border-collapse: collapse;">
      <tr><td style="padding:4px;"><b>Title</b></td><td style="padding:4px;">${kd.inTitle ? "Yes" : "No"}</td></tr>
      <tr><td style="padding:4px;"><b>Meta Description</b></td><td style="padding:4px;">${kd.inDescription ? "Yes" : "No"}</td></tr>
      <tr><td style="padding:4px;"><b>H1</b></td><td style="padding:4px;">${kd.inH1 ? "Yes" : "No"}</td></tr>
    </table><br><br>
  `;

  if (kd.secondaryFreq.length > 0) {
    html += `<b>Related Phrases:</b><br>
    <table style="width:100%; border-collapse: collapse; font-size:12px;">
      <tr style="background:#f0f0f0;">
        <th style="text-align:left; padding:4px;">Phrase</th>
        <th style="text-align:center; padding:4px;">Count</th>
        <th style="text-align:left; padding:4px;">Presence</th>
      </tr>`;
    kd.secondaryFreq.forEach(s => {
      html += `<tr>
        <td style="padding:4px;">${s.phrase}</td>
        <td style="text-align:center; padding:4px;">${s.count}</td>
        <td style="padding:4px;">${s.presence}</td>
      </tr>`;
    });
    html += `</table>`;
  } else {
    html += "No related multi-word phrases found.";
  }

  document.getElementById("keyword").innerHTML = html;
}