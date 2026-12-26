/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { scrollPageToTopInstant } from './lib/scrollUtils';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import MobileBottomNav from './components/MobileBottomNav';
import HomeView from './components/HomeView';
import LoginView from './components/LoginView';
import DashboardView from './components/DashboardView';
import ExamView from './components/ExamView';
import ResultView from './components/ResultView';
import ProfileView from './components/ProfileView';
import ReferralDashboard from './components/ReferralDashboard';
import AdminView from './components/AdminView';
import StudyMaterialsView from './components/StudyMaterialsView';
import AgeCalculatorView from './components/AgeCalculatorView';
import DailyPracticeView from './components/DailyPracticeView';
import WrongQuestionView from './components/WrongQuestionView';
import JobExaminationResultsView from './components/JobExaminationResultsView';
import SubmissionSuccessAnimation from './components/SubmissionSuccessAnimation';
import PrivacyPolicyView from './components/PrivacyPolicyView';
import TermsAndConditionsView from './components/TermsAndConditionsView';
import DeleteAccountView from './components/DeleteAccountView';
import AboutUsView from './components/AboutUsView';
import ContactUsView from './components/ContactUsView';
import ArticlesView from './components/ArticlesView';
import ArticleDetailView from './components/ArticleDetailView';
import JobExamBatchView from './components/JobExamBatchView';
import NotificationPromptBanner from './components/NotificationPromptBanner';
import FaqSection from './components/FaqSection';
import BreadcrumbNav, { BreadcrumbItem } from './components/BreadcrumbNav';
import DoptorPageView from './components/DoptorPageView';
import { getDoptorByPath, getDoptorByView } from './lib/doptorUtils';
import { Wrench, Phone, Mail, LogIn, LogOut, ShieldAlert } from 'lucide-react';
import MedhaLogo from './components/MedhaLogo';
import WelcomePopupModal from './components/WelcomePopupModal';
import { applySEO } from './utils/seo';
import { 
  syncCurrentDeviceToken, 
  setupGlobalRealtimeNotificationWatcher 
} from './services/notificationService';
import {
  DEFAULT_PLATFORM_SETTINGS,
  subscribeToPlatformSettings,
} from './services/platformSettingsService';

import { Exam, ExamResult, MinistryQuestionBank, UserProfile, UpcomingExamSettings, PlatformSettings } from './types';
import { INITIAL_EXAMS, INITIAL_MINISTRY_BANKS } from './data';
import {
  subscribeToExams,
  saveExamToFirestore,
  deleteExamFromFirestore,
  deleteExamPermanently,
  deleteUpcomingExamFromFirestore,
  deleteUpcomingExamFromSiteSettings,
  saveResultToFirestore,
  subscribeToUpcomingExamSettings,
  saveUpcomingExamSettings,
  updateExamArchiveStatus,
  updateExamToUpcoming,
  safeTimestampToString,
  safeDateOnlyString,
  generateReferralCode,
  KNOWN_PURGED_EXAM_IDS,
  KNOWN_PURGED_MINISTRY_IDS,
  subscribeToDeletionRegistry,
  migratePrefixedExamIdsInFirestore,
} from './services/firestoreService';
import { matchesExamId } from './lib/examIdUtils';
import { isScheduledLiveTimeReached } from './lib/dateUtils';
import {
  syncResultToGoogleSheets,
  syncStudentToGoogleSheets,
  syncExamToGoogleSheets,
  startFirestoreRealtimeSheetsSync
} from './services/googleSheetsService';
import { isGoogleConnected } from './lib/googleAuth';
import {
  saveMinistryQuestionBankToFirestore,
  deleteMinistryQuestionBankFromFirestore,
  sortMinistryQuestionBanks,
} from './services/questionBankService';

import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc, deleteDoc, getDocFromServer, onSnapshot, collection } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';

// Verify Connection to Firestore gracefully
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'siteSettings', 'upcomingExam'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();

const ADMIN_EMAILS = [
  'pbprosen1971@gmail.com',
];

const isAdminEmailAddress = (email?: string | null): boolean => {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.toLowerCase().trim());
};

const isUserAdminAccount = (u?: UserProfile | null): boolean => {
  if (!u) return false;
  return isAdminEmailAddress(u.email);
};

const safeDecodeSlug = (raw: string): string => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

const pathToView = (pathname: string): string => {
  const p = pathname.toLowerCase().replace(/\/$/, '') || '/';
  if (p === '/live-exam' || p === '/live-exams' || p === '/liveexam') return 'live-exam';
  if (p === '/job-exam-batch' || p === '/job-exam-batches' || p.startsWith('/job-exam-batch/')) return 'job-exam-batch';
  if (p === '/job-questionbank' || p === '/questionbank' || p === '/question-bank' || p === '/jobquestionbank') return 'job-questionbank';
  if (p === '/all-job-result' || p === '/all-job-results' || p === '/job-result' || p === '/job-results' || p === '/alljobresult' || p.startsWith('/all-job-result/')) return 'job-result';
  if (p === '/registration' || p === '/register') return 'register';
  if (p === '/login') return 'login';
  if (p === '/exam') return 'exam';
  if (p === '/result') return 'result';
  if (p === '/profile') return 'profile';
  if (p === '/admin') return 'admin';
  if (p === '/dashboard') return 'dashboard';
  if (p === '/daily-practice' || p === '/dailypractice' || p === '/daily') return 'daily-practice';
  if (p === '/wrong-questions' || p === '/wrong-question' || p === '/wrongquestions') return 'wrong-questions';
  if (p === '/study-materials' || p === '/study-material' || p === '/materials' || p === '/studymaterials' || p.startsWith('/study-materials/')) return 'study-materials';
  if (p === '/articles' || p === '/article' || p === '/all-articles') return 'articles';
  if (p.startsWith('/article/')) return 'article-detail';
  if (p === '/age-calculator' || p === '/agecalculator') return 'age-calculator';
  if (p === '/referral') return 'referral';
  if (p === '/privacy-policy' || p === '/privacy') return 'privacy-policy';
  if (p === '/terms-and-conditions' || p === '/terms') return 'terms-and-conditions';
  if (p === '/delete-account' || p === '/deleteaccount') return 'delete-account';
  if (p === '/about' || p === '/about-us' || p === '/aboutus') return 'about-us';
  if (p === '/contact' || p === '/contact-us' || p === '/contactus' || p === '/contract-us') return 'contact-us';
  if (p === '/faq' || p === '/faqs') return 'faq';
  const doptorFromPath = getDoptorByPath(p);
  if (doptorFromPath) return doptorFromPath.viewKey;
  return 'home';
};

