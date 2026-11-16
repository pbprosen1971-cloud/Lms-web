import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const svgPath = path.resolve('public/logo.svg');
const publicDir = path.resolve('public');

export async function generateOG() {
  const svgBuffer = fs.readFileSync(svgPath);

  // Render high-res official logo at 280x280
  const logoBuffer = await sharp(svgBuffer)
    .resize(280, 280)
    .png()
    .toBuffer();

  // Clean, high-contrast homepage social preview banner:
  // - Official Logo prominently featured on left
  // - Bold, readable English headline & tagline
  // - Zero website URL inside the image (platforms display the domain separately)
  const ogSvg = `
  <svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="mainBg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#06121d" />
        <stop offset="45%" stop-color="#042920" />
        <stop offset="100%" stop-color="#021914" />
      </linearGradient>

      <linearGradient id="emeraldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#6ee7b7" />
        <stop offset="50%" stop-color="#34d399" />
        <stop offset="100%" stop-color="#10b981" />
      </linearGradient>

      <linearGradient id="glassCard" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="rgba(255, 255, 255, 0.08)" />
        <stop offset="100%" stop-color="rgba(255, 255, 255, 0.02)" />
      </linearGradient>

      <radialGradient id="glowLeft" cx="22%" cy="50%" r="45%">
        <stop offset="0%" stop-color="#10b981" stop-opacity="0.38" />
        <stop offset="50%" stop-color="#059669" stop-opacity="0.12" />
        <stop offset="100%" stop-color="#06121d" stop-opacity="0" />
      </radialGradient>

      <radialGradient id="glowRight" cx="85%" cy="25%" r="48%">
        <stop offset="0%" stop-color="#0ea5e9" stop-opacity="0.2" />
        <stop offset="100%" stop-color="#06121d" stop-opacity="0" />
      </radialGradient>

      <filter id="logoShadow" x="-25%" y="-25%" width="150%" height="150%">
        <feDropShadow dx="0" dy="18" stdDeviation="24" flood-color="#000000" flood-opacity="0.6" />
        <feDropShadow dx="0" dy="0" stdDeviation="32" flood-color="#10b981" stop-opacity="0.3" />
      </filter>
    </defs>

    <!-- Atmospheric Background -->
    <rect width="1200" height="630" fill="url(#mainBg)" />
    <rect width="1200" height="630" fill="url(#glowLeft)" />
    <rect width="1200" height="630" fill="url(#glowRight)" />

    <!-- Subtle Decorative Geometric Accents -->
    <circle cx="1090" cy="120" r="170" fill="none" stroke="rgba(52, 211, 153, 0.12)" stroke-width="1.5" />
    <circle cx="1090" cy="120" r="110" fill="none" stroke="rgba(56, 189, 248, 0.1)" stroke-width="1.5" stroke-dasharray="6 8" />
    <circle cx="160" cy="540" r="150" fill="none" stroke="rgba(16, 185, 129, 0.1)" stroke-width="1.5" />

    <!-- Glassmorphic Frame -->
    <rect x="34" y="34" width="1132" height="562" rx="32" fill="url(#glassCard)" stroke="rgba(255, 255, 255, 0.14)" stroke-width="1.5" />
    <rect x="35" y="35" width="1130" height="560" rx="31" fill="none" stroke="rgba(16, 185, 129, 0.28)" stroke-width="1" />

    <!-- Left Section: Official Logo Container (280x280 composited at 96, 175) -->
    <g transform="translate(96, 175)" filter="url(#logoShadow)">
      <rect x="-14" y="-14" width="308" height="308" rx="76" fill="none" stroke="url(#emeraldGrad)" stroke-width="2.5" opacity="0.82" />
      <rect x="-6" y="-6" width="292" height="292" rx="70" fill="#021c15" stroke="rgba(255, 255, 255, 0.18)" stroke-width="1.5" />
    </g>

    <!-- Right Section: Clean, Large, Readable English Typography (No URLs) -->
    <g transform="translate(446, 0)">
      <!-- Eyebrow Label -->
      <g transform="translate(0, 140)">
        <rect x="0" y="0" width="245" height="40" rx="20" fill="rgba(16, 185, 129, 0.18)" stroke="rgba(52, 211, 153, 0.5)" stroke-width="1.2" />
        <circle cx="22" cy="20" r="7" fill="#34d399" />
        <text x="40" y="25" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="700" fill="#a7f3d0" letter-spacing="0.8">
          ONLINE EXAM PORTAL
        </text>
      </g>

      <!-- Main Brand Title -->
      <text x="0" y="268" font-family="DejaVu Sans, Arial, sans-serif" font-size="78" font-weight="900" fill="#ffffff" letter-spacing="-1">
        Medha Exam
      </text>

      <!-- Clean English Tagline -->
      <text x="0" y="338" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="700" fill="url(#emeraldGrad)">
        Smart Preparation for BCS &amp;
      </text>
      <text x="0" y="384" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="700" fill="url(#emeraldGrad)">
        Government Job Exams
      </text>

      <!-- Divider Accent Bar -->
      <rect x="0" y="422" width="110" height="5" rx="2.5" fill="url(#emeraldGrad)" opacity="0.85" />

      <!-- Crisp Supporting Line -->
      <text x="0" y="468" font-family="DejaVu Sans, Arial, sans-serif" font-size="21" font-weight="500" fill="#cbd5e1">
        Live Model Tests  •  Question Bank  •  National Merit List
      </text>
    </g>
  </svg>
  `;

  await sharp(Buffer.from(ogSvg))
    .composite([
      {
        input: logoBuffer,
        top: 175,
        left: 96
      }
    ])
    .png({ quality: 95, compressionLevel: 8 })
    .toFile(path.join(publicDir, 'og-image.png'));

  console.log('Successfully generated clean homepage og-image.png (1200x630)');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve('scripts/generate-og-image.mjs');
if (isMain) {
  generateOG().catch(err => {
    console.error('Failed to generate OG image:', err);
    process.exit(1);
  });
}
