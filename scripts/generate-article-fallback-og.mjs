import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const svgPath = path.resolve('public/logo.svg');
const publicDir = path.resolve('public');

/**
 * Generates a dedicated 1200x630 editorial educational illustration PNG
 * used as fallback preview for articles that do not contain a custom banner or image.
 */
export async function generateArticleFallbackOG() {
  const svgBuffer = fs.readFileSync(svgPath);

  const logoBadgeBuffer = await sharp(svgBuffer)
    .resize(76, 76)
    .png()
    .toBuffer();

  const illustrationSvg = `
  <svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="artBg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#06221b" />
        <stop offset="45%" stop-color="#073b2e" />
        <stop offset="100%" stop-color="#0b1f2e" />
      </linearGradient>

      <radialGradient id="haloCenter" cx="62%" cy="48%" r="48%">
        <stop offset="0%" stop-color="#10b981" stop-opacity="0.34" />
        <stop offset="55%" stop-color="#06b6d4" stop-opacity="0.12" />
        <stop offset="100%" stop-color="#06221b" stop-opacity="0" />
      </radialGradient>

      <radialGradient id="haloLeft" cx="15%" cy="22%" r="38%">
        <stop offset="0%" stop-color="#34d399" stop-opacity="0.22" />
        <stop offset="100%" stop-color="#06221b" stop-opacity="0" />
      </radialGradient>

      <linearGradient id="bookCover" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#059669" />
        <stop offset="100%" stop-color="#047857" />
      </linearGradient>

      <linearGradient id="pageLeft" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#f8fafc" />
        <stop offset="100%" stop-color="#e2e8f0" />
      </linearGradient>

      <linearGradient id="pageRight" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#ffffff" />
        <stop offset="100%" stop-color="#f1f5f9" />
      </linearGradient>

      <linearGradient id="goldAccent" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fde68a" />
        <stop offset="50%" stop-color="#fbbf24" />
        <stop offset="100%" stop-color="#d97706" />
      </linearGradient>

      <linearGradient id="cardGlass" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="rgba(255,255,255,0.14)" />
        <stop offset="100%" stop-color="rgba(255,255,255,0.04)" />
      </linearGradient>

      <filter id="softDrop" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="18" stdDeviation="20" flood-color="#000000" flood-opacity="0.45" />
      </filter>
    </defs>

    <!-- Base Atmospheric Background -->
    <rect width="1200" height="630" fill="url(#artBg)" />
    <rect width="1200" height="630" fill="url(#haloCenter)" />
    <rect width="1200" height="630" fill="url(#haloLeft)" />

    <!-- Subtle Decorative Circles & Dots -->
    <circle cx="1060" cy="110" r="160" fill="none" stroke="rgba(52, 211, 153, 0.14)" stroke-width="1.5" stroke-dasharray="8 8" />
    <circle cx="1060" cy="110" r="110" fill="none" stroke="rgba(56, 189, 248, 0.12)" stroke-width="1.5" />
    <circle cx="130" cy="540" r="140" fill="none" stroke="rgba(16, 185, 129, 0.12)" stroke-width="1.5" />

    <!-- Glass Frame -->
    <rect x="28" y="28" width="1144" height="574" rx="28" fill="rgba(255,255,255,0.025)" stroke="rgba(255,255,255,0.12)" stroke-width="1.5" />

    <!-- LEFT COLUMN: Brand Header & Article Guide Copy -->
    <g transform="translate(82, 84)">
      <!-- Brand Badge Container (Logo composited at 82, 84) -->
      <rect x="0" y="0" width="76" height="76" rx="20" fill="#021f17" stroke="rgba(52,211,153,0.45)" stroke-width="1.5" />
      <text x="96" y="34" font-family="DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="900" fill="#ffffff">
        Medha Exam
      </text>
      <text x="96" y="62" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" font-weight="600" fill="#6ee7b7" letter-spacing="0.4">
        PREPARATION GUIDE &amp; ARTICLE
      </text>

      <!-- Editorial Headline -->
      <text x="0" y="165" font-family="DejaVu Sans, Arial, sans-serif" font-size="44" font-weight="900" fill="#ffffff">
        Study Smarter.
      </text>
      <text x="0" y="220" font-family="DejaVu Sans, Arial, sans-serif" font-size="44" font-weight="900" fill="#34d399">
        Achieve Your Goal.
      </text>

      <!-- Subtitle Lines -->
      <text x="0" y="274" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" fill="#cbd5e1">
        Curated strategies, subject notes &amp; exam guidelines
      </text>
      <text x="0" y="302" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" fill="#cbd5e1">
        for BCS, Govt Bank &amp; Ministry candidates.
      </text>

      <!-- Feature Highlights -->
      <g transform="translate(0, 344)">
        <rect x="0" y="0" width="165" height="38" rx="19" fill="rgba(16,185,129,0.2)" stroke="rgba(52,211,153,0.45)" stroke-width="1.2" />
        <circle cx="20" cy="19" r="6" fill="#34d399" />
        <text x="34" y="24" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="700" fill="#ecfdf5">
          BCS Guidelines
        </text>

        <rect x="178" y="0" width="176" height="38" rx="19" fill="rgba(56,189,248,0.16)" stroke="rgba(56,189,248,0.4)" stroke-width="1.2" />
        <circle cx="198" cy="19" r="6" fill="#38bdf8" />
        <text x="212" y="24" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="700" fill="#e0f2fe">
          Study Routines
        </text>
      </g>

      <!-- Website Footer Badge -->
      <g transform="translate(0, 420)">
        <rect x="0" y="0" width="222" height="40" rx="20" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.18)" stroke-width="1.2" />
        <circle cx="22" cy="20" r="8" fill="#10b981" />
        <path d="M 18 20 L 20.5 22.5 L 26 17" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" />
        <text x="40" y="25" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" font-weight="700" fill="#a7f3d0">
          medhaexam.site
        </text>
      </g>
    </g>

    <!-- RIGHT COLUMN: Rich Editorial Vector Illustration -->
    <g transform="translate(620, 75)" filter="url(#softDrop)">
      <!-- Background Glass Card behind Illustration -->
      <rect x="20" y="20" width="460" height="440" rx="34" fill="url(#cardGlass)" stroke="rgba(255,255,255,0.16)" stroke-width="1.5" />

      <!-- Floating OMR / Study Checklist Card (top right) -->
      <g transform="translate(300, 48) rotate(6)">
        <rect x="0" y="0" width="150" height="175" rx="18" fill="#0f172a" stroke="rgba(52,211,153,0.5)" stroke-width="2" />
        <rect x="18" y="22" width="64" height="10" rx="5" fill="#34d399" />
        <!-- Check row 1 -->
        <circle cx="28" cy="58" r="10" fill="#10b981" />
        <path d="M24 58 l3 3 l5 -6" stroke="#ffffff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <rect x="46" y="53" width="82" height="10" rx="5" fill="rgba(255,255,255,0.22)" />
        <!-- Check row 2 -->
        <circle cx="28" cy="94" r="10" fill="#10b981" />
        <path d="M24 94 l3 3 l5 -6" stroke="#ffffff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <rect x="46" y="89" width="74" height="10" rx="5" fill="rgba(255,255,255,0.22)" />
        <!-- Check row 3 -->
        <circle cx="28" cy="130" r="10" fill="#38bdf8" />
        <path d="M24 130 l3 3 l5 -6" stroke="#ffffff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <rect x="46" y="125" width="62" height="10" rx="5" fill="rgba(255,255,255,0.22)" />
      </g>

      <!-- Floating Glowing Lightbulb / Idea Orb (top left) -->
      <g transform="translate(55, 58)">
        <circle cx="48" cy="48" r="46" fill="rgba(251,191,36,0.16)" stroke="rgba(251,191,36,0.45)" stroke-width="2" />
        <path d="M48 22 C35 22 26 32 26 44 C26 52 31 58 36 63 L36 68 L60 68 L60 63 C65 58 70 52 70 44 C70 32 61 22 48 22 Z" fill="url(#goldAccent)" />
        <rect x="39" y="72" width="18" height="5" rx="2.5" fill="#fde68a" />
        <rect x="42" y="79" width="12" height="4" rx="2" fill="#fbbf24" />
        <!-- Spark rays -->
        <line x1="48" y1="8" x2="48" y2="15" stroke="#fde68a" stroke-width="3" stroke-linecap="round" />
        <line x1="15" y1="22" x2="21" y2="27" stroke="#fde68a" stroke-width="3" stroke-linecap="round" />
        <line x1="81" y1="22" x2="75" y2="27" stroke="#fde68a" stroke-width="3" stroke-linecap="round" />
      </g>

      <!-- Main Open Book Illustration (Centerpiece) -->
      <g transform="translate(72, 185)">
        <!-- Outer Emerald Book Hardcover -->
        <rect x="0" y="28" width="356" height="205" rx="18" fill="url(#bookCover)" stroke="#34d399" stroke-width="2" />
        <!-- Center Spine Shadow -->
        <rect x="171" y="28" width="14" height="205" fill="#064e3b" />

        <!-- Left Open Page -->
        <path d="M 16 32 C 68 18, 128 22, 174 36 L 174 214 C 128 198, 68 196, 16 212 Z" fill="url(#pageLeft)" />
        <!-- Right Open Page -->
        <path d="M 340 32 C 288 18, 228 22, 182 36 L 182 214 C 228 198, 288 196, 340 212 Z" fill="url(#pageRight)" />

        <!-- Left Page Printed Article Layout -->
        <rect x="38" y="60" width="108" height="14" rx="6" fill="#059669" opacity="0.88" />
        <rect x="38" y="88" width="114" height="8" rx="4" fill="#94a3b8" opacity="0.55" />
        <rect x="38" y="106" width="102" height="8" rx="4" fill="#94a3b8" opacity="0.55" />
        <rect x="38" y="124" width="110" height="8" rx="4" fill="#94a3b8" opacity="0.55" />
        <rect x="38" y="146" width="90" height="28" rx="8" fill="#d1fae5" stroke="#10b981" stroke-width="1.5" />
        <circle cx="54" cy="160" r="6" fill="#059669" />
        <rect x="66" y="156" width="48" height="8" rx="4" fill="#047857" opacity="0.7" />

        <!-- Right Page Article Diagram & Paragraphs -->
        <rect x="202" y="58" width="114" height="46" rx="10" fill="#ecfdf5" stroke="#34d399" stroke-width="1.5" />
        <!-- Mini Trophy/Medal inside chart box -->
        <circle cx="226" cy="81" r="13" fill="#10b981" opacity="0.2" />
        <path d="M220 81 l4 4 l8 -8" stroke="#059669" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <rect x="248" y="72" width="52" height="7" rx="3.5" fill="#059669" opacity="0.75" />
        <rect x="248" y="85" width="38" height="6" rx="3" fill="#64748b" opacity="0.5" />

        <rect x="202" y="120" width="114" height="8" rx="4" fill="#94a3b8" opacity="0.55" />
        <rect x="202" y="138" width="96" height="8" rx="4" fill="#94a3b8" opacity="0.55" />
        <rect x="202" y="156" width="108" height="8" rx="4" fill="#94a3b8" opacity="0.55" />
        <rect x="202" y="174" width="76" height="8" rx="4" fill="#34d399" opacity="0.75" />

        <!-- Golden Bookmark Ribbon -->
        <path d="M 272 28 L 298 28 L 298 76 L 285 65 L 272 76 Z" fill="url(#goldAccent)" />
      </g>

      <!-- Floating Graduation Cap on Top of Illustration -->
      <g transform="translate(185, 62) rotate(-8)">
        <polygon points="85,10 165,42 85,74 5,42" fill="#10b981" stroke="#a7f3d0" stroke-width="2" />
        <path d="M38 56 v26 c0,14 21,24 47,24 s47,-10 47,-24 v-26" fill="#047857" stroke="#6ee7b7" stroke-width="2" />
        <line x1="152" y1="47" x2="152" y2="90" stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round" />
        <circle cx="152" cy="94" r="6" fill="#fbbf24" />
      </g>

      <!-- Sparkle Stars -->
      <path d="M 410 385 L 414 396 L 425 400 L 414 404 L 410 415 L 406 404 L 395 400 L 406 396 Z" fill="#fde68a" />
      <path d="M 88 395 L 91 403 L 99 406 L 91 409 L 88 417 L 85 409 L 77 406 L 85 403 Z" fill="#6ee7b7" />
      <circle cx="425" cy="275" r="5" fill="#38bdf8" opacity="0.8" />
    </g>
  </svg>
  `;

  await sharp(Buffer.from(illustrationSvg))
    .composite([
      {
        input: logoBadgeBuffer,
        top: 84,
        left: 82
      }
    ])
    .png({ quality: 95, compressionLevel: 8 })
    .toFile(path.join(publicDir, 'article-fallback-og.png'));

  console.log('Successfully generated editorial illustration article-fallback-og.png (1200x630)');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve('scripts/generate-article-fallback-og.mjs');
if (isMain) {
  generateArticleFallbackOG().catch(err => {
    console.error('Failed to generate article fallback illustration:', err);
    process.exit(1);
  });
}