const viewToPath = (view: string, slug?: string): string => {
  switch (view) {
    case 'live-exam':
      return '/live-exam';
    case 'job-exam-batch':
      return slug ? `/job-exam-batch/${encodeURIComponent(slug)}` : '/job-exam-batch';
    case 'job-questionbank':
      return '/job-questionbank';
    case 'job-result':
      return slug ? `/all-job-result/${encodeURIComponent(slug)}` : '/all-job-result';
    case 'register':
      return '/registration';
    case 'login':
      return '/login';
    case 'exam':
      return '/exam';
    case 'result':
      return '/result';
    case 'profile':
      return '/profile';
    case 'admin':
      return '/admin';
    case 'dashboard':
      return '/dashboard';
    case 'daily-practice':
      return '/daily-practice';
    case 'wrong-questions':
      return '/wrong-questions';
    case 'study-materials':
      return slug ? `/study-materials/${encodeURIComponent(slug)}` : '/study-materials';
    case 'articles':
      return '/articles';
    case 'article-detail':
      return slug ? `/article/${slug}` : '/articles';
    case 'age-calculator':
      return '/age-calculator';
    case 'referral':
      return '/referral';
    case 'privacy-policy':
      return '/privacy-policy';
    case 'terms-and-conditions':
      return '/terms-and-conditions';
    case 'delete-account':
      return '/delete-account';
    case 'about-us':
      return '/about-us';
    case 'contact-us':
      return '/contact-us';
    case 'faq':
      return '/faq';
    case 'home':
      return '/';
    default: {
      const doptorFromView = getDoptorByView(view);
      return doptorFromView ? doptorFromView.routePath : '/';
    }
  }
};

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();

  // Global States
  const [currentView, setCurrentView] = useState<string>(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const ref = urlParams.get('ref');
      if (ref) {
        localStorage.setItem('pending_referral_code', ref.trim().toUpperCase());
      }
      return pathToView(window.location.pathname);
    } catch {
      return 'home';
    }
  });
  const prevScrollViewRef = useRef<string | null>(null);
  const pendingHomeAnchorRef = useRef<string | null>(null);
  const skipNextScrollToTopRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'manual';
      }
    } catch {}
  }, []);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [dismissedWelcomePopupKey, setDismissedWelcomePopupKey] = useState<string>('');
  const [hasManualThemeOverride, setHasManualThemeOverride] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('theme_mode');
      return saved === 'dark' || saved === 'light';
    } catch {
      return false;
    }
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('theme_mode');
      return saved === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    if (!hasManualThemeOverride) {
      setDarkMode(platformSettings.defaultTheme === 'dark');
    }
  }, [platformSettings.defaultTheme, hasManualThemeOverride]);

  const toggleDarkMode = () => {
    setHasManualThemeOverride(true);
    setDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('theme_mode', next ? 'dark' : 'light');
      } catch {}
      return next;
    });
  };

  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('active_user_session');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && isAdminEmailAddress(parsed.email)) {
          parsed.role = 'admin';
        } else if (parsed && parsed.role === 'admin' && !isAdminEmailAddress(parsed.email)) {
          parsed.role = 'student';
        }
        return parsed;
      }
    } catch (e) {}
    return null;
  });
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);
  const [isExamsLoading, setIsExamsLoading] = useState<boolean>(true);
  const [isResultsLoading, setIsResultsLoading] = useState<boolean>(true);
  const [ministryBanks, setMinistryBanks] = useState<MinistryQuestionBank[]>([]);
  const [upcomingExamSettings, setUpcomingExamSettings] = useState<UpcomingExamSettings | null>(null);

  // Selection states
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [selectedResult, setSelectedResult] = useState<ExamResult | null>(null);
  const [selectedArticleSlug, setSelectedArticleSlug] = useState<string>(() => {
    try {
      const p = window.location.pathname;
      if (p.startsWith('/article/')) {
        return safeDecodeSlug(p.replace(/^\/article\//, '')).replace(/\/$/, '');
      }
    } catch {}
    return '';
  });
  const [selectedMaterialSlug, setSelectedMaterialSlug] = useState<string>(() => {
    try {
      const p = window.location.pathname;
      if (p.startsWith('/study-materials/')) {
        return safeDecodeSlug(p.replace(/^\/study-materials\//, '')).replace(/\/$/, '');
      }
    } catch {}
    return '';
  });
  const [selectedJobCourseSlug, setSelectedJobCourseSlug] = useState<string>(() => {
    try {
      const p = window.location.pathname;
      if (p.startsWith('/job-exam-batch/')) {
        return safeDecodeSlug(p.replace(/^\/job-exam-batch\//, '')).replace(/\/$/, '');
      }
      const qp = new URLSearchParams(window.location.search).get('course');
      if (qp) return qp.trim();
    } catch {}
    return '';
  });
  const [selectedJobResultSlug, setSelectedJobResultSlug] = useState<string>(() => {
    try {
      const p = window.location.pathname;
      if (p.startsWith('/all-job-result/')) {
        return safeDecodeSlug(p.replace(/^\/all-job-result\//, '')).replace(/\/$/, '');
      }
      const urlParams = new URLSearchParams(window.location.search);
      const qp = urlParams.get('id') || urlParams.get('resultId');
      if (qp) return qp.trim();
    } catch {}
    return '';
  });

  // Subtle Success Animation on Firestore Submission
  const [showSubmitSuccess, setShowSubmitSuccess] = useState<boolean>(false);
  const [submittedExamTitle, setSubmittedExamTitle] = useState<string>('');
  const hasMigratedExamIdsRef = useRef<boolean>(false);

  // Subscribe to Firebase Auth State Changes and real-time user document listener
  useEffect(() => {
    let unsubscribeDoc: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubscribeDoc) {
        unsubscribeDoc();
        unsubscribeDoc = null;
      }

      if (firebaseUser) {
        const isAdminEmail = isAdminEmailAddress(firebaseUser.email);
        if (isAdminEmail && firebaseUser.emailVerified && !hasMigratedExamIdsRef.current) {
          hasMigratedExamIdsRef.current = true;
          migratePrefixedExamIdsInFirestore().catch(() => {});
        }

        // Enforce Firebase Auth Email Verification for all password accounts
        const isPasswordProvider = firebaseUser.providerData.some(p => p.providerId === 'password');
        if (isPasswordProvider && !firebaseUser.emailVerified) {
          await signOut(auth);
          setUser(null);
          localStorage.removeItem('active_user_session');
          return;
        }

        try {
          // Listen to user document in real-time
          unsubscribeDoc = onSnapshot(doc(db, 'users', firebaseUser.uid), async (docSnap) => {
            const nowIso = new Date().toISOString();
            let profileData: UserProfile;

            if (docSnap.exists()) {
              const data = docSnap.data();
              let isPrem = !!data.isPremium;
              let isPremDate = data.isPremiumDate || data.inPremiumDate || data['inpremium date'] || '';
              let isPremExpiryDate = data.isPremiumExpiryDate || data.inPremiumExpiryDate || data['inpremium expiry date'] || '';

              // Auto-check premium expiration
              if (isPrem && isPremExpiryDate) {
                const expTime = new Date(isPremExpiryDate).getTime();
                if (!isNaN(expTime) && expTime < Date.now()) {
                  isPrem = false;
                  isPremDate = '';
                  isPremExpiryDate = '';
                  try {
                    await setDoc(doc(db, 'users', firebaseUser.uid), {
                      isPremium: false,
                      isPremiumDate: '',
                      isPremiumExpiryDate: '',
                      inPremiumDate: '',
                      inPremiumExpiryDate: '',
                    }, { merge: true });
                  } catch (e) {
                    console.warn("Failed to update expired premium in Firestore:", e);
                  }
                }
              }

              const userEmail = (firebaseUser.email || '').toLowerCase().trim();
              const isFounderProsenjit = userEmail === 'pbprosen1971@gmail.com';
              const providerDisplayName = firebaseUser.providerData?.find(p => p.displayName)?.displayName || '';
              const authDisplayName = firebaseUser.displayName || providerDisplayName;
              
              const rawStoredName = data.name || data.fullName || data.displayName || '';
              let resolvedName = '';

              if (rawStoredName && rawStoredName !== 'Prosenjit Biswas') {
                resolvedName = rawStoredName;
              } else if (isFounderProsenjit) {
                resolvedName = rawStoredName || authDisplayName || 'Prosenjit Biswas';
              } else if (authDisplayName && authDisplayName !== 'Prosenjit Biswas') {
                resolvedName = authDisplayName;
              } else if (rawStoredName && rawStoredName !== 'Prosenjit Biswas') {
                resolvedName = rawStoredName;
              } else if (firebaseUser.email) {
                resolvedName = firebaseUser.email.split('@')[0];
              } else {
                resolvedName = 'শিক্ষার্থী';
              }

              // Auto-repair Firestore user document if corrupted with "Prosenjit Biswas"
              if (
                (data.name === 'Prosenjit Biswas' || data.fullName === 'Prosenjit Biswas' || data.displayName === 'Prosenjit Biswas') &&
                !isFounderProsenjit &&
                resolvedName &&
                resolvedName !== 'Prosenjit Biswas'
              ) {
                try {
                  await setDoc(doc(db, 'users', firebaseUser.uid), {
                    name: resolvedName,
                    fullName: resolvedName,
                    displayName: resolvedName,
                  }, { merge: true });
                } catch (repairErr) {
                  console.warn("Auto-repair user name in Firestore failed:", repairErr);
                }
              }

              profileData = {
                id: firebaseUser.uid,
                uid: firebaseUser.uid,
                name: resolvedName,
                fullName: resolvedName,
                displayName: resolvedName,
                email: String(data.email || firebaseUser.email || ''),
                phone: String(data.phone || ''),
                photoURL: String(data.photoURL || data.avatar || firebaseUser.photoURL || ''),
                avatar: String(data.avatar || data.photoURL || firebaseUser.photoURL || ''),
                role: isAdminEmail ? 'admin' : 'student',
                accountStatus: (data.accountStatus === 'blocked' ? 'blocked' : 'active') as 'active' | 'blocked',
                createdAt: safeTimestampToString(data.createdAt, nowIso),
                lastLogin: nowIso,
                institution: String(data.institution || (isAdminEmail ? 'মেধা এক্সাম এডমিন সেল' : '')),
                joinedDate: safeDateOnlyString(data.joinedDate || data.createdAt, new Date().toLocaleDateString('bn-BD')),
                earnedCertificates: Array.isArray(data.earnedCertificates) ? data.earnedCertificates : [],
                isPremium: isPrem,
                isPremiumDate: safeTimestampToString(isPremDate, ''),
                isPremiumExpiryDate: safeTimestampToString(isPremExpiryDate, ''),
                inPremiumDate: safeTimestampToString(isPremDate, ''),
                inPremiumExpiryDate: safeTimestampToString(isPremExpiryDate, ''),
                referralCode: data.referralCode || '',
                referralCount: Number(data.referralCount || 0),
                referredBy: data.referredBy || '',
                referredAt: safeTimestampToString(data.referredAt, ''),
              };

              // Ensure admin emails always have role: 'admin' persisted in Firestore
              if (isAdminEmail && data.role !== 'admin') {
                setDoc(doc(db, 'users', firebaseUser.uid), { role: 'admin' }, { merge: true }).catch(() => {});
              }
              // Auto-generate referral code if not present yet
              if (!profileData.referralCode) {
                const generatedCode = generateReferralCode(resolvedName);
                profileData.referralCode = generatedCode;
                setDoc(doc(db, 'users', firebaseUser.uid), {
                  referralCode: generatedCode,
                  referralCount: Number(data.referralCount || 0)
                }, { merge: true }).catch(() => {});
              }
            } else {
              // Initial profile creation if doc doesn't exist yet in Firestore
              const providerDisplayName = firebaseUser.providerData?.find(p => p.displayName)?.displayName || '';
              const defaultName = firebaseUser.displayName || providerDisplayName || (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'শিক্ষার্থী');
              const displayName = isAdminEmail ? 'Prosenjit' : defaultName;
              const generatedCode = generateReferralCode(displayName);
              profileData = {
                id: firebaseUser.uid,
                uid: firebaseUser.uid,
                studentId: isAdminEmail ? '2JDRuYTnWuXwQFVAefh1GP1gWcy1' : firebaseUser.uid,
                name: displayName,
                fullName: displayName,
                displayName: displayName,
                email: firebaseUser.email || '',
                phone: isAdminEmail ? '০১৪৫৪৪৫৪৫' : '',
                photoURL: firebaseUser.photoURL || '',
                avatar: firebaseUser.photoURL || '',
                role: isAdminEmail ? 'admin' : 'student',
                accountStatus: 'active',
                createdAt: isAdminEmail ? '2026-08-05T17:05:59.331Z' : nowIso,
                registrationDate: isAdminEmail ? '2026-08-05T17:05:59.331Z' : nowIso,
                lastLogin: nowIso,
                institution: isAdminEmail ? 'ঢাকা কলেজ' : '',
                batch: isAdminEmail ? 'ঢাকা কলেজ' : '',
                joinedDate: isAdminEmail ? '2026-08-05' : new Date().toLocaleDateString('bn-BD'),
                earnedCertificates: [],
                isPremium: isAdminEmail ? true : false,
                isPremiumDate: isAdminEmail ? '2026-08-05' : '',
                isPremiumExpiryDate: isAdminEmail ? '2099-12-31' : '',
                inPremiumDate: isAdminEmail ? '2026-08-05' : '',
                inPremiumExpiryDate: isAdminEmail ? '2099-12-31' : '',
                referralCode: generatedCode,
                referralCount: 0,
                referredBy: '',
                referredAt: '',
              };
              try {
                await setDoc(doc(db, 'users', firebaseUser.uid), profileData, { merge: true });
              } catch (e) {
                console.warn("Failed to create initial user profile in Firestore", e);
              }
            }

            setUser(profileData);
            localStorage.setItem('active_user_session', JSON.stringify(profileData));
          }, (error) => {
            try {
              handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
            } catch (e) {
              console.warn("onSnapshot user doc error:", e);
            }
          });
        } catch (error) {
          console.error("Error in onAuthStateChanged flow:", error);
        }
      } else {
        setUser(null);
        localStorage.removeItem('active_user_session');
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeDoc) {
        unsubscribeDoc();
      }
    };
  }, []);

  // Sync FCM token when user profile is loaded or on mount
  useEffect(() => {
    syncCurrentDeviceToken(user).catch(() => {});
  }, [user]);

  // Global Realtime Notification Watcher across all open devices
  useEffect(() => {
    const unsub = setupGlobalRealtimeNotificationWatcher((newNotif) => {
      console.log('[Realtime Broadcast Received]:', newNotif.title);
    });
    return () => unsub();
  }, []);

  // Live listener for Exam Results collection in Firestore (Realtime DB sync)
  useEffect(() => {
    const resultsRef = collection(db, 'results');
    const unsubscribeResults = onSnapshot(resultsRef, (snapshot) => {
      const firestoreResults: ExamResult[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        firestoreResults.push({
          ...data,
          id: docSnap.id || data.id,
          userId: String(data.userId || data.studentId || 'guest'),
          studentId: String(data.studentId || data.userId || 'guest'),
          studentName: String(data.studentName || 'ইউজার'),
          studentEmail: String(data.studentEmail || ''),
          studentAvatar:
            typeof data.studentAvatar === 'string' && /^https?:\/\//i.test(data.studentAvatar.trim())
              ? data.studentAvatar.trim().slice(0, 1000)
              : typeof data.studentPhotoURL === 'string' && /^https?:\/\//i.test(data.studentPhotoURL.trim())
              ? data.studentPhotoURL.trim().slice(0, 1000)
              : '',
          examId: String(data.examId || ''),
          examTitle: String(data.examTitle || ''),
          subject: String(data.subject || ''),
          score: Number(data.score || 0),
          totalMarks: Number(data.totalMarks || 0),
          percentage: Number(data.percentage || 0),
          totalQuestions: Number(data.totalQuestions || 0),
          correctAnswers: Number(data.correctAnswers || 0),
          wrongAnswers: Number(data.wrongAnswers || 0),
          skippedAnswers: Number(data.skippedAnswers || 0),
          unansweredQuestions: Number(data.unansweredQuestions || 0),
          submittedAt: safeTimestampToString(data.submittedAt || data.createdAt, new Date().toISOString()),
          dateTaken: safeDateOnlyString(data.dateTaken || data.submittedAt || data.createdAt, new Date().toLocaleDateString('bn-BD')),
          timeSpentSeconds: Number(data.timeSpentSeconds || 0),
          subjectPerformance: data.subjectPerformance || {},
        } as ExamResult);
      });

      if (firestoreResults.length > 0) {
        setResults((prevResults) => {
          const map = new Map<string, ExamResult>();
          // 1. Add local/preset results first
          prevResults.forEach((r) => map.set(r.id, r));
          // 2. Override/Add real Firestore results
          firestoreResults.forEach((r) => map.set(r.id, r));
          const merged = Array.from(map.values());
          merged.sort((a, b) => b.id.localeCompare(a.id));
          localStorage.setItem('exam_results_sheet', JSON.stringify(merged));
          return merged;
        });
      }
      setIsResultsLoading(false);
    }, (err) => {
      console.warn("Exam results live snapshot error:", err);
      setIsResultsLoading(false);
    });

    return () => unsubscribeResults();
  }, []);

  // Payment Return Redirect Listener
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('payment') === 'success') {
      if (user) {
        const updated = { ...user, isPremium: true };
        setUser(updated);
        localStorage.setItem('active_user_session', JSON.stringify(updated));
        if (auth.currentUser) {
          setDoc(doc(db, 'users', auth.currentUser.uid), { isPremium: true }, { merge: true }).catch(() => {});
        }
      } else {
        const guestSession = localStorage.getItem('active_user_session');
        if (guestSession) {
          try {
            const parsed = JSON.parse(guestSession);
            parsed.isPremium = true;
            setUser(parsed);
            localStorage.setItem('active_user_session', JSON.stringify(parsed));
          } catch (e) {}
        }
      }
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [user]);

  // 2. Real-time Subscription to Exams Collection in Firestore
  useEffect(() => {
    const normalizeExamSubject = (exam: Exam): Exam => {
      const raw = exam.subject?.trim();
      const mapLegacyQuestionSubject = (qSub?: string) => {
        const trimmed = qSub?.trim();
        if (trimmed === 'আন্তর্জাতিক সাধারন জ্ঞান' || trimmed === 'আন্তর্জাতিক সাধারণ জ্ঞান') {
          return 'আন্তর্জাতিক বিষয়াবলি-GK';
        }
        if (trimmed === 'বাংলা' || trimmed === 'বাংলা ভাষা ও সাহিত্য') {
          return 'বাংলা সাহিত্য';
        }
        return qSub;
      };
      if (raw === 'আন্তর্জাতিক সাধারন জ্ঞান' || raw === 'আন্তর্জাতিক সাধারণ জ্ঞান') {
        return {
          ...exam,
          subject: 'আন্তর্জাতিক বিষয়াবলি-GK',
          questions: (exam.questions || []).map(q => ({
            ...q,
            subject: mapLegacyQuestionSubject(q.subject) || 'আন্তর্জাতিক বিষয়াবলি-GK'
          }))
        };
      }
      if (raw === 'বাংলা' || raw === 'বাংলা ভাষা ও সাহিত্য') {
        return {
          ...exam,
          subject: 'বাংলা সাহিত্য',
          questions: (exam.questions || []).map(q => ({
            ...q,
            subject: mapLegacyQuestionSubject(q.subject) || 'বাংলা সাহিত্য'
          }))
        };
      }
      if (raw === 'GK' || raw === 'সাধারণ জ্ঞান') {
        const isIntl = !!(exam.title && (exam.title.includes('বিশ্ব') || exam.title.includes('আন্তর্জাতিক') || exam.title.toLowerCase().includes('international')));
        const newSubject = isIntl ? 'আন্তর্জাতিক বিষয়াবলি-GK' : 'বাংলাদেশ বিষয়াবলি -GK';
        return {
          ...exam,
          subject: newSubject,
          questions: (exam.questions || []).map(q => ({
            ...q,
            subject: (q.subject === 'GK' || q.subject === 'সাধারণ জ্ঞান') ? newSubject : (mapLegacyQuestionSubject(q.subject) || newSubject)
          }))
        };
      }
      return {
        ...exam,
        questions: (exam.questions || []).map(q => ({
          ...q,
          subject: mapLegacyQuestionSubject(q.subject) || q.subject
        }))
      };
    };

    const unsubscribeExams = subscribeToExams((firestoreExams) => {
      let deletedIds: string[] = [...KNOWN_PURGED_EXAM_IDS];
      try {
        const local = JSON.parse(localStorage.getItem('deleted_exam_ids') || '[]');
        if (Array.isArray(local)) {
          deletedIds = Array.from(new Set([...deletedIds, ...local]));
        }
      } catch (e) {}
      const activeFirestoreExams = firestoreExams.filter(e =>
        !deletedIds.includes(e.id) && (!e.title || !deletedIds.includes(e.title.trim().toLowerCase()))
      );
      setExams(activeFirestoreExams.map(normalizeExamSubject));
      setIsExamsLoading(false);
    });

    return () => unsubscribeExams();
  }, []);

  // 2.5 Real-time Subscription to Upcoming Exam Site Settings in Firestore (siteSettings/upcomingExam)
  useEffect(() => {
    const unsubscribeUpcoming = subscribeToUpcomingExamSettings((settings) => {
      setUpcomingExamSettings(settings);
    });
    return () => unsubscribeUpcoming();
  }, []);

  // 2.6 Real-time Subscription to Global Platform Settings (siteSettings/platformConfig)
  useEffect(() => {
    const unsubscribePlatform = subscribeToPlatformSettings((settings) => {
      setPlatformSettings(settings);
    });
    return () => unsubscribePlatform();
  }, []);

  // 2.7 Dynamically synchronize browser tab favicon & apple-touch-icon with custom Site Logo
  useEffect(() => {
    const customLogo = (platformSettings.siteLogoUrl || '').trim();
    const iconLinks = document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="shortcut icon"]');
    iconLinks.forEach((link) => {
      if (!link.dataset.defaultHref) {
        link.dataset.defaultHref = link.getAttribute('href') || '/favicon-32x32.png';
      }
      link.setAttribute('href', customLogo || link.dataset.defaultHref);
    });
    const appleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (appleIcon) {
      if (!appleIcon.dataset.defaultHref) {
        appleIcon.dataset.defaultHref = appleIcon.getAttribute('href') || '/apple-touch-icon.png';
      }
      appleIcon.setAttribute('href', customLogo || appleIcon.dataset.defaultHref);
    }
  }, [platformSettings.siteLogoUrl]);

  // Helper to parse date strings safely
  const parseExamDate = (dateStr?: string): Date | null => {
    if (!dateStr) return null;
    const direct = new Date(dateStr);
    if (!isNaN(direct.getTime())) return direct;

    // Convert Bangla numerals if present
    const bnDigits: Record<string, string> = {
      '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
      '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9'
    };
    const engStr = dateStr.replace(/[০-৯]/g, m => bnDigits[m] || m);
    const fallback = new Date(engStr);
    if (!isNaN(fallback.getTime())) return fallback;

    return null;
  };

  // Keep a ref to the latest exams for periodic background checks without causing infinite effect loops
  const examsRef = React.useRef(exams);
  useEffect(() => {
    examsRef.current = exams;
  }, [exams]);

  // Periodic check (every 30 seconds):
  // 1. Auto-transition upcoming exams to 'live' ONLY when an explicit scheduled live time (with hours & minutes) has arrived.
  // 2. Auto-transition live exams to 'archive' when archiveTime has passed.
  useEffect(() => {
    const checkScheduledTransitions = async () => {
      const currentExams = examsRef.current;
      const now = new Date();

      for (const exam of currentExams) {
        // 1. If upcoming, check if explicit scheduled time set by admin has arrived (hours and minutes)
        if (exam.status === 'upcoming' && exam.isPublished !== false) {
          if (isScheduledLiveTimeReached(exam.startTime, (exam as any).examDateTime)) {
            try {
              await updateExamArchiveStatus(exam.id, 'live');
            } catch (err) {
              console.warn(`Error auto-transitioning exam ${exam.id} to live:`, err);
            }
          }
        }

        // 2. If live or scheduled, check if archiveTime has arrived
        if (exam.status !== 'archive' && exam.archiveTime) {
          const archDate = parseExamDate(exam.archiveTime);
          if (archDate && now >= archDate) {
            try {
              await updateExamArchiveStatus(exam.id, 'archive');
            } catch (err) {
              console.warn(`Error auto-archiving exam ${exam.id}:`, err);
            }
          }
        }
      }
    };

    const intervalTimer = setInterval(checkScheduledTransitions, 30000);
    return () => clearInterval(intervalTimer);
  }, []);

  // Global automatic Firestore -> Google Sheets real-time synchronization
  useEffect(() => {
    if (isGoogleConnected()) {
      const stop = startFirestoreRealtimeSheetsSync();
      return () => stop();
    }
  }, []);

  useEffect(() => {
    // 1. Initial filtered load from localStorage
    const savedBanks = localStorage.getItem('ministry_question_banks');
    if (savedBanks) {
      try {
        const parsed = JSON.parse(savedBanks);
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter(b => !KNOWN_PURGED_MINISTRY_IDS.includes(b.id));
          setMinistryBanks(sortMinistryQuestionBanks(filtered));
        }
      } catch (e) {}
    }

    // 2. Subscribe to Firestore /ministryQuestionBanks in real-time
    const unsubMinistry = onSnapshot(collection(db, 'ministryQuestionBanks'), (snapshot) => {
      const firestoreBanks: MinistryQuestionBank[] = [];
      snapshot.forEach((docSnap) => {
        const bId = docSnap.id;
        if (!KNOWN_PURGED_MINISTRY_IDS.includes(bId)) {
          firestoreBanks.push({ id: bId, ...docSnap.data() } as MinistryQuestionBank);
        }
      });

      const sortedBanks = sortMinistryQuestionBanks(firestoreBanks);
      setMinistryBanks(sortedBanks);
      localStorage.setItem('ministry_question_banks', JSON.stringify(sortedBanks));
      localStorage.setItem('ministry_banks_seeded', 'true');
    }, (err) => {
      console.warn("Could not listen to /ministryQuestionBanks in Firestore:", err);
    });

    return () => unsubMinistry();
  }, []);

  useEffect(() => {
    // Load or initialize user profile session
    const savedUser = localStorage.getItem('active_user_session');
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        setUser(parsed);
      } catch (e) {}
    }

    // Load or initialize results log
    const savedResults = localStorage.getItem('exam_results_sheet');
    if (savedResults) {
      try {
        setResults(JSON.parse(savedResults));
      } catch (e) {
        setResults([]);
      }
    } else {
      // Pre-load some realistic student results for outstanding visual presentation right away!
      const initialResults: ExamResult[] = [
        {
          id: 'res-pre-1',
          examId: 'exam-1',
          examTitle: '৪৫তম বিসিএস প্রিলিমিনারি মডেল টেস্ট - বাংলা সাহিত্য ও ব্যাকরণ',
          subject: 'BCS',
          userId: 'student-1',
          studentId: 'student-1',
          studentName: 'আরিফ হোসেন',
          studentEmail: 'arif@student.com',
          score: 7,
          totalMarks: 10,
          percentage: 70,
          totalQuestions: 10,
          correctAnswers: 7,
          wrongAnswers: 3,
          skippedAnswers: 0,
          unansweredQuestions: 0,
          submittedAt: new Date().toISOString(),
          dateTaken: '২০২৬-০৭-১৫',
          timeSpentSeconds: 380,
          subjectPerformance: {
            'বাংলা ব্যাকরণ': { correct: 3, total: 4 },
            'বাংলা সাহিত্য': { correct: 3, total: 5 },
            'সাধারণ জ্ঞান ও শিল্প': { correct: 1, total: 1 }
          }
        },
        {
          id: 'res-pre-2',
          examId: 'exam-2',
          examTitle: 'English Grammar Masterclass - Right Form of Verbs',
          subject: 'ইংরেজি',
          userId: 'student-2',
          studentId: 'student-2',
          studentName: 'তানজিলা রহমান',
          studentEmail: 'tanjila@student.com',
          score: 8,
          totalMarks: 8,
          percentage: 100,
          totalQuestions: 8,
          correctAnswers: 8,
          wrongAnswers: 0,
          skippedAnswers: 0,
          unansweredQuestions: 0,
          submittedAt: new Date().toISOString(),
          dateTaken: '২০২৬-০৭-১৮',
          timeSpentSeconds: 240,
          subjectPerformance: {
            'English Grammar': { correct: 4, total: 4 },
            'Vocabulary': { correct: 1, total: 1 },
            'Prepositions': { correct: 1, total: 1 },
            'Conjunctions': { correct: 1, total: 1 },
            'Voice Change': { correct: 1, total: 1 }
          }
        },
        {
          id: 'res-pre-3',
          examId: 'exam-3',
          examTitle: 'প্রাথমিক বিদ্যালয় সহকারী শিক্ষক নিয়োগ প্রস্তুতি - গণিত',
          subject: 'গণিত',
          userId: 'student-3',
          studentId: 'student-3',
          studentName: 'সাকিব আহমেদ',
          studentEmail: 'sakib@student.com',
          score: 4,
          totalMarks: 6,
          percentage: 67,
          totalQuestions: 6,
          correctAnswers: 4,
          wrongAnswers: 2,
          skippedAnswers: 0,
          unansweredQuestions: 0,
          submittedAt: new Date().toISOString(),
          dateTaken: '২০২৬-০৭-১৯',
          timeSpentSeconds: 420,
          subjectPerformance: {
            'বীজগণিত': { correct: 1, total: 2 },
            'সরল মুনাফা': { correct: 1, total: 1 },
            'জ্যামিতি': { correct: 1, total: 1 },
            'দশমিক ভগ্নাংশ': { correct: 1, total: 1 },
            'ঐকিক নিয়ম': { correct: 0, total: 1 }
          }
        }
      ];
      setResults(initialResults);
      localStorage.setItem('exam_results_sheet', JSON.stringify(initialResults));
    }
  }, []);

  // 4. User update & storage sync
  const handleLoginSuccess = (profile: UserProfile) => {
    setUser(profile);
    localStorage.setItem('active_user_session', JSON.stringify(profile));
  };

  const handleLogout = async () => {
    try {
      await auth.signOut();
    } catch (e) {
      console.error("Sign out error", e);
    }
    setUser(null);
    localStorage.removeItem('active_user_session');
    setView('home');
  };

  const handleUpdateUser = async (updatedProfile: UserProfile) => {
    setUser(updatedProfile);
    localStorage.setItem('active_user_session', JSON.stringify(updatedProfile));
    
    if (auth.currentUser) {
      try {
        await setDoc(doc(db, 'users', auth.currentUser.uid), updatedProfile, { merge: true });
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, `users/${auth.currentUser.uid}`);
        } catch (e) {
          console.warn("Firestore save failed, proceeding with local profile update only.", e);
        }
      }
    }

    // Automatically sync student profile to Google Sheets
    try {
      syncStudentToGoogleSheets(updatedProfile).catch((err) => {
        console.warn("Google Sheets auto-sync for student caught:", err);
      });
    } catch (e) {}
  };

  const handleCreateExam = async (newExam: Exam) => {
    setExams(prev => {
      const exists = prev.some(e => e.id === newExam.id);
      if (exists) {
        return prev.map(e => e.id === newExam.id ? newExam : e);
      }
      return [newExam, ...prev];
    });
    try {
      await saveExamToFirestore(newExam, user?.uid || user?.id || 'admin');
    } catch (err) {
      console.warn("Failed to save exam to Firestore:", err);
    }

    // Automatically sync exam to Google Sheets
    try {
      syncExamToGoogleSheets(newExam).catch((err) => {
        console.warn("Google Sheets auto-sync for exam caught:", err);
      });
    } catch (e) {}
  };

  const handleUpdateExam = async (updatedExam: Exam, options?: { skipFirestoreSave?: boolean }) => {
    setExams(prev => prev.map(e => e.id === updatedExam.id ? updatedExam : e));
    if (options?.skipFirestoreSave) {
      return;
    }
    try {
      await saveExamToFirestore(updatedExam, user?.uid || user?.id || 'admin');
    } catch (err) {
      console.warn("Failed to update exam in Firestore:", err);
    }

    // Automatically sync updated exam to Google Sheets
    try {
      syncExamToGoogleSheets(updatedExam).catch((err) => {
        console.warn("Google Sheets auto-sync for exam caught:", err);
      });
    } catch (e) {}
  };

  const handleDeleteExam = async (examId: string, examTitle?: string) => {
    const cleanTitle = (examTitle || '').trim().toLowerCase();
    setExams(prev => prev.filter(e => !matchesExamId(e.id, examId) && (!cleanTitle || e.title.trim().toLowerCase() !== cleanTitle)));
    setUpcomingExamSettings(prev => {
      if (!prev) return null;
      const isMatch = (it: any) => {
        if (!it) return false;
        if (examId && (matchesExamId(it.examId, examId) || matchesExamId(it.id, examId))) return true;
        if (cleanTitle && it.title && it.title.trim().toLowerCase() === cleanTitle) return true;
        return false;
      };
      const items = Array.isArray(prev.items) ? prev.items.filter(it => !isMatch(it)) : [];
      if (items.length > 0) {
        const nextPrimary = items.find(it => it.isPublished !== false) || items[0];
        return {
          ...prev,
          ...nextPrimary,
          items,
        };
      }
      return null;
    });

    try {
      const deletedIds: string[] = JSON.parse(localStorage.getItem('deleted_exam_ids') || '[]');
      if (examId && !deletedIds.includes(examId)) deletedIds.push(examId);
      if (cleanTitle && !deletedIds.includes(cleanTitle)) deletedIds.push(cleanTitle);
      localStorage.setItem('deleted_exam_ids', JSON.stringify(deletedIds));
    } catch (e) {}

    try {
      await deleteUpcomingExamFromFirestore(examId, cleanTitle);
      await deleteUpcomingExamFromSiteSettings(examId, cleanTitle);
      await deleteExamPermanently(examId, cleanTitle);
    } catch (err) {
      console.warn("Failed to delete exam from Firestore:", err);
    }
  };

  const handleSaveMinistryBank = async (newBank: MinistryQuestionBank) => {
    setMinistryBanks(prev => {
      const existingIdx = prev.findIndex(b => b.id === newBank.id);
      let updated: MinistryQuestionBank[];
      if (existingIdx >= 0) {
        updated = prev.map(b => b.id === newBank.id ? newBank : b);
      } else {
        updated = [newBank, ...prev];
      }
      const sorted = sortMinistryQuestionBanks(updated);
      localStorage.setItem('ministry_question_banks', JSON.stringify(sorted));
      return sorted;
    });

    try {
      await setDoc(doc(db, 'ministryQuestionBanks', newBank.id), newBank, { merge: true });
    } catch (err) {
      console.warn("Failed to persist ministry bank to Firestore:", err);
    }
  };

  const handleDeleteMinistryBank = async (bankId: string) => {
    const targetBank = ministryBanks.find((b) => b.id === bankId);
    setMinistryBanks(prev => {
      const updated = prev.filter(b => b.id !== bankId);
      localStorage.setItem('ministry_question_banks', JSON.stringify(updated));
      return updated;
    });

    try {
      await deleteMinistryQuestionBankFromFirestore(
        bankId,
        targetBank?.title,
        targetBank?.ministryName,
        targetBank?.questions?.map((q) => q.text)
      );
    } catch (err) {
      console.warn("Failed to delete ministry bank from Firestore:", err);
    }
  };

  const handleExamSubmit = async (newResult: ExamResult) => {
    // 1. Guard against duplicate live exam submissions to preserve leaderboard merit integrity
    const isLive = newResult.isLiveExam !== false;
    if (isLive) {
      const alreadySubmitted = results.some((r) => {
        if (!matchesExamId(r.examId, newResult.examId)) return false;
        const matchesUser =
          (newResult.userId && (r.userId === newResult.userId || r.studentId === newResult.userId)) ||
          (newResult.studentEmail && r.studentEmail?.toLowerCase().trim() === newResult.studentEmail.toLowerCase().trim());
        return matchesUser;
      });

      if (alreadySubmitted) {
        console.warn("Blocked duplicate live exam submission for examId:", newResult.examId);
        const existing = results.find((r) => {
          if (!matchesExamId(r.examId, newResult.examId)) return false;
          return (
            (newResult.userId && (r.userId === newResult.userId || r.studentId === newResult.userId)) ||
            (newResult.studentEmail && r.studentEmail?.toLowerCase().trim() === newResult.studentEmail.toLowerCase().trim())
          );
        });
        if (existing) {
          setSelectedResult(existing);
        }
        return;
      }
    }

    // 2. Record synchronous submission markers in localStorage
    if (newResult.userId) {
      try {
        localStorage.setItem(`medha_submitted_${newResult.userId}_${newResult.examId}`, 'true');
        const prevSubs = JSON.parse(localStorage.getItem(`medha_submitted_exams_${newResult.userId}`) || '[]');
        if (!prevSubs.includes(newResult.examId)) {
          prevSubs.push(newResult.examId);
          localStorage.setItem(`medha_submitted_exams_${newResult.userId}`, JSON.stringify(prevSubs));
        }
      } catch (e) {}
    }
    try {
      const browserSubs = JSON.parse(localStorage.getItem('medha_submitted_exam_ids') || '[]');
      if (!browserSubs.includes(newResult.examId)) {
        browserSubs.push(newResult.examId);
        localStorage.setItem('medha_submitted_exam_ids', JSON.stringify(browserSubs));
      }
    } catch (e) {}

    const updated = [newResult, ...results];
    setResults(updated);
    setSelectedResult(newResult);

    try {
      await saveResultToFirestore(newResult);
      // Subtle checkmark pop and celebration flare animation on successful Firestore save
      setSubmittedExamTitle(newResult.examTitle || '');
      setShowSubmitSuccess(true);
    } catch (err) {
      console.warn("Firestore save for results failed, running locally.", err);
    }

    // Automatic Result Reporting to Google Sheets (Non-blocking background sync)
    try {
      syncResultToGoogleSheets(newResult).catch((sheetErr) => {
        console.warn("Google Sheets auto-sync queued for later retry:", sheetErr);
      });
    } catch (e) {
      console.warn("Google Sheets sync attempt caught:", e);
    }
  };

  const handleSaveUpcomingExamSettings = async (settings: UpcomingExamSettings) => {
    setUpcomingExamSettings(settings);
    try {
      await saveUpcomingExamSettings(settings, user?.uid || user?.id || 'admin');
    } catch (err) {
      console.warn("Failed to save upcoming exam settings to Firestore:", err);
    }
  };

  // Synchronize React Router URL with App view and enforce Route Protection
  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const ref = searchParams.get('ref');
    if (ref) {
      localStorage.setItem('pending_referral_code', ref.trim().toUpperCase());
    }

    const examIdParam = searchParams.get('examId');
    if (examIdParam && !selectedExam && exams.length > 0) {
      const foundExam = exams.find(e => matchesExamId(e.id, examIdParam));
      if (foundExam) {
        setSelectedExam(foundExam);
      }
    }

    const matchedView = pathToView(location.pathname);

    // Protected Route: /profile requires authenticated user
    if (matchedView === 'profile' && !user) {
      setCurrentView('login');
      navigate('/login', { replace: true });
      return;
    }

    // Protected Route: /daily-practice requires authenticated user
    if (matchedView === 'daily-practice' && !user) {
      setCurrentView('login');
      navigate('/login', { replace: true });
      return;
    }

    // Protected Route: /wrong-questions requires authenticated user
    if (matchedView === 'wrong-questions' && !user) {
      setCurrentView('login');
      navigate('/login', { replace: true });
      return;
    }

    // Protected Route: /admin requires admin privileges & active Firebase Auth session
    if (matchedView === 'admin') {
      const isAdmin = isUserAdminAccount(user);
      if (!isAdmin) {
        setCurrentView(user ? 'home' : 'login');
        navigate(user ? '/' : '/login', { replace: true });
        return;
      }
    }

    // Route Guard: /exam requires selected exam
    if (matchedView === 'exam' && !selectedExam) {
      setCurrentView('home');
      navigate('/', { replace: true });
      return;
    }

    // Route Guard: /result requires selected result
    if (matchedView === 'result' && !selectedResult) {
      if (user) {
        setCurrentView('profile');
        navigate('/profile', { replace: true });
      } else {
        setCurrentView('home');
        navigate('/', { replace: true });
      }
      return;
    }

    if (location.pathname.startsWith('/article/')) {
      const slugFromUrl = safeDecodeSlug(location.pathname.replace(/^\/article\//, '')).replace(/\/$/, '');
      if (slugFromUrl) {
        setSelectedArticleSlug(slugFromUrl);
      }
    }

    if (location.pathname.startsWith('/study-materials/')) {
      const matSlugFromUrl = safeDecodeSlug(location.pathname.replace(/^\/study-materials\//, '')).replace(/\/$/, '');
      setSelectedMaterialSlug(matSlugFromUrl);
    } else if (location.pathname === '/study-materials') {
      setSelectedMaterialSlug('');
    }

    if (location.pathname.startsWith('/job-exam-batch/')) {
      const courseSlugFromUrl = safeDecodeSlug(location.pathname.replace(/^\/job-exam-batch\//, '')).replace(/\/$/, '');
      setSelectedJobCourseSlug(courseSlugFromUrl);
    } else if (location.pathname === '/job-exam-batch') {
      const qp = new URLSearchParams(location.search).get('course') || '';
      setSelectedJobCourseSlug(qp.trim());
    }

    if (location.pathname.startsWith('/all-job-result/')) {
      const resultSlugFromUrl = safeDecodeSlug(location.pathname.replace(/^\/all-job-result\//, '')).replace(/\/$/, '');
      setSelectedJobResultSlug(resultSlugFromUrl);
    } else if (location.pathname === '/all-job-result') {
      const searchParams = new URLSearchParams(location.search);
      const qp = searchParams.get('id') || searchParams.get('resultId') || '';
      setSelectedJobResultSlug(qp.trim());
    }

    const activeBeforeSync = prevScrollViewRef.current;
    if (matchedView === 'home' && activeBeforeSync && getDoptorByView(activeBeforeSync) && !pendingHomeAnchorRef.current) {
      pendingHomeAnchorRef.current = `doptor-card-${activeBeforeSync}`;
      skipNextScrollToTopRef.current = true;
    }

    setCurrentView((prev) => {
      if (prev !== matchedView && matchedView === 'home' && getDoptorByView(prev) && !pendingHomeAnchorRef.current) {
        pendingHomeAnchorRef.current = `doptor-card-${prev}`;
        skipNextScrollToTopRef.current = true;
      }
      return prev === matchedView ? prev : matchedView;
    });
  }, [location.pathname, location.search, user, selectedExam, selectedResult, exams, navigate]);

  // Synchronously position viewport right at the Doptor category list before paint (no scroll animation or header flash)
  useLayoutEffect(() => {
    if (currentView !== 'home') return;
    const anchorId = pendingHomeAnchorRef.current;
    if (!anchorId) return;

    const isAtHomePath = location.pathname === '/' && !location.hash;
    if (isAtHomePath) {
      pendingHomeAnchorRef.current = null;
    }
    skipNextScrollToTopRef.current = true;

    const snapInstantToDoptorList = () => {
      const listEl = document.getElementById('doptor-categories');
      const cardEl = document.getElementById(anchorId);
      const targetEl = listEl || cardEl;
      if (!targetEl) return;

      let targetTop = 0;
      if (listEl) {
        const listRect = listEl.getBoundingClientRect();
        const availableH = window.innerHeight - 96;
        if (!cardEl || listRect.height <= availableH) {
          targetTop = Math.max(0, Math.round(window.scrollY + listRect.top - 84));
        } else {
          const cardRect = cardEl.getBoundingClientRect();
          targetTop = Math.max(
            0,
            Math.round(window.scrollY + cardRect.top - window.innerHeight / 2 + cardRect.height / 2)
          );
        }
      } else if (cardEl) {
        const cardRect = cardEl.getBoundingClientRect();
        targetTop = Math.max(
          0,
          Math.round(window.scrollY + cardRect.top - window.innerHeight / 2 + cardRect.height / 2)
        );
      }

      window.scrollTo({ top: targetTop, left: 0, behavior: 'instant' as ScrollBehavior });
      document.documentElement.scrollTop = targetTop;
      document.body.scrollTop = targetTop;
    };

    snapInstantToDoptorList();
    const rafId = requestAnimationFrame(snapInstantToDoptorList);
    return () => cancelAnimationFrame(rafId);
  }, [currentView, location.pathname, location.hash]);

  // Automatically scroll to the top or designated section on every page/view or route change
  useEffect(() => {
    const prevView = prevScrollViewRef.current;
    const isSameViewNavigation = prevView !== null && prevView === currentView;
    prevScrollViewRef.current = currentView;

    if (pendingHomeAnchorRef.current) {
      return;
    }

    if (skipNextScrollToTopRef.current) {
      if (currentView === 'home' && location.pathname === '/' && !location.hash) {
        skipNextScrollToTopRef.current = false;
      }
      return;
    }

    if (prevView && getDoptorByView(prevView) && currentView === 'home') {
      return;
    }

    // Preserve in-page modal scroll only when already inside study-materials, job-exam-batch, or inspecting a specific result slug
    if (isSameViewNavigation) {
      if (location.pathname.startsWith('/study-materials/') || currentView === 'study-materials') {
        return;
      }
      if (location.pathname.startsWith('/job-exam-batch/') || currentView === 'job-exam-batch') {
        return;
      }
      if (location.pathname.startsWith('/all-job-result/')) {
        return;
      }
    }

    if (currentView === 'live-exam') {
      const timer = setTimeout(() => {
        const el = document.getElementById('featured-exams');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
      return () => clearTimeout(timer);
    }

    if (currentView === 'job-questionbank') {
      const timer = setTimeout(() => {
        const el = document.getElementById('ministry-banks-section');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
      return () => clearTimeout(timer);
    }

    // If navigating to a specific in-page anchor hash (e.g. #doptor-categories or #live-exams), scroll smoothly to that element
    const activeHash = location.hash || window.location.hash;
    if (activeHash) {
      const timer = setTimeout(() => {
        const el = document.querySelector(activeHash);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 80);
      return () => clearTimeout(timer);
    }

    // Do NOT reset scroll to top if the URL targets a shared exam via ?examId, ?exam, or #live-exam-
    const searchParams = new URLSearchParams(window.location.search);
    if (
      searchParams.get('examId') || 
      searchParams.get('exam') || 
      (window.location.hash && window.location.hash.includes('live-exam-'))
    ) {
      return;
    }

    // Otherwise immediately scroll window and document to the top (0, 0) both now and after paint
    scrollPageToTopInstant();
  }, [currentView, location.pathname, location.hash]);

  // Dynamic SEO metadata synchronization on view/route change
  useEffect(() => {
    if (location.pathname.startsWith('/job-exam-batch/') || (currentView === 'job-exam-batch' && selectedJobCourseSlug)) {
      return;
    }
    if (location.pathname.startsWith('/all-job-result/') || (currentView === 'job-result' && selectedJobResultSlug)) {
      return;
    }
    const seoKey = currentView || location.pathname;
    const isHomeView = seoKey === 'home' || seoKey === '/';
    applySEO(seoKey, {
      siteName: platformSettings.siteName || 'Medha Exam',
      ...(isHomeView
        ? {
            ...(platformSettings.seoTitle ? { title: platformSettings.seoTitle } : {}),
            ...(platformSettings.seoDescription ? { description: platformSettings.seoDescription } : {}),
          }
        : {}),
    });
  }, [currentView, location.pathname, selectedJobCourseSlug, selectedJobResultSlug, platformSettings.siteName, platformSettings.seoTitle, platformSettings.seoDescription]);

  const setView = (nextView: string, customSlug?: string) => {
    if (
      document.activeElement instanceof HTMLElement &&
      document.activeElement.closest('footer')
    ) {
      document.activeElement.blur();
    }

    if (nextView === 'home' && customSlug && (customSlug === 'doptor-categories' || customSlug.startsWith('doptor-card-'))) {
      pendingHomeAnchorRef.current = customSlug;
      skipNextScrollToTopRef.current = true;
      setCurrentView('home');
      if (location.pathname !== '/' || location.hash) {
        navigate('/');
      }
      return;
    }

    setCurrentView(nextView);
    if (nextView === 'article-detail' && customSlug) {
      setSelectedArticleSlug(customSlug);
    }
    if (nextView === 'study-materials') {
      setSelectedMaterialSlug(customSlug || '');
    }
    if (nextView === 'job-exam-batch') {
      setSelectedJobCourseSlug(customSlug || '');
    }
    if (nextView === 'job-result') {
      setSelectedJobResultSlug(customSlug || '');
    }
    const resolvedSlug = nextView === 'article-detail' ? (customSlug || selectedArticleSlug) : customSlug;
    const targetPath = viewToPath(nextView, resolvedSlug);
    pendingHomeAnchorRef.current = null;
    skipNextScrollToTopRef.current = false;
    if (location.pathname !== targetPath) {
      if (nextView === 'register') {
        const storedRef = localStorage.getItem('pending_referral_code');
        if (storedRef && !location.search.includes('ref=')) {
          navigate(`/registration?ref=${encodeURIComponent(storedRef)}`);
          scrollPageToTopInstant();
          return;
        }
      }
      navigate(targetPath);
    } else if (location.hash) {
      navigate(targetPath);
    }
    if (nextView !== 'live-exam' && nextView !== 'job-questionbank') {
      // Instant scroll to top when changing view (and post-paint frame)
      scrollPageToTopInstant();
    }
  };

  // Render current view content
  const renderView = () => {
    switch (currentView) {
      case 'home':
      case 'live-exam':
      case 'job-questionbank':
        return (
          <HomeView
            exams={exams}
            isLoadingExams={isExamsLoading}
            setView={setView}
            setSelectedExam={setSelectedExam}
            setSelectedResult={setSelectedResult}
            user={user}
            onUpdateUser={handleUpdateUser}
            ministryBanks={ministryBanks}
            upcomingExamSettings={upcomingExamSettings}
            results={results}
          />
        );
      case 'login':
      case 'register':
        return (
          <LoginView
            onLoginSuccess={handleLoginSuccess}
            setView={setView}
            initialIsRegistering={currentView === 'register'}
          />
        );
      case 'dashboard':
        return user ? (
          <DashboardView
            user={user}
            exams={exams}
            results={results}
            isLoading={isExamsLoading || isResultsLoading}
            setView={setView}
            setSelectedExam={setSelectedExam}
            setSelectedResult={setSelectedResult}
          />
        ) : (
          <LoginView onLoginSuccess={handleLoginSuccess} setView={setView} />
        );
      case 'daily-practice':
        return user ? (
          <DailyPracticeView
            user={user}
            exams={exams}
            setView={setView}
          />
        ) : (
          <LoginView onLoginSuccess={handleLoginSuccess} setView={setView} />
        );
      case 'wrong-questions':
        return user ? (
          <WrongQuestionView
            user={user}
            setView={setView}
            onExamSubmit={handleExamSubmit}
          />
        ) : (
          <LoginView onLoginSuccess={handleLoginSuccess} setView={setView} />
        );
      case 'study-materials':
        return (
          <StudyMaterialsView
            user={user}
            setView={setView}
            initialSlug={selectedMaterialSlug}
            onSelectMaterialSlug={(slug) => {
              const nextSlug = slug || '';
              setSelectedMaterialSlug(nextSlug);
              const nextPath = nextSlug ? `/study-materials/${encodeURIComponent(nextSlug)}` : '/study-materials';
              if (location.pathname !== nextPath) {
                navigate(nextPath);
              }
            }}
          />
        );
      case 'articles':
        return (
          <ArticlesView
            onSelectArticle={(slug) => {
              setSelectedArticleSlug(slug);
              setCurrentView('article-detail');
              navigate(`/article/${slug}`);
              scrollPageToTopInstant();
            }}
            setView={setView}
          />
        );
      case 'article-detail':
        return (
          <ArticleDetailView
            slug={selectedArticleSlug}
            onBack={() => {
              setCurrentView('articles');
              navigate('/articles');
              scrollPageToTopInstant();
            }}
            onSelectRelatedArticle={(slug) => {
              setSelectedArticleSlug(slug);
              navigate(`/article/${slug}`);
              scrollPageToTopInstant();
            }}
            setView={setView}
          />
        );
      case 'age-calculator':
        return (
          <AgeCalculatorView setView={setView} />
        );
      case 'job-result':
        return (
          <JobExaminationResultsView
            setView={setView}
            initialSelectedId={selectedJobResultSlug}
            onSelectResultSlug={(slug) => {
              const nextSlug = slug || '';
              setSelectedJobResultSlug(nextSlug);
              const nextPath = nextSlug
                ? `/all-job-result/${encodeURIComponent(nextSlug)}`
                : '/all-job-result';
              if (location.pathname !== nextPath) {
                navigate(nextPath);
              }
            }}
          />
        );
      case 'job-exam-batch':
        return (
          <JobExamBatchView
            user={user}
            setView={setView}
            initialCourseSlug={selectedJobCourseSlug}
            onSelectCourseSlug={(slug) => {
              const nextSlug = slug || '';
              setSelectedJobCourseSlug(nextSlug);
              const nextPath = nextSlug
                ? `/job-exam-batch/${encodeURIComponent(nextSlug)}`
                : '/job-exam-batch';
              if (location.pathname !== nextPath) {
                navigate(nextPath);
              }
            }}
          />
        );
      case 'exam':
        return selectedExam ? (
          <ExamView
            exam={selectedExam}
            user={user}
            onExamSubmit={handleExamSubmit}
            setView={setView}
          />
        ) : (
          <HomeView
            exams={exams}
            isLoadingExams={isExamsLoading}
            setView={setView}
            setSelectedExam={setSelectedExam}
            setSelectedResult={setSelectedResult}
            user={user}
            ministryBanks={ministryBanks}
            upcomingExamSettings={upcomingExamSettings}
            results={results}
          />
        );
      case 'result':
        return selectedResult ? (
          <ResultView result={selectedResult} setView={setView} user={user} exams={exams} />
        ) : (
          <HomeView
            exams={exams}
            isLoadingExams={isExamsLoading}
            setView={setView}
            setSelectedExam={setSelectedExam}
            setSelectedResult={setSelectedResult}
            user={user}
            ministryBanks={ministryBanks}
            upcomingExamSettings={upcomingExamSettings}
            results={results}
          />
        );
      case 'profile':
        return user ? (
          <ProfileView
            user={user}
            results={results}
            onUpdateUser={handleUpdateUser}
            setView={setView}
            setSelectedResult={setSelectedResult}
          />
        ) : (
          <LoginView onLoginSuccess={handleLoginSuccess} setView={setView} />
        );
      case 'referral':
        return user ? (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>🎁 রেফারেল ও রিওয়ার্ড ড্যাশবোর্ড</span>
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  বন্ধুদের সাথে আপনার রেফারেল কোড শেয়ার করে আকর্ষণীয় বোনাস ও রিওয়ার্ড উপভোগ করুন।
                </p>
              </div>
              <button
                onClick={() => setView('home')}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
              >
                ← হোমে ফিরুন
              </button>
            </div>
            <ReferralDashboard user={user} />
          </div>
        ) : (
          <div className="max-w-md mx-auto px-4 py-16 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto text-3xl shadow-sm border border-amber-500/20">
              🎁
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">মেধা এক্সাম রেফারেল প্রোগ্রাম</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                আপনার রেফারেল কোড, অর্জিত পয়েন্ট এবং রেফারেল লিস্ট দেখার জন্য অনুগ্রহ করে লগইন করুন।
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setView('login')}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-sm shadow-md transition-all cursor-pointer"
              >
                লগইন করুন
              </button>
              <button
                onClick={() => setView('register')}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 font-bold text-sm transition-all cursor-pointer"
              >
                নতুন অ্যাকাউন্ট তৈরি করুন
              </button>
            </div>
          </div>
        );
      case 'admin':
        return isUserAdminAccount(user) ? (
          <AdminView
            exams={exams}
            results={results}
            onCreateExam={handleCreateExam}
            onUpdateExam={handleUpdateExam}
            onDeleteExam={handleDeleteExam}
            ministryBanks={ministryBanks}
            onSaveMinistryBank={handleSaveMinistryBank}
            onDeleteMinistryBank={handleDeleteMinistryBank}
            setView={setView}
            onUpdateUser={handleUpdateUser}
            currentUser={user}
            upcomingExamSettings={upcomingExamSettings}
            onSaveUpcomingExamSettings={handleSaveUpcomingExamSettings}
            platformSettings={platformSettings}
          />
        ) : (
          <HomeView
            exams={exams}
            setView={setView}
            setSelectedExam={setSelectedExam}
            user={user}
            ministryBanks={ministryBanks}
            upcomingExamSettings={upcomingExamSettings}
          />
        );
      case 'privacy-policy':
        return <PrivacyPolicyView setView={setView} />;
      case 'terms-and-conditions':
        return <TermsAndConditionsView setView={setView} />;
      case 'delete-account':
        return <DeleteAccountView user={user} setView={setView} onLogout={handleLogout} />;
      case 'about-us':
        return <AboutUsView setView={setView} />;
      case 'contact-us':
        return <ContactUsView setView={setView} platformSettings={platformSettings} />;
      case 'faq':
        return <FaqSection isStandAlone={true} setView={setView} />;
      default: {
        const activeDoptor = getDoptorByView(currentView);
        if (activeDoptor) {
          return (
            <DoptorPageView
              doptor={activeDoptor}
              exams={exams}
              results={results}
              user={user}
              setView={setView}
              setSelectedExam={setSelectedExam}
              setSelectedResult={setSelectedResult}
              isLoadingExams={isExamsLoading}
            />
          );
        }
        return (
          <HomeView
            exams={exams}
            isLoadingExams={isExamsLoading}
            setView={setView}
            setSelectedExam={setSelectedExam}
            setSelectedResult={setSelectedResult}
            user={user}
            ministryBanks={ministryBanks}
            upcomingExamSettings={upcomingExamSettings}
            results={results}
          />
        );
      }
    }
  };

  const getBreadcrumbItems = (): BreadcrumbItem[] => {
    switch (currentView) {
      case 'dashboard':
        return user ? [{ label: 'ড্যাশবোর্ড' }] : [];
      case 'daily-practice':
        return user ? [{ label: 'ডেইলি প্র্যাকটিস' }] : [];
      case 'wrong-questions':
        return user ? [{ label: 'ভুল প্রশ্নের সংগ্রহশালা' }] : [];
      case 'study-materials':
        return [{ label: 'স্টাডি ম্যাটেরিয়ালস' }];
      case 'age-calculator':
        return [{ label: 'চাকরির বয়স ক্যালকুলেটর' }];
      case 'job-result':
        return [{ label: 'চাকরির পরীক্ষার ফলাফল' }];
      case 'job-exam-batch':
        return [{ label: 'Job Exam Batch' }];
      case 'result':
        return selectedResult
          ? [
              ...(user ? [{ label: 'ড্যাশবোর্ড', view: 'dashboard' }] : []),
              { label: selectedResult.examTitle || 'ফলাফল ও সমাধান' },
            ]
          : [];
      case 'profile':
        return user ? [{ label: 'আমার প্রোফাইল' }] : [];
      case 'referral':
        return [{ label: 'রেফারেল ও রিওয়ার্ড' }];
      case 'admin':
        return isUserAdminAccount(user) ? [{ label: 'এডমিন প্যানেল' }] : [];
      case 'privacy-policy':
        return [{ label: 'গোপনীয়তা নীতি (Privacy Policy)' }];
      case 'terms-and-conditions':
        return [{ label: 'শর্তাবলি (Terms & Conditions)' }];
      case 'delete-account':
        return [{ label: 'অ্যাকাউন্ট ডিলিট' }];
      case 'about-us':
        return [{ label: 'আমাদের সম্পর্কে' }];
      case 'contact-us':
        return [{ label: 'যোগাযোগ' }];
      case 'faq':
        return [{ label: 'সাধারণ জিজ্ঞাসা (FAQ)' }];
      default: {
        const activeDoptor = getDoptorByView(currentView);
        return activeDoptor ? [{ label: activeDoptor.name }] : [];
      }
    }
  };

  const breadcrumbItems = getBreadcrumbItems();
  const isUserAdmin = isUserAdminAccount(user);
  const isMaintenanceBlocked =
    Boolean(platformSettings.maintenanceMode) && !isUserAdmin && currentView !== 'login';
  const maintenancePhoneDigits = (platformSettings.helplinePhone || '01873423847').replace(/[^+\d]/g, '');

  if (isMaintenanceBlocked) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-10 text-center space-y-6">
          <div className="flex flex-col items-center gap-3">
            <div className="rounded-2xl overflow-hidden shadow-md shadow-emerald-600/20">
              <MedhaLogo className="h-12 w-12" withBackground />
            </div>
            <span className="text-sm font-extrabold text-slate-600 dark:text-slate-300">
              {platformSettings.siteName || 'মেধা এক্সাম'}
            </span>
          </div>

          <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <Wrench className="h-8 w-8" />
          </div>

          <div className="space-y-2.5">
            <span className="inline-block px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[11px] font-black uppercase tracking-wider">
              Maintenance Mode Active
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-snug">
              {platformSettings.maintenanceTitle || 'ওয়েবসাইটের জরুরি আপডেট চলছে'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {platformSettings.maintenanceMessage ||
                'সেবার মান আরও উন্নত করতে সিস্টেমে জরুরি রক্ষণাবেক্ষণ ও আপডেটের কাজ চলছে। অনুগ্রহ করে কিছুক্ষণ পর পুনরায় চেষ্টা করুন।'}
            </p>
          </div>

          {/* Quick Support Contact Info */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-2 text-xs">
            <div className="font-bold text-slate-700 dark:text-slate-200">
              জরুরি প্রয়োজনে যোগাযোগ করুন:
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 text-slate-600 dark:text-slate-300">
              {platformSettings.helplinePhone && (
                <a
                  href={`tel:${maintenancePhoneDigits}`}
                  className="inline-flex items-center gap-1.5 font-semibold hover:text-emerald-600"
                >
                  <Phone className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{platformSettings.helplinePhone}</span>
                </a>
              )}
              {platformSettings.supportEmail && (
                <a
                  href={`mailto:${platformSettings.supportEmail}`}
                  className="inline-flex items-center gap-1.5 font-semibold hover:text-emerald-600"
                >
                  <Mail className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{platformSettings.supportEmail}</span>
                </a>
              )}
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>লগআউট ({user.email})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setView('login')}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-emerald-600 hover:border-emerald-400 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>এডমিন লগইন</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 theme-transition flex flex-col justify-between">
      {/* Subtle Success Celebration Animation on Firestore Submit */}
      <SubmissionSuccessAnimation
        show={showSubmitSuccess}
        onClose={() => setShowSubmitSuccess(false)}
        examTitle={submittedExamTitle}
      />

      {/* Admin-only Maintenance Mode Notice Bar */}
      {platformSettings.maintenanceMode && isUserAdmin && (
        <div className="bg-amber-500 text-slate-950 px-4 py-2 text-xs font-extrabold flex flex-wrap items-center justify-center gap-3 print:hidden">
          <div className="flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>মেইনটেন্যান্স মোড চালু আছে — সাধারণ ইউজাররা সাইটে প্রবেশ করতে পারছেন না (শুধুমাত্র এডমিন)।</span>
          </div>
          {currentView !== 'admin' && (
            <button
              type="button"
              onClick={() => setView('admin')}
              className="px-2.5 py-0.5 rounded-lg bg-slate-950 text-white hover:bg-slate-800 cursor-pointer"
            >
              প্লাটফর্ম সেটিংস
            </button>
          )}
        </div>
      )}

      {/* Dynamic Navigation */}
      <Navbar
        currentView={currentView}
        setView={setView}
        user={user}
        onLogout={handleLogout}
        darkMode={darkMode}
        toggleDarkMode={toggleDarkMode}
        siteName={platformSettings.siteName}
        siteTagline={platformSettings.siteTagline}
      />

      {/* Main Container Content */}
      <main className="flex-grow min-w-0 w-full">
        {breadcrumbItems.length > 0 && (
          <BreadcrumbNav items={breadcrumbItems} onNavigate={setView} />
        )}
        {renderView()}
      </main>

      {/* Global Student Footer */}
      <div className="pb-24 md:pb-0">
        <Footer
          setView={setView}
          setSelectedExam={setSelectedExam}
          exams={exams}
          platformSettings={platformSettings}
        />
      </div>

      {/* Mobile-only Bottom Navigation Bar */}
      <MobileBottomNav currentView={currentView} onNavigate={setView} />

      {/* Floating 1-Tap Notification Permission Prompt for unregistered devices */}
      <NotificationPromptBanner user={user} />

      {/* Global Admin-Configured Welcome Popup Banner */}
      {(() => {
        const hasPopupContent = Boolean(
          platformSettings.welcomePopupImageUrl?.trim() ||
            platformSettings.welcomePopupTitle?.trim() ||
            platformSettings.welcomePopupMessage?.trim()
        );
        const suppressedViews = new Set([
          'admin',
          'exam',
          'daily-practice',
          'wrong-questions',
          'login',
          'register',
        ]);
        const versionKey = `medha_welcome_dismissed_${encodeURIComponent(
          platformSettings.updatedAt ||
            platformSettings.welcomePopupImageUrl ||
            platformSettings.welcomePopupTitle ||
            'active'
        )}`;
        let isDismissedInSession = dismissedWelcomePopupKey === versionKey;
        if (!isDismissedInSession) {
          try {
            isDismissedInSession = sessionStorage.getItem(versionKey) === '1';
          } catch {}
        }
        const shouldShowWelcomePopup =
          Boolean(platformSettings.welcomePopupEnabled) &&
          hasPopupContent &&
          !suppressedViews.has(currentView) &&
          !isDismissedInSession;

        const handleCloseWelcomePopup = () => {
          setDismissedWelcomePopupKey(versionKey);
          try {
            sessionStorage.setItem(versionKey, '1');
          } catch {}
        };

        const handleWelcomeNavigate = (target: string) => {
          if (target.startsWith('/')) {
            navigate(target);
            setCurrentView(pathToView(target));
            scrollPageToTopInstant();
          } else {
            setView(target);
          }
        };

        return (
          <WelcomePopupModal
            isOpen={shouldShowWelcomePopup}
            onClose={handleCloseWelcomePopup}
            settings={platformSettings}
            onNavigate={handleWelcomeNavigate}
          />
        );
      })()}
    </div>
  );
}
