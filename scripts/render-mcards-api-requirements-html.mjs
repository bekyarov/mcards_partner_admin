import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, '..');
const sourcePath = join(
  repositoryRoot,
  'docs/specs/mcards-api-and-data-requirements-2026-07-22.md',
);
const outputPath = sourcePath.replace(/\.md$/, '.html');
const visualReferencePath = join(
  repositoryRoot,
  'docs/partner-admin-prd-onboarding-education-training-help-systems.html',
);
const dataArchitecturePath = join(
  repositoryRoot,
  'docs/architecture/04-data-architecture-persistence-and-ownership.md',
);

const markdown = readFileSync(sourcePath, 'utf8');
const visualReference = readFileSync(visualReferencePath, 'utf8');
const dataArchitecture = readFileSync(dataArchitecturePath, 'utf8');
const sharedStyles = visualReference.match(/<style>([\s\S]*?)<\/style>/)?.[1];
const canonicalDataModelMermaid = dataArchitecture.match(/```mermaid\s*\n([\s\S]*?)\n```/)?.[1];

if (!sharedStyles) {
  throw new Error(`Could not extract the shared document styles from ${visualReferencePath}`);
}

if (!canonicalDataModelMermaid) {
  throw new Error(`Could not extract the canonical Mermaid data model from ${dataArchitecturePath}`);
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function inlineMarkdown(value) {
  const protectedFragments = [];
  const protect = (html) => {
    const index = protectedFragments.push(html) - 1;
    return `@@FRAGMENT_${index}@@`;
  };

  let html = escapeHtml(value);
  html = html.replace(/`([^`]+)`/g, (_, code) => protect(`<code>${code}</code>`));
  html = html.replace(/\[([^\]]+)]\(([^)]+)\)/g, (_, label, href) =>
    protect(`<a href="${href}">${label}</a>`),
  );
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  html = html.replace(/@@FRAGMENT_(\d+)@@/g, (_, index) => protectedFragments[Number(index)]);
  return html;
}

function plainText(value) {
  return value
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)]\([^)]+\)/g, '$1')
    .replace(/[*_]/g, '')
    .trim();
}

function slugify(value) {
  return plainText(value)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function isTableDivider(line) {
  const normalized = line.trim();
  return normalized.startsWith('|')
    && normalized.endsWith('|')
    && normalized.includes('-')
    && normalized.replace(/[|:\-\s]/g, '') === '';
}

function parseTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function cellClass(rawCell, index) {
  if (/\*\*Mensa guarded write\*\*/.test(rawCell)) return ' class="status-cell scope-guarded"';
  if (/\*\*Conditional Mensa write\*\*/.test(rawCell)) return ' class="status-cell scope-beta"';
  if (/\*\*Lyra read\*\*/.test(rawCell)) return ' class="status-cell scope-core"';
  if (/\*\*Optional Lyra read\*\*/.test(rawCell)) return ' class="status-cell scope-optional"';
  if (/\*\*Amber local\*\*/.test(rawCell)) return ' class="status-cell scope-local"';
  if (/\*\*Core guarded write\*\*/.test(rawCell)) return ' class="status-cell scope-guarded"';
  if (/\*\*Controlled beta(?: write)?\*\*/.test(rawCell)) return ' class="status-cell scope-beta"';
  if (/\*\*Core read\*\*/.test(rawCell)) return ' class="status-cell scope-core"';
  if (/\*\*Core local\*\*/.test(rawCell)) return ' class="status-cell scope-local"';
  if (/\*\*Optional read\*\*/.test(rawCell)) return ' class="status-cell scope-optional"';
  if (/\*\*In scope, guarded writes\*\*/.test(rawCell)) return ' class="status-cell scope-guarded"';
  if (/\*\*In scope\*\*/.test(rawCell)) return ' class="status-cell scope-core"';
  if (/\*\*Decision required\*\*/.test(rawCell)) return ' class="status-cell scope-beta"';
  if (/\*\*(?:Excluded|Unavailable|Excluded from launch)\*\*/.test(rawCell)) return ' class="status-cell scope-gap"';
  if (/\*\*Use with constraint\*\*/.test(rawCell)) return ' class="status-cell status-constrained"';
  if (/\*\*Use\*\*/.test(rawCell)) return ' class="status-cell status-use"';
  if (/\*\*Local only\*\*/.test(rawCell)) return ' class="status-cell status-local"';
  if (/\*\*Not documented\*\*/.test(rawCell)) return ' class="status-cell status-gap"';
  if (index === 4 && /\bP0\b/.test(rawCell)) return ' class="priority priority-p0"';
  if (index === 4 && /\bP1\b/.test(rawCell)) return ' class="priority priority-p1"';
  if (index === 4 && /\bP2\b/.test(rawCell)) return ' class="priority priority-p2"';
  return '';
}

function renderMarkdown(source) {
  const lines = source.split(/\r?\n/);
  const headings = [];
  const fragments = [];
  let sectionOpen = false;

  for (let index = 0; index < lines.length;) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith('# ')) {
      index += 1;
      continue;
    }

    if (trimmed === '{{CANONICAL_DATA_MODEL_MERMAID}}') {
      fragments.push(
        '<figure class="mermaid-figure" aria-labelledby="canonical-data-model-caption">'
        + '<div class="mermaid-frame">'
        + `<pre class="mermaid">${escapeHtml(canonicalDataModelMermaid)}</pre>`
        + '</div>'
        + '<figcaption id="canonical-data-model-caption">Canonical aggregate-level persistence model · rendered from architecture section 6 with Mermaid.</figcaption>'
        + '</figure>',
      );
      index += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim() || 'text';
      const codeLines = [];
      index += 1;
      while (index < lines.length && lines[index].trim() !== '```') {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      fragments.push(
        `<div class="code-block"><div class="code-label">${escapeHtml(language)}</div>`
        + `<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre></div>`,
      );
      continue;
    }

    const heading = /^(##|###|####)\s+(.+)$/.exec(trimmed);
    if (heading) {
      const level = heading[1].length;
      const label = heading[2];
      const id = slugify(label);
      headings.push({ id, label: plainText(label), level });

      if (level === 2) {
        if (sectionOpen) fragments.push('</section>');
        fragments.push(`<section class="doc-section" aria-labelledby="${id}">`);
        sectionOpen = true;
      }

      fragments.push(
        `<h${level} id="${id}">${inlineMarkdown(label)}`
        + `<a class="heading-link" href="#${id}" aria-label="Link to ${escapeHtml(plainText(label))}">#</a>`
        + `</h${level}>`,
      );
      index += 1;
      continue;
    }

    if (trimmed.startsWith('|') && index + 1 < lines.length && isTableDivider(lines[index + 1])) {
      const headers = parseTableRow(trimmed);
      const rows = [];
      index += 2;
      while (index < lines.length && lines[index].trim().startsWith('|')) {
        rows.push(parseTableRow(lines[index]));
        index += 1;
      }

      const tableClass = headers.some((header) => header.includes('Real mCards endpoint'))
        ? 'matrix-table'
        : 'compact-table';
      fragments.push(`<div class="table-wrap"><table class="${tableClass}"><thead><tr>`);
      fragments.push(headers.map((cell) => `<th>${inlineMarkdown(cell)}</th>`).join(''));
      fragments.push('</tr></thead><tbody>');
      for (const row of rows) {
        fragments.push('<tr>');
        fragments.push(row.map((cell, cellIndex) =>
          `<td${cellClass(cell, cellIndex)}>${inlineMarkdown(cell)}</td>`,
        ).join(''));
        fragments.push('</tr>');
      }
      fragments.push('</tbody></table></div>');
      continue;
    }

    if (trimmed.startsWith('- ')) {
      const items = [];
      while (index < lines.length && lines[index].trim().startsWith('- ')) {
        items.push(lines[index].trim().slice(2));
        index += 1;
      }
      fragments.push(`<ul>${items.map((item) => `<li>${inlineMarkdown(item)}</li>`).join('')}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (index < lines.length && /^\d+\.\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^\d+\.\s+/, ''));
        index += 1;
      }
      fragments.push(`<ol>${items.map((item) => `<li>${inlineMarkdown(item)}</li>`).join('')}</ol>`);
      continue;
    }

    const paragraphLines = [trimmed];
    index += 1;
    while (index < lines.length) {
      const next = lines[index].trim();
      if (!next
        || next.startsWith('#')
        || next.startsWith('|')
        || next.startsWith('- ')
        || /^\d+\.\s+/.test(next)) {
        break;
      }
      paragraphLines.push(next);
      index += 1;
    }
    fragments.push(`<p>${inlineMarkdown(paragraphLines.join(' '))}</p>`);
  }

  if (sectionOpen) fragments.push('</section>');
  return { body: fragments.join('\n'), headings };
}

const { body, headings } = renderMarkdown(markdown);
const tableOfContents = headings
  .filter(({ level }) => level === 2 || level === 3)
  .map(({ id, label, level }) =>
    `<a class="toc-link toc-level-${level}" href="#${id}" data-target="${id}">${escapeHtml(label)}</a>`,
  )
  .join('');

const sourceFileName = sourcePath.split('/').at(-1);
const generatedFileName = outputPath.split('/').at(-1);
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#17112d">
  <title>Partner Admin Scope, Roadmap, and mCards API Requirements</title>
  <meta name="description" content="Four-version Partner Admin roadmap: Amber foundation, Lyra dashboards, Mensa controls, and Norma public onboarding.">
  <style>
${sharedStyles}
    .document { max-width: 1480px; }
    .cover::after { content: "Amber → Norma roadmap"; }
    .matrix-table { min-width: 1480px; }
    .matrix-table th:nth-child(1) { width: 17%; }
    .matrix-table th:nth-child(2) { width: 25%; }
    .matrix-table th:nth-child(3) { width: 23%; }
    .matrix-table th:nth-child(4) { width: 11%; }
    .matrix-table th:nth-child(5) { width: 24%; }
    .compact-table td { min-width: 180px; }
    td.priority { min-width: 120px; font-size: 11px; font-weight: 650; }
    td.priority::before { content: ""; display: inline-block; width: 7px; height: 7px; margin-right: 7px; border-radius: 50%; vertical-align: 1px; }
    td.priority-p0::before { background: #dc2626; }
    td.priority-p1::before { background: #d97706; }
    td.priority-p2::before { background: #2563eb; }
    td.status-cell { min-width: 135px; font-size: 11px; font-weight: 650; }
    td.status-cell::before { content: ""; display: inline-block; width: 7px; height: 7px; margin-right: 7px; border-radius: 50%; vertical-align: 1px; }
    td.status-use::before { background: #16a34a; }
    td.status-constrained::before { background: #d97706; }
    td.status-local::before { background: #2563eb; }
    td.status-gap::before { background: #dc2626; }
    td.scope-core::before { background: #16a34a; }
    td.scope-guarded::before { background: #d97706; }
    td.scope-beta::before { background: #7c3aed; }
    td.scope-local::before { background: #2563eb; }
    td.scope-optional::before { background: #64748b; }
    td.scope-gap::before { background: #dc2626; }
    .source-note { color: var(--muted); }
    .mermaid-figure { margin: 22px 0 30px; }
    .mermaid-frame { overflow-x: auto; border: 1px solid var(--line); border-radius: 10px; background: #fafafa; box-shadow: inset 0 1px 0 #fff; }
    .mermaid-frame .mermaid { min-width: 1180px; margin: 0; padding: 24px; border: 0; background: transparent; color: var(--ink); font: inherit; text-align: center; }
    .mermaid-frame .mermaid svg { display: block; width: 100%; min-width: 1180px; height: auto; margin: 0 auto; }
    .mermaid-figure figcaption { margin-top: 10px; color: var(--muted); font-size: 11px; line-height: 1.5; }
    @media print {
      .matrix-table { min-width: 0; table-layout: fixed; }
      .matrix-table th, .matrix-table td { width: auto !important; min-width: 0; overflow-wrap: anywhere; }
      .mermaid-figure { break-inside: avoid; }
      .mermaid-frame { overflow: visible; border: 0; }
      .mermaid-frame .mermaid, .mermaid-frame .mermaid svg { min-width: 0; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="reading-progress" id="reading-progress"></div>
  <button class="icon-button menu-button" id="menu-button" aria-label="Open contents" aria-expanded="false">☰</button>
  <div class="page-shell">
    <aside class="sidebar" id="sidebar" aria-label="Document contents">
      <div class="sidebar-brand">
        <div class="sidebar-wordmark">mCards</div>
        <strong>Constellation Roadmap</strong>
        <span>Amber · Lyra · Mensa · Norma</span>
      </div>
      <div class="sidebar-actions" aria-label="Document actions">
        <a class="text-button" href="${sourceFileName}" title="Open Markdown source">⌘ Markdown</a>
        <button class="text-button print-action" onclick="window.print()" title="Print document">↗ Print</button>
      </div>
      <p class="toc-eyebrow">On this page</p>
      <nav class="toc">${tableOfContents}</nav>
      <div class="sidebar-note"><strong>Four cumulative releases</strong><br>Amber establishes trust, Lyra adds visibility, Mensa adds control, and Norma delivers the public onboarding funnel.</div>
    </aside>
    <main class="document">
      <section class="cover" aria-labelledby="page-title">
        <div class="cover-content">
          <span class="cover-kicker">Product scope · Constellation roadmap</span>
          <h1 id="page-title">Partner Admin Scope, Roadmap &amp; mCards API Requirements</h1>
          <p>A cumulative path from the secure organization foundation through mCards dashboards and card-program control to public onboarding and card issuance.</p>
        </div>
        <div class="cover-meta"><span>V1–V4</span><span>July 22, 2026</span><span>Amber → Lyra → Mensa → Norma</span></div>
      </section>
${body}
      <footer class="footer">Partner Admin Scope, Roadmap &amp; mCards API Requirements · <span class="source-note">Generated from ${sourceFileName}</span></footer>
    </main>
  </div>
  <button class="back-top" id="back-top" aria-label="Back to top">↑</button>
  <script src="https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js"></script>
  <script>
    if (window.mermaid) {
      window.mermaid.initialize({
        startOnLoad: true,
        securityLevel: 'strict',
        theme: 'base',
        flowchart: { htmlLabels: true, curve: 'basis', useMaxWidth: true },
        themeVariables: {
          fontFamily: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',
          primaryColor: '#ffffff',
          primaryTextColor: '#18181b',
          primaryBorderColor: '#71717a',
          lineColor: '#71717a',
          secondaryColor: '#f4f4f5',
          tertiaryColor: '#fafafa',
          clusterBkg: '#fafafa',
          clusterBorder: '#a1a1aa'
        }
      });
    }
    const sidebar = document.getElementById('sidebar');
    const menuButton = document.getElementById('menu-button');
    menuButton.addEventListener('click', () => {
      const open = sidebar.classList.toggle('open');
      menuButton.classList.toggle('open', open);
      menuButton.textContent = open ? '×' : '☰';
      menuButton.setAttribute('aria-expanded', String(open));
    });
    sidebar.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
      sidebar.classList.remove('open');
      menuButton.classList.remove('open');
      menuButton.textContent = '☰';
      menuButton.setAttribute('aria-expanded', 'false');
    }));
    const links = [...document.querySelectorAll('.toc-link')];
    const sections = links.map(link => document.getElementById(link.dataset.target)).filter(Boolean);
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (!visible) return;
      links.forEach(link => link.classList.toggle('active', link.dataset.target === visible.target.id));
    }, { rootMargin: '-18% 0px -70% 0px', threshold: 0 });
    sections.forEach(section => observer.observe(section));
    const progress = document.getElementById('reading-progress');
    const backTop = document.getElementById('back-top');
    const updateScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      progress.style.transform = 'scaleX(' + (max > 0 ? scrollY / max : 0) + ')';
      backTop.classList.toggle('visible', scrollY > 700);
    };
    addEventListener('scroll', updateScroll, { passive: true });
    updateScroll();
    backTop.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
  </script>
  <!-- Generated by ${relative(repositoryRoot, fileURLToPath(import.meta.url))}; output: ${generatedFileName}. -->
</body>
</html>
`;

writeFileSync(outputPath, html);
console.log(`Rendered ${relative(repositoryRoot, outputPath)} from ${relative(repositoryRoot, sourcePath)}`);
