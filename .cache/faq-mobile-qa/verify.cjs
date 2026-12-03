const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const sass = require('sass');
const faq = require('../../messages/es.json').booking.faq;
const css = sass.compile('app/[locale]/sass/styles.scss', { logger: sass.Logger.silent }).css
  + sass.compile('app/[locale]/sass/pages/reservar.scss', { logger: sass.Logger.silent }).css;
const markup = `<section id="preguntasTurneraComponent"><div><h3>${faq.title}</h3><p>Te dejamos algunas <b>preguntas frecuentes</b> y sus <b>respuestas.</b></p>${faq.items.map((item, index) => `<article ${index === 4 ? 'id="dudaWhatsapp"' : ''} style="display:grid;height:auto;grid-template-rows:auto 0fr;row-gap:0"><p role="button" aria-expanded="false" style="flex-shrink:0">${item.question}${index < 4 ? '<svg width="16" height="16"><path d="M2 5L8 11L14 5" stroke="white" fill="none"/></svg>' : ''}</p><p aria-hidden="true" inert style="min-height:0;overflow:hidden;margin:0">${item.answer || [item.answerLine1,item.answerLine2,item.answerLine3].join('<br><br>')}</p></article>`).join('')}<a href="#">${faq.button}</a></div></section>`;
const child = `<style>${css}*{transition:none!important}</style>${markup}`;
const checks = function () {
  const results = [];
  for (const frame of document.querySelectorAll('iframe')) {
    const doc = frame.contentDocument;
    const width = Number(frame.width);
    const articles = [...doc.querySelectorAll('article')];
    const check = (condition, message) => { if (!condition) throw new Error(width + ': ' + message); };
    for (const article of articles) {
      const answer = article.children[1];
      check(answer.getBoundingClientRect().height === 0, 'collapsed answer is visible');
    }
    for (const article of articles) {
      article.style.gridTemplateRows = 'auto 1fr';
      article.style.rowGap = '';
      article.children[1].removeAttribute('inert');
      const answer = article.children[1];
      const question = article.children[0];
      check(answer.clientHeight >= answer.scrollHeight - 1, 'open answer is clipped');
      check(answer.getBoundingClientRect().top >= question.getBoundingClientRect().bottom, 'answer overlaps question');
      check(article.getBoundingClientRect().bottom >= answer.getBoundingClientRect().bottom, 'answer overflows article');
      article.style.gridTemplateRows = 'auto 0fr';
      article.style.rowGap = '0';
      check(answer.getBoundingClientRect().height === 0, 'answer does not collapse again');
    }
    check(doc.documentElement.scrollWidth <= width, 'horizontal overflow');
    results.push({ width, passed: true, items: articles.length });
  }
  document.querySelector('pre').textContent = JSON.stringify(results);
};
const html = `<html><body>${[320,335,375,390,768,1440].map(width => `<iframe width="${width}" height="900" srcdoc="${child.replaceAll('&','&amp;').replaceAll('"','&quot;')}"></iframe>`).join('')}<pre id="results"></pre><script>window.onload=()=>{try{(${checks.toString()})();}catch(e){document.querySelector('pre').textContent='FAIL '+e.message;}}</script></body></html>`;
const filename = path.resolve(__dirname, 'fixture.html');
fs.writeFileSync(filename, html);
const result = spawnSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless', '--disable-gpu', '--in-process-gpu', '--no-sandbox', '--no-first-run', '--user-data-dir=' + path.resolve(__dirname, 'edge-profile'), '--allow-file-access-from-files', '--dump-dom', '--virtual-time-budget=3000', 'file:///' + filename.replaceAll('\\','/')], { encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
const output = result.stdout?.match(/<pre id="results">(.*?)<\/pre>/s)?.[1];
console.log(output || result.error || result.stderr);
if (!output || output.startsWith('FAIL')) process.exitCode = 1;

