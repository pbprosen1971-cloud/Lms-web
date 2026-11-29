/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Mail, Phone, MapPin, Facebook, Youtube, ShieldCheck, CreditCard, ExternalLink } from 'lucide-react';
import { Exam, PlatformSettings } from '../types';
import { INITIAL_EXAMS } from '../data';
import { DEFAULT_PLATFORM_SETTINGS } from '../services/platformSettingsService';
import PaymentPartnersBar from './PaymentLogos';
import MedhaLogo from './MedhaLogo';

interface FooterProps {
  setView: (view: string) => void;
  setSelectedExam?: (exam: Exam) => void;
  exams?: Exam[];
  platformSettings?: PlatformSettings;
}

export default function Footer({ setView, setSelectedExam, exams, platformSettings }: FooterProps) {
  const ps = platformSettings || DEFAULT_PLATFORM_SETTINGS;
  const displaySiteName = ps.siteName || 'মেধা এক্সাম';
  const phoneDigits = (ps.helplinePhone || '01873423847').replace(/[^+\d]/g, '');
  const displayExams = (exams && exams.length > 0 ? exams : INITIAL_EXAMS);
  const liveExams = displayExams.filter((e) => e.status === 'live').slice(0, 5);

  const handleExamClick = (examItem: Exam) => {
    if (setSelectedExam) {
      setSelectedExam(examItem);
      setView('exam');
    } else {
      setView('home');
    }
  };

  return (
    <footer className="relative overflow-hidden bg-slate-900 text-slate-300 dark:bg-slate-950/95 transition-colors duration-300 border-t border-slate-800 print:hidden">
      {/* Educational Line Art Background Illustrations with Variant Colors & 40% Opacity */}
      <div 
        className="absolute inset-0 pointer-events-none select-none opacity-40 overflow-hidden" 
        aria-hidden="true"
      >
        <svg className="w-full h-full object-cover" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 600" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {/* Top Left: Graduation Cap & Open Book (Emerald & Cyan) */}
          <g transform="translate(60, 40) scale(1.1)" stroke="#10b981">
            {/* Mortarboard */}
            <polygon points="50,15 90,30 50,45 10,30" />
            <path d="M25,36 v22 c0,8 11,14 25,14 s25,-6 25,-14 v-22" />
            <path d="M90,30 v30" />
            <circle cx="90" cy="62" r="3" fill="#10b981" fillOpacity="0.4" />
          </g>
          
          <g transform="translate(180, 80) scale(0.9)" stroke="#06b6d4">
            {/* Open Book */}
            <path d="M10,60 C30,45 60,45 80,60 C100,45 130,45 150,60 L150,110 C130,95 100,95 80,110 C60,95 30,95 10,110 Z" />
            <line x1="80" y1="60" x2="80" y2="110" />
            <line x1="25" y1="68" x2="65" y2="68" />
            <line x1="25" y1="80" x2="65" y2="80" />
            <line x1="25" y1="92" x2="55" y2="92" />
            <line x1="95" y1="68" x2="135" y2="68" />
            <line x1="95" y1="80" x2="135" y2="80" />
            <line x1="95" y1="92" x2="125" y2="92" />
          </g>

          {/* Top Center-Left: Science Atom & Lightbulb (Sky & Amber) */}
          <g transform="translate(420, 30) scale(1)" stroke="#38bdf8">
            {/* Atom */}
            <circle cx="50" cy="50" r="8" fill="#38bdf8" fillOpacity="0.4" />
            <ellipse cx="50" cy="50" rx="45" ry="16" transform="rotate(30 50 50)" />
            <ellipse cx="50" cy="50" rx="45" ry="16" transform="rotate(-30 50 50)" />
            <ellipse cx="50" cy="50" rx="45" ry="16" transform="rotate(90 50 50)" />
          </g>

          <g transform="translate(580, 70) scale(0.95)" stroke="#f59e0b">
            {/* Lightbulb (Idea / Innovation) */}
            <path d="M40,15 A25,25 0 0,0 15,40 C15,52 23,60 25,68 L35,68 L35,74 L45,74 L45,68 L55,68 C57,60 65,52 65,40 A25,25 0 0,0 40,15 Z" />
            <line x1="30" y1="78" x2="50" y2="78" />
            <line x1="35" y1="82" x2="45" y2="82" />
            <line x1="40" y1="5" x2="40" y2="0" />
            <line x1="10" y1="20" x2="5" y2="15" />
            <line x1="70" y1="20" x2="75" y2="15" />
          </g>

          {/* Top Right: Certificate / Diploma & Compass (Indigo & Purple) */}
          <g transform="translate(850, 40) scale(1.05)" stroke="#818cf8">
            {/* Certificate */}
            <rect x="10" y="10" width="80" height="60" rx="4" />
            <line x1="22" y1="25" x2="65" y2="25" />
            <line x1="22" y1="35" x2="55" y2="35" />
            <line x1="22" y1="45" x2="45" y2="45" />
            <circle cx="70" cy="48" r="8" fill="#818cf8" fillOpacity="0.3" />
            <path d="M66,54 L62,65 L70,61 L78,65 L74,54" />
          </g>

          <g transform="translate(1080, 50) scale(0.9)" stroke="#c084fc">
            {/* Compass / Math Tool */}
            <circle cx="50" cy="20" r="6" />
            <line x1="47" y1="26" x2="20" y2="90" />
            <line x1="53" y1="26" x2="80" y2="90" />
            <path d="M30,65 Q50,75 70,65" />
            <line x1="50" y1="14" x2="50" y2="6" />
          </g>

          {/* Far Top Right: School Backpack & Globe (Teal & Blue) */}
          <g transform="translate(1260, 45) scale(0.95)" stroke="#14b8a6">
            {/* Globe */}
            <circle cx="50" cy="50" r="35" />
            <ellipse cx="50" cy="50" rx="16" ry="35" />
            <line x1="15" y1="50" x2="85" y2="50" />
            <path d="M20,30 Q50,40 80,30" />
            <path d="M20,70 Q50,60 80,70" />
            <path d="M50,10 A42,42 0 0,1 50,90 L50,100" />
            <line x1="30" y1="100" x2="70" y2="100" />
          </g>

          {/* Bottom Left: Test Exam Paper & Pencil (Rose & Lime) */}
          <g transform="translate(90, 360) scale(1)" stroke="#f43f5e">
            {/* Exam Paper with A+ */}
            <rect x="15" y="10" width="70" height="90" rx="4" />
            <line x1="28" y1="28" x2="50" y2="28" />
            <line x1="28" y1="40" x2="68" y2="40" />
            <line x1="28" y1="52" x2="68" y2="52" />
            <line x1="28" y1="64" x2="55" y2="64" />
            <circle cx="68" cy="78" r="12" fill="#f43f5e" fillOpacity="0.25" />
            <path d="M64,83 L68,73 L72,83 M65,80 L71,80" />
            <path d="M75,76 L79,76 M77,74 L77,78" />
          </g>

          <g transform="translate(230, 420) scale(0.85)" stroke="#84cc16">
            {/* Pencil & Ruler */}
            <path d="M10,80 L15,60 L70,5 L85,20 L30,75 Z" />
            <polygon points="10,80 15,60 30,75" fill="#84cc16" fillOpacity="0.25" />
            <line x1="60" y1="15" x2="75" y2="30" />
            <rect x="40" y="70" width="90" height="20" rx="2" transform="rotate(-20 40 70)" />
            <line x1="55" y1="68" x2="55" y2="76" transform="rotate(-20 40 70)" />
            <line x1="70" y1="68" x2="70" y2="76" transform="rotate(-20 40 70)" />
            <line x1="85" y1="68" x2="85" y2="76" transform="rotate(-20 40 70)" />
            <line x1="100" y1="68" x2="100" y2="76" transform="rotate(-20 40 70)" />
          </g>

          {/* Bottom Center: Trophy & Calculator (Amber / Gold & Sky) */}
          <g transform="translate(540, 360) scale(1)" stroke="#fbbf24">
            {/* Trophy */}
            <path d="M25,20 L75,20 L65,55 C60,70 40,70 35,55 Z" />
            <path d="M25,26 C12,26 12,46 27,48" />
            <path d="M75,26 C88,26 88,46 73,48" />
            <line x1="50" y1="68" x2="50" y2="85" />
            <rect x="30" y="85" width="40" height="12" rx="2" />
            {/* Star on trophy */}
            <polygon points="50,30 52,36 58,36 53,40 55,46 50,42 45,46 47,40 42,36 48,36" fill="#fbbf24" fillOpacity="0.5" />
          </g>

          <g transform="translate(740, 370) scale(0.95)" stroke="#38bdf8">
            {/* Calculator / Tech Device */}
            <rect x="15" y="10" width="55" height="80" rx="6" />
            <rect x="23" y="20" width="39" height="18" rx="2" />
            <circle cx="28" cy="50" r="3" fill="#38bdf8" />
            <circle cx="42" cy="50" r="3" fill="#38bdf8" />
            <circle cx="56" cy="50" r="3" fill="#38bdf8" />
            <circle cx="28" cy="62" r="3" fill="#38bdf8" />
            <circle cx="42" cy="62" r="3" fill="#38bdf8" />
            <circle cx="56" cy="62" r="3" fill="#38bdf8" />
            <circle cx="28" cy="74" r="3" fill="#38bdf8" />
            <circle cx="42" cy="74" r="3" fill="#38bdf8" />
            <circle cx="56" cy="74" r="3" fill="#38bdf8" />
          </g>

          {/* Bottom Right: Books Stack & Stopwatch (Cyan & Violet) */}
          <g transform="translate(1020, 370) scale(1)" stroke="#06b6d4">
            {/* Stack of books */}
            <rect x="15" y="65" width="80" height="16" rx="2" />
            <line x1="30" y1="65" x2="30" y2="81" />
            <rect x="20" y="47" width="70" height="16" rx="2" />
            <line x1="35" y1="47" x2="35" y2="63" />
            <rect x="25" y="29" width="60" height="16" rx="2" />
            <line x1="40" y1="29" x2="40" y2="45" />
            {/* Apple on top */}
            <circle cx="55" cy="20" r="8" fill="#f43f5e" stroke="#f43f5e" fillOpacity="0.4" />
            <path d="M55,12 Q58,6 63,7" stroke="#10b981" />
          </g>

          <g transform="translate(1240, 360) scale(1.05)" stroke="#a855f7">
            {/* Stopwatch / Exam Timer */}
            <circle cx="50" cy="55" r="32" />
            <line x1="50" y1="55" x2="50" y2="35" />
            <line x1="50" y1="55" x2="64" y2="55" />
            <line x1="50" y1="23" x2="50" y2="15" />
            <rect x="42" y="11" width="16" height="5" rx="1.5" />
            <line x1="72" y1="30" x2="78" y2="24" />
          </g>

          {/* Floating Math & Knowledge Symbols with Color Variant Palette */}
          <g opacity="0.85">
            <text x="360" y="180" fontSize="24" fontFamily="serif" fill="#10b981">∑</text>
            <text x="740" y="160" fontSize="26" fontFamily="serif" fill="#f59e0b">π</text>
            <text x="980" y="190" fontSize="22" fontFamily="serif" fill="#a855f7">√x</text>
            <text x="460" y="480" fontSize="24" fontFamily="serif" fill="#06b6d4">∞</text>
            <text x="1190" y="240" fontSize="20" fontFamily="serif" fill="#f43f5e">f(x)</text>
            <text x="80" y="230" fontSize="22" fontFamily="serif" fill="#38bdf8">E = mc²</text>
          </g>
        </svg>
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Column */}
          <div className="space-y-4 md:col-span-1">
            <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView('home')}>
              <div className="rounded-xl overflow-hidden shadow-md shadow-[#00a854]/25">
                <MedhaLogo className="h-9 w-9" withBackground />
              </div>
              <span className="font-bold text-lg text-white">{displaySiteName}</span>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              {displaySiteName} একটি প্রফেশনাল ও শিক্ষার্থী বান্ধব অনলাইন MCQ প্রস্তুতি মূল্যায়ন প্ল্যাটফর্ম। BCS, ব্যাংক এবং ১৩ - ২০ তম গ্রেড MCQ পরীক্ষার সেরা প্রস্তুতির জন্য।
            </p>
            <div className="text-xs text-slate-300 font-medium pt-1 flex items-center gap-1.5 flex-wrap">
              <span className="text-slate-400">Founder & Developer:</span>
              <a
                href="https://www.facebook.com/prosenjitbiswas47"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:text-emerald-400 font-semibold underline decoration-primary/40 hover:decoration-emerald-400 transition-colors inline-flex items-center gap-1"
                title="Prosenjit Biswas Facebook Profile"
              >
                Prosenjit Biswas
                <Facebook className="h-3.5 w-3.5 inline text-[#1877F2]" />
              </a>
            </div>
            <div className="flex space-x-3 pt-2">
              {ps.facebookUrl && (
                <a
                  href={ps.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${displaySiteName} ফেসবুক পেজ`}
                  aria-label="Facebook Page"
                  className="p-2.5 bg-slate-800/80 text-slate-300 hover:bg-[#1877F2] hover:text-white hover:scale-110 hover:shadow-lg hover:shadow-[#1877F2]/30 active:scale-95 rounded-xl transition-all duration-300 transform border border-slate-700/50 hover:border-transparent flex items-center justify-center group"
                >
                  <Facebook className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" />
                </a>
              )}
              {ps.telegramUrl && (
                <a
                  href={ps.telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${displaySiteName} টেলিগ্রাম চ্যানেল`}
                  aria-label="Telegram"
                  className="p-2.5 bg-slate-800/80 text-slate-300 hover:bg-[#229ED9] hover:text-white hover:scale-110 hover:shadow-lg hover:shadow-[#229ED9]/30 active:scale-95 rounded-xl transition-all duration-300 transform border border-slate-700/50 hover:border-transparent flex items-center justify-center group"
                >
                  <svg className="w-4 h-4 fill-current transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24">
                    <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.446 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.121l-6.871 4.326-2.962-.924c-.643-.204-.657-.643.136-.953l11.57-4.458c.538-.196 1.006.128.832.943z" />
                  </svg>
                </a>
              )}
              {ps.whatsappUrl && (
                <a
                  href={ps.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`WhatsApp সাপোর্ট (${ps.helplinePhone || '01873-423847'})`}
                  aria-label="WhatsApp Support"
                  className="p-2.5 bg-slate-800/80 text-slate-300 hover:bg-[#25D366] hover:text-white hover:scale-110 hover:shadow-lg hover:shadow-[#25D366]/30 active:scale-95 rounded-xl transition-all duration-300 transform border border-slate-700/50 hover:border-transparent flex items-center justify-center group"
                >
                  <svg className="w-4 h-4 fill-current transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24">
                    <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                  </svg>
                </a>
              )}
              {ps.youtubeUrl && (
                <a
                  href={ps.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="YouTube চ্যানেল"
                  aria-label="YouTube Channel"
                  className="p-2.5 bg-slate-800/80 text-slate-300 hover:bg-[#FF0000] hover:text-white hover:scale-110 hover:shadow-lg hover:shadow-[#FF0000]/30 active:scale-95 rounded-xl transition-all duration-300 transform border border-slate-700/50 hover:border-transparent flex items-center justify-center group"
                >
                  <Youtube className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" />
                </a>
              )}
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-white font-semibold text-sm tracking-wider uppercase mb-4">গুরুত্বপূর্ণ লিঙ্ক</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a href="/" onClick={(e) => { e.preventDefault(); setView('home'); }} className="hover:text-primary transition-colors duration-200 block">হোম পেজ</a>
              </li>
              <li>
                <a href="/all-job-result" onClick={(e) => { e.preventDefault(); setView('job-result'); }} className="hover:text-emerald-400 text-emerald-300 font-semibold transition-colors duration-200 block">চাকরি পরীক্ষার ফলাফল</a>
              </li>
              <li>
                <a href="/study-materials" onClick={(e) => { e.preventDefault(); setView('study-materials'); }} className="hover:text-primary transition-colors duration-200 block">স্টাডি ম্যাটেরিয়ালস</a>
              </li>
              <li>
                <a href="/articles" onClick={(e) => { e.preventDefault(); setView('articles'); }} className="hover:text-emerald-400 text-slate-300 font-medium transition-colors duration-200 block">আর্টিকেল ও গাইডলাইন</a>
              </li>
              <li>
                <a href="/live-exam" onClick={(e) => { e.preventDefault(); setView('live-exam'); }} className="hover:text-primary transition-colors duration-200 block">লাইভ মডেল টেস্ট</a>
              </li>
              <li>
                <a href="/job-questionbank" onClick={(e) => { e.preventDefault(); setView('job-questionbank'); }} className="hover:text-primary transition-colors duration-200 block">জব প্রশ্নব্যাংক</a>
              </li>
              <li>
                <a href="/age-calculator" onClick={(e) => { e.preventDefault(); setView('age-calculator'); }} className="hover:text-primary transition-colors duration-200 block">চাকরির বয়স ক্যালকুলেটর</a>
              </li>
              <li>
                <a href="/daily-practice" onClick={(e) => { e.preventDefault(); setView('daily-practice'); }} className="hover:text-primary transition-colors duration-200 block">দৈনিক প্র্যাকটিস</a>
              </li>
              {ps.facebookUrl && (
                <li>
                  <a
                    href={ps.facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-emerald-400 text-emerald-400/90 font-medium transition-colors duration-200 inline-flex items-center gap-1.5 group"
                    title={`Exam Routine - ${displaySiteName} অফিসিয়াল ফেসবুক পেজ`}
                  >
                    <span>Exam Routine</span>
                    <ExternalLink className="h-3 w-3 opacity-70 group-hover:opacity-100 transition-opacity" />
                  </a>
                </li>
              )}
              <li>
                <button onClick={() => setView('dashboard')} className="hover:text-primary transition-colors duration-200 text-left">স্টুডেন্ট ড্যাশবোর্ড</button>
              </li>
              <li>
                <button onClick={() => setView('referral')} className="hover:text-amber-400 text-amber-400/90 font-medium transition-colors duration-200 text-left">রেফারেল প্রোগ্রাম</button>
              </li>
            </ul>
          </div>

          {/* আমাদের তথ্য */}
          <div>
            <h3 className="text-white font-semibold text-sm tracking-wider uppercase mb-4">আমাদের তথ্য</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a href="/about-us" onClick={(e) => { e.preventDefault(); setView('about-us'); }} className="hover:text-primary transition-colors duration-200 inline-flex items-center gap-2 text-slate-300 group">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.65)] group-hover:scale-125 transition-transform shrink-0" aria-hidden="true" />
                  <span>About Us</span>
                </a>
              </li>
              <li>
                <a href="/contact-us" onClick={(e) => { e.preventDefault(); setView('contact-us'); }} className="hover:text-primary transition-colors duration-200 inline-flex items-center gap-2 text-slate-300 group">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.65)] group-hover:scale-125 transition-transform shrink-0" aria-hidden="true" />
                  <span>Contact Us</span>
                </a>
              </li>
              <li>
                <a href="/faq" onClick={(e) => { e.preventDefault(); setView('faq'); }} className="hover:text-primary transition-colors duration-200 inline-flex items-center gap-2 text-slate-300 group">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.65)] group-hover:scale-125 transition-transform shrink-0" aria-hidden="true" />
                  <span>সাধারণ প্রশ্নোত্তর (FAQ)</span>
                </a>
              </li>
              <li>
                <a href="/privacy-policy" onClick={(e) => { e.preventDefault(); setView('privacy-policy'); }} className="hover:text-primary transition-colors duration-200 inline-flex items-center gap-2 text-slate-300 group">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.65)] group-hover:scale-125 transition-transform shrink-0" aria-hidden="true" />
                  <span>Privacy Policy</span>
                </a>
              </li>
              <li>
                <a href="/terms-and-conditions" onClick={(e) => { e.preventDefault(); setView('terms-and-conditions'); }} className="hover:text-primary transition-colors duration-200 inline-flex items-center gap-2 text-slate-300 group">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.65)] group-hover:scale-125 transition-transform shrink-0" aria-hidden="true" />
                  <span>Terms &amp; Conditions</span>
                </a>
              </li>
              <li>
                <a href="/delete-account" onClick={(e) => { e.preventDefault(); setView('delete-account'); }} className="hover:text-rose-400 transition-colors duration-200 inline-flex items-center gap-2 text-slate-300 group">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.65)] group-hover:scale-125 transition-transform shrink-0" aria-hidden="true" />
                  <span>Delete Account</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Contact Details & Security */}
          <div className="space-y-3 text-sm text-slate-400">
            <h3 className="text-white font-semibold text-sm tracking-wider uppercase mb-4">যোগাযোগ</h3>
            <div className="flex items-start gap-2.5">
              <MapPin className="h-4.5 w-4.5 text-primary shrink-0" />
              <span>{ps.officeAddress || 'মাদারীপুর, ঢাকা, বাংলাদেশ'}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="h-4.5 w-4.5 text-primary shrink-0" />
              <span>
                <a href={`tel:${phoneDigits}`} className="hover:text-emerald-400 transition-colors">
                  {ps.helplinePhone || '01873-423847'}
                </a>
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <Mail className="h-4.5 w-4.5 text-primary shrink-0" />
              <a href={`mailto:${ps.supportEmail || 'support@medhaexam.com'}`} className="hover:text-emerald-400 transition-colors">
                {ps.supportEmail || 'support@medhaexam.com'}
              </a>
            </div>
            <div className="pt-2 flex items-center gap-2 text-xs text-emerald-400">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>১০০% সুরক্ষিত ও এনক্রিপ্টেড পেমেন্ট</span>
            </div>
          </div>
        </div>

        {/* Payment Partners Showcase */}
        <div className="mt-10 pt-8 border-t border-slate-800/80">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-5 bg-slate-800/50 backdrop-blur-md border border-slate-700/60 rounded-2xl p-5 md:px-7">
            <div className="text-center lg:text-left">
              <h4 className="text-white font-semibold text-sm sm:text-base tracking-wide">
                Our Payment Partner's
              </h4>
            </div>

            {/* Horizontal Aligned Uniform Payment Logos (Same Height & Width) */}
            <PaymentPartnersBar />
          </div>
        </div>

        <div className="border-t border-slate-800 mt-8 pt-6 flex flex-col md:flex-row justify-between items-center text-xs text-slate-500 gap-4">
          <p>© ২০২৬ {displaySiteName}। সর্বস্বত্ব সংরক্ষিত। <span className="hidden sm:inline">|</span> <span className="text-slate-400">Founder & Developer: <a href="https://www.facebook.com/prosenjitbiswas47" target="_blank" rel="noopener noreferrer" className="hover:text-primary underline">Prosenjit Biswas</a></span></p>
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <button
              onClick={() => setView('privacy-policy')}
              className="hover:text-primary transition-colors cursor-pointer text-slate-400"
            >
              Privacy Policy
            </button>
            <button
              onClick={() => setView('terms-and-conditions')}
              className="hover:text-primary transition-colors cursor-pointer text-slate-400"
            >
              Terms &amp; Conditions
            </button>
            <button
              onClick={() => setView('delete-account')}
              className="hover:text-rose-400 transition-colors cursor-pointer text-slate-400"
            >
              Delete Account
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

