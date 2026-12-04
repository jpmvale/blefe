/**
 * Gera `app/public/og.png` (cartão do convite, 1200×630) e `icone.png`
 * (512×512) a partir de HTML, com o Chromium do Playwright.
 *
 *   node scripts/gerar-marca.mjs
 *
 * Os PNGs vão para o git: são estáticos e quase nunca mudam.
 */

import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const publico = fileURLToPath(new URL('../app/public/', import.meta.url));

const carta = (emoji, nome, cor, transform) => `<div style="position:absolute;transform:${transform};width:170px;height:238px;border-radius:16px;
  background:radial-gradient(ellipse at 50% 30%, ${cor}66 0%, transparent 70%), #1c2432;box-shadow:inset 0 0 0 4px ${cor}, 0 12px 30px rgba(0,0,0,.5);
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#e9e9ed;font-weight:700;font-size:24px">
  <span style="font-size:72px;line-height:1">${emoji}</span>${nome}</div>`;
const verso = (transform) => `<div style="position:absolute;transform:${transform};width:170px;height:238px;border-radius:16px;
  background:repeating-linear-gradient(45deg,#2b3550 0 10px,#25304a 10px 20px);box-shadow:inset 0 0 0 4px #3a4766, 0 12px 30px rgba(0,0,0,.5);
  display:grid;place-items:center;font-size:64px">🌵</div>`;

const og = `<!doctype html><html><body style="margin:0">
<div style="width:1200px;height:630px;background:radial-gradient(ellipse at 70% 50%,#17395a 0%,#0b1f33 55%,#080b14 100%);font-family:Inter,system-ui,sans-serif;color:#e9e9ed;display:flex;align-items:center;padding:0 90px;box-sizing:border-box;gap:40px">
  <div style="flex:1">
    <div style="font-size:130px;font-weight:600;letter-spacing:-4px;line-height:1">Blefe</div>
    <div style="font-size:32px;color:#b2b6ca;margin-top:24px;line-height:1.3">Cartas, moedas e cara de pau.<br>Chame a turma pelo link.</div>
  </div>
  <div style="position:relative;width:440px;height:420px">
    ${verso('translate(220px,40px) rotate(14deg)')}
    ${carta('🗡️', 'Jagunço', '#ef4d5a', 'translate(120px,70px) rotate(2deg)')}
    ${carta('🎩', 'Coronel', '#e0a33a', 'translate(20px,100px) rotate(-12deg)')}
  </div>
</div></body></html>`;

const icone = `<!doctype html><html><body style="margin:0">
<div style="width:512px;height:512px;background:#080b14;position:relative;font-family:system-ui,sans-serif">
  ${verso('translate(190px,120px) rotate(12deg) scale(1.2)')}
  <div style="position:absolute;transform:translate(120px,140px) rotate(-12deg) scale(1.2);width:170px;height:238px;border-radius:16px;background:#1c2432;box-shadow:inset 0 0 0 5px #e0a33a;display:grid;place-items:center;color:#e0a33a;font-size:150px;font-weight:700">?</div>
</div></body></html>`;

// `CHROMIUM` aponta outro executável quando o do Playwright não está baixado.
const navegador = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const pagina = await navegador.newPage();
await pagina.setViewportSize({ width: 1200, height: 630 });
await pagina.setContent(og);
await pagina.screenshot({ path: `${publico}og.png` });
await pagina.setViewportSize({ width: 512, height: 512 });
await pagina.setContent(icone);
await pagina.screenshot({ path: `${publico}icone.png` });
await navegador.close();
console.log('og.png e icone.png gerados em app/public/');
