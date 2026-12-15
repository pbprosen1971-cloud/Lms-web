/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { scrollPageToTopInstant } from '../lib/scrollUtils';
import confetti from 'canvas-confetti';
import {
  Briefcase,
  BookOpen,
  Clock,
  CheckCircle2,
  X,
  ArrowLeft,
  ArrowRight,
  Copy,
  Check,
  ShieldCheck,
  AlertCircle,
  Lock,
  Play,
  FileText,
  Award,
  Sparkles,
  Loader2,
  Smartphone,
  Hash,
  Eye,
  AlertTriangle,
  Receipt,
  Share2,
  Tag,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { formatInlineRichText } from '../lib/formatInlineText';
import {
  JobExamCourse,
  JobExamTest,
  JobExamPurchase,
  JobExamEnrollment,
  JobExamAttempt,
  PaymentMethodConfig,
  PaymentMethodType,
  UserProfile,
} from '../types';
import {
  subscribePublishedJobCourses,
  subscribePublishedCourseTests,
  subscribeUserJobEnrollments,
  subscribeUserJobPurchases,
  subscribeUserCourseAttempts,
  submitJobExamPurchaseRequest,
  enrollFreeJobCourse,
  validateCourseCoupon,
} from '../services/jobExamBatchService';
import {
  subscribePaymentMethods,
  DEFAULT_PAYMENT_CONFIGS,
} from '../services/paymentService';
import { PaymentMethodLogo, PaymentQrDisplay } from './PaymentLogos';
import { toBengaliDigits } from '../lib/dateUtils';
import { applySEO, BASE_SITE_URL, DEFAULT_OG_IMAGE } from '../utils/seo';
import JobExamRunnerView from './JobExamRunnerView';

interface JobExamBatchViewProps {
  user: UserProfile | null;
  setView: (view: string) => void;
  initialCourseSlug?: string;
  onSelectCourseSlug?: (slug: string) => void;
}

export default function JobExamBatchView({
  user,
  setView,
  initialCourseSlug = '',
  onSelectCourseSlug,
}: JobExamBatchViewProps) {
  const [courses, setCourses] = useState<JobExamCourse[]>([]);
  const [loadingCourses, setLoadingCourses] = useState<boolean>(true);
  const [enrollments, setEnrollments] = useState<Record<string, JobExamEnrollment>>({});
  const [purchases, setPurchases] = useState<JobExamPurchase[]>([]);
  const [filterMode, setFilterMode] = useState<'all' | 'enrolled'>('all');

  // Popup & Checkout States
  const [detailsCourse, setDetailsCourse] = useState<JobExamCourse | null>(null);
  const [expandedSyllabusIdx, setExpandedSyllabusIdx] = useState<number | null>(null);
  const [checkoutCourse, setCheckoutCourse] = useState<JobExamCourse | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountPercent: number;
    finalFee: number;
  } | null>(null);
  const [couponError, setCouponError] = useState('');

  // Selected Course Exam Room & Active Exam Runner
  const [activeCourse, setActiveCourse] = useState<JobExamCourse | null>(null);
  const [showActiveSyllabusModal, setShowActiveSyllabusModal] = useState(false);
  const [activeExpandedSyllabusIdx, setActiveExpandedSyllabusIdx] = useState<number | null>(null);
  const [courseTests, setCourseTests] = useState<JobExamTest[]>([]);
  const [loadingTests, setLoadingTests] = useState<boolean>(false);
  const [courseAttempts, setCourseAttempts] = useState<JobExamAttempt[]>([]);

  const [runningExam, setRunningExam] = useState<{
    course: JobExamCourse;
    exam: JobExamTest;
    reviewAttempt?: JobExamAttempt | null;
  } | null>(null);

  // Payment Methods Config (Reusing existing Manual Mobile Banking System)
  const [paymentMethods, setPaymentMethods] =
    useState<Record<PaymentMethodType, PaymentMethodConfig>>(DEFAULT_PAYMENT_CONFIGS);
  const [selectedMethodId, setSelectedMethodId] = useState<PaymentMethodType>('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [paymentSuccessTrx, setPaymentSuccessTrx] = useState('');
  const [copiedCourseId, setCopiedCourseId] = useState<string | null>(null);
  const [shareToastMsg, setShareToastMsg] = useState<string>('');
  const [enrollingFreeCourse, setEnrollingFreeCourse] = useState<boolean>(false);
  const [freeEnrollError, setFreeEnrollError] = useState<string>('');
  const lastHandledSlugRef = useRef<string>('');
  const isFirstSubViewRenderRef = useRef<boolean>(true);

  useEffect(() => {
    if (isFirstSubViewRenderRef.current) {
      isFirstSubViewRenderRef.current = false;
      return;
    }
    scrollPageToTopInstant();
  }, [activeCourse?.id, runningExam?.exam?.id]);

  const getCourseShareSlug = (course: JobExamCourse): string =>
    course.slug && course.slug.trim() ? course.slug.trim() : course.id;

  const getCourseShareUrl = (course: JobExamCourse): string => {
    const origin = typeof window !== 'undefined' ? window.location.origin : BASE_SITE_URL;
    return `${origin}/job-exam-batch/${encodeURIComponent(getCourseShareSlug(course))}`;
  };

  // Subscribe to Published Courses
  useEffect(() => {
    setLoadingCourses(true);
    const unsub = subscribePublishedJobCourses((list) => {
      setCourses(list);
      setLoadingCourses(false);
    });
    return () => unsub();
  }, []);

  // Handle shared course deep-link (/job-exam-batch/:slug)
  useEffect(() => {
    const targetSlug = (initialCourseSlug || '').trim();
    if (!targetSlug) {
      lastHandledSlugRef.current = '';
      return;
    }
    if (courses.length === 0 || lastHandledSlugRef.current === targetSlug) {
      return;
    }

    const decodedTarget = (() => {
      try {
        return decodeURIComponent(targetSlug);
      } catch {
        return targetSlug;
      }
    })();

    const matched = courses.find(
      (c) =>
        c.id === decodedTarget ||
        c.slug === decodedTarget ||
        (c.slug && c.slug.toLowerCase() === decodedTarget.toLowerCase())
    );

    if (matched) {
      lastHandledSlugRef.current = targetSlug;
      const isEnrolled = Boolean(user && enrollments[matched.id]?.status === 'active');
      if (isEnrolled) {
        setDetailsCourse(null);
        setActiveCourse(matched);
      } else {
        setActiveCourse(null);
        setDetailsCourse(matched);
      }
    }
  }, [initialCourseSlug, courses, user, enrollments]);

  // Dynamic Client SEO with Course 16:9 Banner & Schema.org Structured Data
  const focusedCourse = runningExam?.course || activeCourse || detailsCourse;
  useEffect(() => {
    if (focusedCourse) {
      const shareSlug = getCourseShareSlug(focusedCourse);
      const canonicalPath = `/job-exam-batch/${encodeURIComponent(shareSlug)}`;
      const courseUrl = `${BASE_SITE_URL}${canonicalPath}`;
      const rawBanner = (focusedCourse.bannerUrl || '').trim();
      const resolvedBanner = rawBanner.startsWith('http://res.cloudinary.com/')
        ? rawBanner.replace(/^http:\/\//i, 'https://')
        : rawBanner.startsWith('https://') || rawBanner.startsWith('http://')
        ? rawBanner
        : rawBanner.startsWith('/')
        ? `${BASE_SITE_URL}${rawBanner}`
        : DEFAULT_OG_IMAGE;

      const cleanedDesc = (focusedCourse.description || '').replace(/\s+/g, ' ').trim();
      const feeSummary = `কোর্স ফি ৳${toBengaliDigits(focusedCourse.fee)} · মোট ${toBengaliDigits(focusedCourse.totalExamsCount)}টি অনলাইন MCQ পরীক্ষা`;
      const desc = cleanedDesc
        ? `${cleanedDesc.slice(0, 150)}${cleanedDesc.length > 150 ? '...' : ''} (${feeSummary})`
        : `${focusedCourse.title} — ${feeSummary}।`;

      const teachesSubjects = (focusedCourse.marksDistribution || [])
        .map((m) => (m.syllabusTopics ? `${m.subject} (${m.syllabusTopics})` : m.subject))
        .filter(Boolean);

      applySEO('job-exam-batch', {
        title: `${focusedCourse.title} — Medha Exam`,
        description: desc.slice(0, 200),
        keywords: [
          focusedCourse.title,
          ...(focusedCourse.targetPosts || []),
          ...(focusedCourse.marksDistribution || []).map((m) => m.subject),
          'Job Exam Batch',
          'Medha Exam',
        ]
          .filter(Boolean)
          .join(', '),
        canonicalPath,
        ogType: 'website',
        ogImage: resolvedBanner,
        structuredData: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'Course',
              '@id': `${courseUrl}#course`,
              name: focusedCourse.title,
              description: cleanedDesc || desc,
              image: resolvedBanner,
              url: courseUrl,
              inLanguage: 'bn',
              ...(focusedCourse.targetPosts?.length ? { about: focusedCourse.targetPosts } : {}),
              ...(teachesSubjects.length ? { teaches: teachesSubjects } : {}),
              provider: {
                '@type': 'EducationalOrganization',
                name: 'Medha Exam',
                url: `${BASE_SITE_URL}/`,
                sameAs: 'https://www.facebook.com/medhaexam',
              },
              hasCourseInstance: {
                '@type': 'CourseInstance',
                courseMode: 'online',
                inLanguage: 'bn',
              },
              offers: {
                '@type': 'Offer',
                price: String(focusedCourse.fee || 0),
                priceCurrency: 'BDT',
                availability: 'https://schema.org/InStock',
                url: courseUrl,
              },
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'হোম', item: `${BASE_SITE_URL}/` },
                { '@type': 'ListItem', position: 2, name: 'Job এক্সাম ব্যাচ', item: `${BASE_SITE_URL}/job-exam-batch` },
                { '@type': 'ListItem', position: 3, name: focusedCourse.title, item: courseUrl },
              ],
            },
          ],
        },
      });
    } else if (!initialCourseSlug) {
      const publishedCourses = courses.filter((c) => c.status === 'published');
      if (publishedCourses.length > 0) {
        applySEO('job-exam-batch', {
          structuredData: {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'CollectionPage',
                name: 'Job Exam Batch — সরকারি চাকরির পেইড এক্সাম কোর্স | Medha Exam',
                url: `${BASE_SITE_URL}/job-exam-batch`,
                description:
                  'বিসিএস, সরকারি ব্যাংক, প্রাথমিক শিক্ষক ও মন্ত্রণালয় নিয়োগ পরীক্ষার সিলেবাস ও মান বন্টন অনুযায়ী সাজানো পেইড মডেল টেস্ট ব্যাচ ও কোর্সসমূহ দেখুন Medha Exam-এ।',
                inLanguage: 'bn',
                mainEntity: {
                  '@type': 'ItemList',
                  numberOfItems: publishedCourses.length,
                  itemListElement: publishedCourses.map((c, idx) => {
                    const slug = getCourseShareSlug(c);
                    const url = `${BASE_SITE_URL}/job-exam-batch/${encodeURIComponent(slug)}`;
                    return {
                      '@type': 'ListItem',
                      position: idx + 1,
                      item: {
                        '@type': 'Course',
                        name: c.title,
                        url,
                        description: c.description || c.title,
                        provider: {
                          '@type': 'EducationalOrganization',
                          name: 'Medha Exam',
                          url: `${BASE_SITE_URL}/`,
                        },
                        offers: {
                          '@type': 'Offer',
                          price: String(c.fee || 0),
                          priceCurrency: 'BDT',
                          availability: 'https://schema.org/InStock',
                          url,
                        },
                      },
                    };
                  }),
                },
              },
              {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'হোম', item: `${BASE_SITE_URL}/` },
                  { '@type': 'ListItem', position: 2, name: 'Job এক্সাম ব্যাচ', item: `${BASE_SITE_URL}/job-exam-batch` },
                ],
              },
            ],
          },
        });
      } else {
        applySEO('job-exam-batch');
      }
    }
  }, [focusedCourse, initialCourseSlug, courses]);

  // Subscribe to User Enrollments & Purchases
  useEffect(() => {
    if (!user?.uid) {
      setEnrollments({});
      setPurchases([]);
      return;
    }
    const unsubEnroll = subscribeUserJobEnrollments(user.uid, setEnrollments);
    const unsubPurchase = subscribeUserJobPurchases(user.uid, setPurchases);
    return () => {
      unsubEnroll();
      unsubPurchase();
    };
  }, [user?.uid]);

  // Subscribe to Payment Methods Config
  useEffect(() => {
    const unsub = subscribePaymentMethods((methods) => {
      setPaymentMethods(methods);
      if (methods[selectedMethodId] && !methods[selectedMethodId].enabled) {
        const firstEnabled = (Object.keys(methods) as PaymentMethodType[]).find(
          (k) => methods[k]?.enabled
        );
        if (firstEnabled) setSelectedMethodId(firstEnabled);
      }
    });
    return () => unsub();
  }, [selectedMethodId]);

  // Subscribe to Published Tests & User Attempts when entering a purchased Course
  useEffect(() => {
    if (!activeCourse) {
      setCourseTests([]);
      setCourseAttempts([]);
      return;
    }
    setLoadingTests(true);
    const unsubTests = subscribePublishedCourseTests(activeCourse.id, (tests) => {
      setCourseTests(tests);
      setLoadingTests(false);
    });
    const unsubAttempts = user?.uid
      ? subscribeUserCourseAttempts(user.uid, activeCourse.id, setCourseAttempts)
      : () => {};
    return () => {
      unsubTests();
      unsubAttempts();
    };
  }, [activeCourse, user?.uid]);

  const pendingByCourseId = useMemo(() => {
    const map: Record<string, JobExamPurchase> = {};
    for (const p of purchases) {
      if (p.status === 'pending' && !map[p.courseId]) {
        map[p.courseId] = p;
      }
    }
    return map;
  }, [purchases]);

  const displayedCourses = useMemo(() => {
    if (filterMode === 'enrolled') {
      return courses.filter((c) => enrollments[c.id]?.status === 'active');
    }
    return courses;
  }, [courses, filterMode, enrollments]);

  const resetCouponState = () => {
    setCouponInput('');
    setAppliedCoupon(null);
    setCouponError('');
  };

  const triggerCouponSparkleCelebration = () => {
    if (typeof window === 'undefined') return;
    const sparkleColors = [
      '#10b981',
      '#34d399',
      '#fbbf24',
      '#f59e0b',
      '#38bdf8',
      '#f472b6',
      '#ffffff',
    ];
    const baseOpts: confetti.Options = {
      zIndex: 9999,
      disableForReducedMotion: true,
      colors: sparkleColors,
    };

    confetti({
      ...baseOpts,
      particleCount: 80,
      spread: 110,
      startVelocity: 42,
      scalar: 1.15,
      shapes: ['star', 'circle'],
      origin: { x: 0.5, y: 0.55 },
    });

    setTimeout(() => {
      confetti({
        ...baseOpts,
        particleCount: 45,
        angle: 60,
        spread: 75,
        startVelocity: 50,
        scalar: 1.05,
        shapes: ['star', 'circle'],
        origin: { x: 0.08, y: 0.65 },
      });
      confetti({
        ...baseOpts,
        particleCount: 45,
        angle: 120,
        spread: 75,
        startVelocity: 50,
        scalar: 1.05,
        shapes: ['star', 'circle'],
        origin: { x: 0.92, y: 0.65 },
      });
    }, 160);

    setTimeout(() => {
      confetti({
        ...baseOpts,
        particleCount: 55,
        spread: 140,
        startVelocity: 30,
        gravity: 0.85,
        ticks: 220,
        scalar: 0.95,
        shapes: ['star'],
        origin: { x: 0.5, y: 0.2 },
      });
    }, 340);
  };

  const handleApplyCoupon = (course: JobExamCourse) => {
    setCouponError('');
    if (!couponInput.trim()) {
      setCouponError('অনুগ্রহ করে কুপন কোড লিখুন।');
      return;
    }
    const result = validateCourseCoupon(course, couponInput);
    if (!result.valid) {
      setAppliedCoupon(null);
      setCouponError('প্রদত্ত কুপন কোডটি সঠিক নয় অথবা এই কোর্সের জন্য প্রযোজ্য নয়।');
      return;
    }
    setCouponInput(result.code);
    setAppliedCoupon({
      code: result.code,
      discountPercent: result.discountPercent,
      finalFee: result.finalFee,
    });
    triggerCouponSparkleCelebration();
  };

  const handleRemoveCoupon = () => {
    setCouponInput('');
    setAppliedCoupon(null);
    setCouponError('');
  };

  const openCourseDetails = (course: JobExamCourse) => {
    const slug = getCourseShareSlug(course);
    lastHandledSlugRef.current = slug;
    resetCouponState();
    setFreeEnrollError('');
    setExpandedSyllabusIdx(null);
    setDetailsCourse(course);
    onSelectCourseSlug?.(slug);
  };

  const closeCourseDetails = () => {
    lastHandledSlugRef.current = '';
    resetCouponState();
    setFreeEnrollError('');
    setExpandedSyllabusIdx(null);
    setDetailsCourse(null);
    onSelectCourseSlug?.('');
  };

  const handleOpenCourseCheckout = (course: JobExamCourse) => {
    setDetailsCourse(null);
    if (!user) {
      setView('login');
      return;
    }
    setSenderNumber('');
    setTransactionId('');
    setPaymentNote('');
    setPaymentError('');
    setPaymentSuccessTrx('');
    setCheckoutCourse(course);
  };

  const handleDirectFreeEnroll = async (course: JobExamCourse) => {
    if (!user) {
      setDetailsCourse(null);
      setView('login');
      return;
    }
    if (Number(course.fee || 0) > 0) {
      handleOpenCourseCheckout(course);
      return;
    }

    setFreeEnrollError('');
    setEnrollingFreeCourse(true);
    const res = await enrollFreeJobCourse({
      userId: user.uid || user.id,
      userName: user.fullName || user.name || 'শিক্ষার্থী',
      userEmail: user.email || '',
      course,
    });
    setEnrollingFreeCourse(false);

    if (!res.success || !res.enrollment) {
      setFreeEnrollError(res.error || 'ভর্তি কনফার্ম করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
      return;
    }

    setEnrollments((prev) => ({
      ...prev,
      [course.id]: res.enrollment!,
    }));
    const slug = getCourseShareSlug(course);
    lastHandledSlugRef.current = slug;
    setDetailsCourse(null);
    setShowActiveSyllabusModal(false);
    setActiveExpandedSyllabusIdx(null);
    setActiveCourse(course);
    onSelectCourseSlug?.(slug);
    scrollPageToTopInstant();

    try {
      confetti({
        particleCount: 55,
        spread: 60,
        origin: { y: 0.65 },
      });
    } catch {
      // ignore confetti errors
    }
  };

  const handleEnterCourse = (course: JobExamCourse) => {
    setDetailsCourse(null);
    if (!user) {
      setView('login');
      return;
    }
    if (enrollments[course.id]?.status !== 'active') {
      openCourseDetails(course);
      return;
    }
    const slug = getCourseShareSlug(course);
    lastHandledSlugRef.current = slug;
    setShowActiveSyllabusModal(false);
    setActiveExpandedSyllabusIdx(null);
    setActiveCourse(course);
    onSelectCourseSlug?.(slug);
    scrollPageToTopInstant();
  };

  const handleShareCourse = async (course: JobExamCourse) => {
    const shareUrl = getCourseShareUrl(course);
    const shareText = `${course.title} — কোর্স ফি: ৳${toBengaliDigits(course.fee)} (${toBengaliDigits(course.totalExamsCount)}টি অনলাইন পরীক্ষা)`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${course.title} — Medha Exam`,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        // Fallback to clipboard copy if share API is blocked or fails
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedCourseId(course.id);
      setShareToastMsg('কোর্সের শেয়ার লিংক কপি হয়েছে!');
      setTimeout(() => {
        setCopiedCourseId((prev) => (prev === course.id ? null : prev));
      }, 2200);
      setTimeout(() => {
        setShareToastMsg((prev) => (prev ? '' : prev));
      }, 2600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyAccount = (num: string) => {
    navigator.clipboard.writeText(num);
    setCopiedNumber(true);
    setTimeout(() => setCopiedNumber(false), 2000);
  };

  const handleSubmitCoursePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !checkoutCourse) return;

    setPaymentError('');
    const isQrPayment = selectedMethodId === 'bangla_qr';
    if (!senderNumber.trim() || senderNumber.trim().length < (isQrPayment ? 2 : 6)) {
      setPaymentError(
        isQrPayment
          ? 'যে মোবাইল নম্বর অথবা ব্যাংক থেকে টাকা পাঠিয়েছেন তা লিখুন।'
          : 'যে মোবাইল নম্বর থেকে টাকা পাঠিয়েছেন তা সঠিকভাবে লিখুন।'
      );
      return;
    }
    if (!isQrPayment && (!transactionId.trim() || transactionId.trim().length < 3)) {
      setPaymentError('সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন।');
      return;
    }

    setSubmittingPayment(true);
    const res = await submitJobExamPurchaseRequest({
      userId: user.uid || user.id,
      userName: user.fullName || user.name || 'শিক্ষার্থী',
      userEmail: user.email || '',
      course: checkoutCourse,
      paymentMethod: selectedMethodId,
      transactionId: isQrPayment ? '' : transactionId.trim(),
      senderNumber: senderNumber.trim(),
      note: paymentNote.trim(),
      couponCode: appliedCoupon?.code || '',
    });
    setSubmittingPayment(false);

    if (res.success) {
      setPaymentSuccessTrx(isQrPayment ? 'QR_NO_TRX' : transactionId.trim().toUpperCase());
    } else {
      setPaymentError(res.error || 'পেমেন্ট সাবমিট করতে সমস্যা হয়েছে।');
    }
  };

  // If currently inside Exam Runner
  if (runningExam && user) {
    return (
      <JobExamRunnerView
        course={runningExam.course}
        exam={runningExam.exam}
        user={user}
        initialReviewAttempt={runningExam.reviewAttempt || null}
        onBackToCourse={() => {
          setRunningExam(null);
          scrollPageToTopInstant();
        }}
      />
    );
  }

  // If currently viewing an Approved Purchased Course's Exam List (Part 9)
  if (activeCourse) {
    const isEnrolled = Boolean(user && enrollments[activeCourse.id]?.status === 'active');

    if (!isEnrolled) {
      return (
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <Lock className="h-12 w-12 text-rose-500 mx-auto" />
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            কোর্সটি আনলক করা নেই
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            এই কোর্সের পরীক্ষাগুলোতে অংশগ্রহণ করতে অনুগ্রহ করে কোর্সটি ক্রয় ও অনুমোদনের জন্য অপেক্ষা করুন।
          </p>
          <button
            type="button"
            onClick={() => {
              lastHandledSlugRef.current = '';
              setActiveCourse(null);
              onSelectCourseSlug?.('');
            }}
            className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold cursor-pointer"
          >
            সকল কোর্সে ফিরুন
          </button>
        </div>
      );
    }

    const liveActiveCourse = courses.find((c) => c.id === activeCourse.id) || activeCourse;
    const hasActiveCourseMarksOrSyllabus = Boolean(
      liveActiveCourse.marksDistribution && liveActiveCourse.marksDistribution.length > 0
    );

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              lastHandledSlugRef.current = '';
              setShowActiveSyllabusModal(false);
              setActiveExpandedSyllabusIdx(null);
              setActiveCourse(null);
              onSelectCourseSlug?.('');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>সকল Job Exam Batch</span>
          </button>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
            <CheckCircle2 className="h-4 w-4" />
            এনরোল্ড ব্যাচ
          </span>
        </div>

        {/* Course Banner + Summary Header */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-5 bg-slate-100 dark:bg-slate-800">
            <img
              src={liveActiveCourse.bannerUrl}
              alt={liveActiveCourse.title}
              className="w-full aspect-video lg:h-full object-contain"
            />
          </div>
          <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {liveActiveCourse.targetPosts.map((post, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold border border-emerald-200/70 dark:border-emerald-800/50"
                  >
                    {post}
                  </span>
                ))}
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-snug">
                {liveActiveCourse.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {liveActiveCourse.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-bold text-slate-700 dark:text-slate-300">
                <span>প্রকাশিত পরীক্ষা: {toBengaliDigits(courseTests.length)}টি</span>
                <span>•</span>
                <span>আপনার দেওয়া পরীক্ষা: {toBengaliDigits(courseAttempts.length)}টি</span>
              </div>

              {hasActiveCourseMarksOrSyllabus && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveExpandedSyllabusIdx(null);
                    setShowActiveSyllabusModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold shadow-2xs transition-colors cursor-pointer ml-auto"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                  <span>সিলেবাস দেখুন</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Published Exams List inside Course */}
        <div className="space-y-4">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="h-5 w-5 text-emerald-600" />
            <span>কোর্সের অন্তর্ভুক্ত পরীক্ষাসমূহ</span>
          </h2>

          {loadingTests ? (
            <div className="py-12 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
            </div>
          ) : courseTests.length === 0 ? (
            <div className="p-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center space-y-2">
              <BookOpen className="h-8 w-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                এই কোর্সে এখনো কোনো পরীক্ষা প্রকাশিত হয়নি।
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                খুব শীঘ্রই পরীক্ষা যুক্ত ও প্রকাশিত হবে।
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {courseTests.map((exam, idx) => {
                const examAttempts = courseAttempts.filter((a) => a.examId === exam.id);
                const latestAttempt = examAttempts[0] || null;

                return (
                  <div
                    key={exam.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:border-emerald-500/40 transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-0.5 rounded-md border border-emerald-200/70 dark:border-emerald-800/50">
                          পরীক্ষা #{toBengaliDigits(idx + 1)}
                        </span>
                        {latestAttempt && (
                          <span className="text-[11px] font-extrabold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-0.5 rounded-md border border-blue-200/70 dark:border-blue-800/50">
                            সর্বশেষ স্কোর: {toBengaliDigits(latestAttempt.finalScore)} /{' '}
                            {toBengaliDigits(latestAttempt.totalPossibleMarks)}
                          </span>
                        )}
                      </div>

                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                        {exam.title}
                      </h3>

                      <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 rounded-xl">
                          <Clock className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>সময়: {toBengaliDigits(exam.durationMinutes)} মিনিট</span>
                        </div>
                        <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 rounded-xl">
                          <BookOpen className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>মোট প্রশ্ন: {toBengaliDigits(exam.totalQuestions)}টি</span>
                        </div>
                        <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 rounded-xl">
                          <Award className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>মোট নম্বর: {toBengaliDigits(exam.totalMarks)}</span>
                        </div>
                        <div className="flex items-center gap-1.5 bg-rose-50/60 dark:bg-rose-950/30 px-3 py-2 rounded-xl text-rose-700 dark:text-rose-300 font-semibold">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {Number(exam.negativeMark) > 0
                              ? `নেগেটিভ: -${toBengaliDigits(exam.negativeMark)}`
                              : 'নেগেটিভ মার্ক নেই'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() =>
                          setRunningExam({
                            course: activeCourse,
                            exam,
                            reviewAttempt: null,
                          })
                        }
                        className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>{latestAttempt ? 'আবার পরীক্ষা দিন' : 'পরীক্ষা দিন'}</span>
                      </button>

                      {latestAttempt && (
                        <button
                          type="button"
                          onClick={() =>
                            setRunningExam({
                              course: activeCourse,
                              exam,
                              reviewAttempt: latestAttempt,
                            })
                          }
                          className="py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>ফলাফল ও সমাধান</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Enrolled Course Marks Distribution & Topic-wise Syllabus Modal */}
        {showActiveSyllabusModal && hasActiveCourseMarksOrSyllabus && (
          <div
            onClick={() => setShowActiveSyllabusModal(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs overflow-y-auto"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-6 flex flex-col max-h-[88vh]"
            >
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/50">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>পরীক্ষার মান বণ্টন ও বিষয়ভিত্তিক সিলেবাস</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug truncate">
                    {liveActiveCourse.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowActiveSyllabusModal(false)}
                  aria-label="Close"
                  className="p-2 rounded-full bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5 sm:p-6 overflow-y-auto flex-1">
                <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {liveActiveCourse.marksDistribution.map((row, idx) => {
                    const hasSyllabus = Boolean(row.syllabusTopics && row.syllabusTopics.trim());
                    const isExpanded = activeExpandedSyllabusIdx === idx;
                    return (
                      <div
                        key={idx}
                        className="px-4 py-3 bg-white dark:bg-slate-900/80 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {row.subject}
                          </span>
                          <span className="font-black text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                            {toBengaliDigits(row.marks)} নম্বর
                          </span>
                        </div>
                        {hasSyllabus && (
                          <div className="space-y-2">
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() =>
                                setActiveExpandedSyllabusIdx((prev) =>
                                  prev === idx ? null : idx
                                )
                              }
                              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-all duration-150 cursor-pointer ${
                                isExpanded
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 shadow-2xs'
                                  : 'bg-slate-50 hover:bg-emerald-50/70 dark:bg-slate-800/70 dark:hover:bg-emerald-950/40 border-slate-200/90 hover:border-emerald-300 dark:border-slate-700/80 dark:hover:border-emerald-700 text-slate-700 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300'
                              }`}
                            >
                              <span className="inline-flex items-center gap-2 min-w-0 text-left">
                                <BookOpen
                                  className={`h-3.5 w-3.5 shrink-0 ${
                                    isExpanded
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                />
                                <span className="truncate">
                                  {row.subject.trim()} পূর্ণাঙ্গ সিলেবাস দেখুন
                                </span>
                              </span>
                              <span
                                className={`inline-flex items-center justify-center w-5 h-5 rounded-full shrink-0 transition-colors ${
                                  isExpanded
                                    ? 'bg-emerald-200/70 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200'
                                    : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {isExpanded ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                              </span>
                            </button>
                            {isExpanded && (
                              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed px-3 py-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 border-l-2 border-l-emerald-500 whitespace-pre-line">
                                {formatInlineRichText(row.syllabusTopics || '')}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowActiveSyllabusModal(false)}
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-extrabold transition-colors cursor-pointer"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // PUBLIC COURSE CATALOG (/job-exam-batch)
  // ==========================================
  const currentMethod = paymentMethods[selectedMethodId] || DEFAULT_PAYMENT_CONFIGS[selectedMethodId];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            চাকরি প্রস্তুতি স্পেশাল এক্সাম ব্যাচসমূহ
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            পছন্দের চাকরির প্রস্তুতি অনুযায়ী পেইড কোর্স নির্বাচন করুন, সিলেবাস ও মান বণ্টন দেখে ভর্তি হোন এবং ব্যাচের অধীনে নির্ধারিত অনলাইন MCQ পরীক্ষায় অংশগ্রহণ করুন।
          </p>
        </div>

        {user && Object.keys(enrollments).length > 0 && (
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              সকল ব্যাচ ({toBengaliDigits(courses.length)})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('enrolled')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filterMode === 'enrolled'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              আমার কোর্স ({toBengaliDigits(Object.keys(enrollments).length)})
            </button>
          </div>
        )}
      </div>

      {/* Course Grid */}
      {loadingCourses ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden animate-pulse"
            >
              <div className="aspect-video bg-slate-200 dark:bg-slate-800" />
              <div className="p-5 space-y-3">
                <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
                <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-4/5" />
                <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-full" />
              </div>
              <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="h-7 bg-slate-200 dark:bg-slate-800 rounded w-20" />
                <div className="h-10 bg-slate-200 dark:bg-slate-800 rounded-xl w-28" />
              </div>
            </div>
          ))}
        </div>
      ) : displayedCourses.length === 0 ? (
        <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-3">
          <Briefcase className="h-10 w-10 text-slate-400 mx-auto" />
          <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
            {filterMode === 'enrolled'
              ? 'আপনি এখনো কোনো Job Exam Batch কোর্সে এনরোল করেননি'
              : 'বর্তমানে কোনো পাবলিশড Job Exam Batch নেই'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            নতুন চাকরির প্রস্তুতি ব্যাচ প্রকাশিত হলে এখানে প্রদর্শিত হবে।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayedCourses.map((course) => {
            const isEnrolled = Boolean(user && enrollments[course.id]?.status === 'active');
            const pendingPurchase = user ? pendingByCourseId[course.id] : undefined;
            const targetSummary =
              course.targetPosts && course.targetPosts.length > 0
                ? course.targetPosts.slice(0, 2).join(' / ')
                : 'চাকরি প্রস্তুতি ব্যাচ';

            return (
              <div
                key={course.id}
                className="group bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs hover:shadow-xl hover:shadow-slate-900/8 dark:hover:shadow-black/40 hover:-translate-y-0.5 hover:border-emerald-500/50 transition-all duration-200 flex flex-col justify-between"
              >
                <div>
                  {/* 1. 16:9 Course Banner */}
                  <div
                    onClick={() =>
                      isEnrolled ? handleEnterCourse(course) : openCourseDetails(course)
                    }
                    className="relative aspect-video w-full bg-gradient-to-br from-slate-800 via-slate-900 to-emerald-950 overflow-hidden cursor-pointer border-b border-slate-100 dark:border-slate-800/80"
                  >
                    <img
                      src={course.bannerUrl}
                      alt={course.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.opacity = '0';
                      }}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300 ease-out"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-slate-950/15 to-transparent pointer-events-none"
                    />
                    {isEnrolled && (
                      <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-emerald-600/95 backdrop-blur-xs text-white text-[11px] font-bold shadow-md flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>ক্রয়কৃত</span>
                      </div>
                    )}
                    {!isEnrolled && pendingPurchase && (
                      <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-amber-500/95 backdrop-blur-xs text-white text-[11px] font-bold shadow-md flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>যাচাই চলছে</span>
                      </div>
                    )}
                  </div>

                  {/* 2. Course Title, Top-Right Share Icon & Crisp Student-Focused Details */}
                  <div className="p-5 pb-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums truncate min-w-0">
                        <span className="whitespace-nowrap shrink-0">
                          {toBengaliDigits(course.totalExamsCount)}টি পরীক্ষা
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="truncate text-slate-600 dark:text-slate-400">
                          {targetSummary}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleShareCourse(course);
                        }}
                        title="কোর্সটি শেয়ার করুন"
                        aria-label={`${course.title} শেয়ার করুন`}
                        className={`shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-all duration-150 cursor-pointer ${
                          copiedCourseId === course.id
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-50/80 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30'
                        }`}
                      >
                        {copiedCourseId === course.id ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Share2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    <h2
                      onClick={() =>
                        isEnrolled ? handleEnterCourse(course) : openCourseDetails(course)
                      }
                      className="text-[17px] sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug tracking-tight line-clamp-2 [text-wrap:balance] cursor-pointer group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors duration-200"
                    >
                      {course.title}
                    </h2>

                    {course.description && (
                      <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {course.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* 3, 4, 5. Card Bottom: Fee on Left, এনরোল করুন Button on Right */}
                <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/35 flex items-center justify-between gap-3">
                  <div className="flex flex-col leading-none">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      কোর্স ফি
                    </span>
                    <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums tracking-tight">
                      {Number(course.fee) === 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-400">Free</span>
                      ) : (
                        <>
                          <span className="text-emerald-600 dark:text-emerald-400 font-extrabold mr-0.5">
                            ৳
                          </span>
                          {toBengaliDigits(course.fee)}
                        </>
                      )}
                    </span>
                  </div>

                  {isEnrolled ? (
                    <button
                      type="button"
                      onClick={() => handleEnterCourse(course)}
                      className="min-h-[42px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs hover:shadow-md hover:shadow-emerald-600/20 active:scale-[0.98] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer"
                    >
                      <span>কোর্সে প্রবেশ</span>
                      <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openCourseDetails(course)}
                      className="group/btn min-h-[42px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold shadow-xs hover:shadow-md hover:shadow-emerald-600/20 active:scale-[0.98] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer"
                    >
                      <span>এনরোল করুন</span>
                      <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover/btn:translate-x-0.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* User Course Purchase History (if logged in & has purchases) */}
      {user && purchases.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Receipt className="h-4.5 w-4.5 text-emerald-600" />
            <span>আপনার Job Exam Batch পেমেন্ট ও ক্রয় ইতিহাস</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">কোর্স</th>
                  <th className="py-2.5 px-3">মাধ্যম ও TrxID</th>
                  <th className="py-2.5 px-3">পরিমাণ</th>
                  <th className="py-2.5 px-3">তারিখ</th>
                  <th className="py-2.5 pl-3 text-right">অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-4 font-bold text-slate-800 dark:text-slate-100">
                      {p.courseTitle}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300 font-mono">
                      {p.paymentMethod.toUpperCase()} • {p.transactionId}
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-900 dark:text-white tabular-nums">
                      <div>৳{toBengaliDigits(p.amount)}</div>
                      {p.couponCode && (
                        <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          {toBengaliDigits(p.discountPercent || 0)}% ছাড় ({p.couponCode})
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-500 dark:text-slate-400">
                      {new Date(p.createdAt).toLocaleDateString('bn-BD')}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      {p.status === 'approved' ? (
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 font-bold">
                          অনুমোদিত (Active)
                        </span>
                      ) : p.status === 'rejected' ? (
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 font-bold">
                          বাতিল (Rejected)
                        </span>
                      ) : (
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 font-bold">
                          যাচাই চলছে (Pending)
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==========================================
          PART 2: COURSE DETAILS POPUP MODAL
      ========================================== */}
      {detailsCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-6 flex flex-col max-h-[90vh]">
            {/* Close Button */}
            <button
              type="button"
              onClick={closeCourseDetails}
              aria-label="Close"
              className="absolute top-3.5 right-3.5 z-10 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>

            <div className="overflow-y-auto flex-1">
              {/* 16:9 Course Banner */}
              <div className="aspect-video w-full bg-slate-100 dark:bg-slate-800">
                <img
                  src={detailsCourse.bannerUrl}
                  alt={detailsCourse.title}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-6 space-y-5">
                {/* Title & Fee */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-snug">
                    {detailsCourse.title}
                  </h2>
                  <div className="px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 shrink-0">
                    <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                      কোর্স ফি
                    </div>
                    <div className="text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                      ৳{toBengaliDigits(detailsCourse.fee)}
                    </div>
                  </div>
                </div>

                {/* Course Description */}
                {detailsCourse.description && (
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      কোর্স বিবরণ
                    </h4>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {detailsCourse.description}
                    </p>
                  </div>
                )}

                {/* Total Exams & Target Job Posts */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                    <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      মোট পরীক্ষা সংখ্যা
                    </div>
                    <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                      {toBengaliDigits(detailsCourse.totalExamsCount)}টি অনলাইন পরীক্ষা
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 space-y-1.5">
                    <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      যেসব পদের প্রস্তুতির জন্য
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {detailsCourse.targetPosts.length > 0 ? (
                        detailsCourse.targetPosts.map((post, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200"
                          >
                            {post}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-500">সকল চাকরির প্রস্তুতি</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Marks Distribution & Topic-wise Syllabus */}
                {detailsCourse.marksDistribution && detailsCourse.marksDistribution.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-emerald-600" />
                      <span>পরীক্ষার মান বণ্টন ও বিষয়ভিত্তিক সিলেবাস</span>
                    </h4>
                    <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                      {detailsCourse.marksDistribution.map((row, idx) => {
                        const hasSyllabus = Boolean(row.syllabusTopics && row.syllabusTopics.trim());
                        const isExpanded = expandedSyllabusIdx === idx;
                        return (
                          <div
                            key={idx}
                            className="px-4 py-3 bg-white dark:bg-slate-900/80 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {row.subject}
                              </span>
                              <span className="font-black text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                                {toBengaliDigits(row.marks)} নম্বর
                              </span>
                            </div>
                            {hasSyllabus && (
                              <div className="space-y-2">
                                <button
                                  type="button"
                                  aria-expanded={isExpanded}
                                  onClick={() =>
                                    setExpandedSyllabusIdx((prev) => (prev === idx ? null : idx))
                                  }
                                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-all duration-150 cursor-pointer ${
                                    isExpanded
                                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 shadow-2xs'
                                      : 'bg-slate-50 hover:bg-emerald-50/70 dark:bg-slate-800/70 dark:hover:bg-emerald-950/40 border-slate-200/90 hover:border-emerald-300 dark:border-slate-700/80 dark:hover:border-emerald-700 text-slate-700 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-2 min-w-0 text-left">
                                    <BookOpen
                                      className={`h-3.5 w-3.5 shrink-0 ${
                                        isExpanded
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-slate-500 dark:text-slate-400'
                                      }`}
                                    />
                                    <span className="truncate">
                                      {row.subject.trim()} পূর্ণাঙ্গ সিলেবাস দেখুন
                                    </span>
                                  </span>
                                  <span
                                    className={`inline-flex items-center justify-center w-5 h-5 rounded-full shrink-0 transition-colors ${
                                      isExpanded
                                        ? 'bg-emerald-200/70 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200'
                                        : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {isExpanded ? (
                                      <ChevronUp className="h-3.5 w-3.5" />
                                    ) : (
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    )}
                                  </span>
                                </button>
                                {isExpanded && (
                                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed px-3 py-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 border-l-2 border-l-emerald-500 whitespace-pre-line">
                                    {formatInlineRichText(row.syllabusTopics || '')}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Use Coupons Code Field (Only for paid courses with fee > 0) */}
                {Number(detailsCourse.fee || 0) > 0 &&
                  !(user && enrollments[detailsCourse.id]?.status === 'active') &&
                  !(user && pendingByCourseId[detailsCourse.id]) && (
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                      <label className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        <Tag className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Use Coupons Code</span>
                        {detailsCourse.couponCode && (detailsCourse.couponDiscountPercent || 0) > 0 && (
                          <span className="font-bold text-red-600 dark:text-red-400">
                            (Get {detailsCourse.couponDiscountPercent}% Discount)
                          </span>
                        )}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={couponInput}
                          disabled={Boolean(appliedCoupon)}
                          onChange={(e) => {
                            setCouponError('');
                            setCouponInput(e.target.value.toUpperCase().replace(/\s+/g, ''));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (!appliedCoupon) handleApplyCoupon(detailsCourse);
                            }
                          }}
                          placeholder="কুপন কোড লিখুন (যদি থাকে)"
                          className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold uppercase text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-75"
                        />
                        {appliedCoupon ? (
                          <button
                            type="button"
                            onClick={handleRemoveCoupon}
                            className="px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-extrabold hover:bg-rose-100 cursor-pointer shrink-0"
                          >
                            সরান
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleApplyCoupon(detailsCourse)}
                            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer shrink-0 transition-colors"
                          >
                            প্রয়োগ করুন
                          </button>
                        )}
                      </div>

                      {couponError && (
                        <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                          {couponError}
                        </p>
                      )}

                      {appliedCoupon && (
                        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
                            কুপন ({appliedCoupon.code}) — মূল ফির ওপর{' '}
                            {toBengaliDigits(appliedCoupon.discountPercent)}% ছাড় পাচ্ছেন!
                          </span>
                          <span className="font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                            <span className="line-through text-slate-400 font-semibold mr-1.5">
                              ৳{toBengaliDigits(detailsCourse.fee)}
                            </span>
                            ৳{toBengaliDigits(appliedCoupon.finalFee)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                {/* Free Enrollment Error (if any) */}
                {freeEnrollError && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{freeEnrollError}</span>
                  </div>
                )}

                {/* Pending notification if any */}
                {user && pendingByCourseId[detailsCourse.id] && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 font-semibold flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      এই কোর্সের জন্য আপনার পেমেন্ট রিকোয়েস্ট (TrxID:{' '}
                      <strong>{pendingByCourseId[detailsCourse.id].transactionId}</strong>) বর্তমানে যাচাইয়ের অপেক্ষায় রয়েছে। অনুমোদন সম্পন্ন হলেই পরীক্ষা দিতে পারবেন।
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Popup Footer CTA */}
            <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                সর্বমোট ফি:{' '}
                {appliedCoupon ? (
                  <span className="inline-flex items-baseline gap-1.5">
                    <span className="line-through text-slate-400 font-semibold">
                      ৳{toBengaliDigits(detailsCourse.fee)}
                    </span>
                    <strong className="text-base font-black text-emerald-600 dark:text-emerald-400">
                      ৳{toBengaliDigits(appliedCoupon.finalFee)}
                    </strong>
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      ({toBengaliDigits(appliedCoupon.discountPercent)}% ছাড়)
                    </span>
                  </span>
                ) : (
                  <strong className="text-base font-black text-emerald-600 dark:text-emerald-400">
                    ৳{toBengaliDigits(detailsCourse.fee)}
                  </strong>
                )}
              </div>

              {user && enrollments[detailsCourse.id]?.status === 'active' ? (
                <button
                  type="button"
                  onClick={() => handleEnterCourse(detailsCourse)}
                  className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-md flex items-center gap-2 cursor-pointer"
                >
                  <span>কোর্সে প্রবেশ করুন</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : user && pendingByCourseId[detailsCourse.id] ? (
                <button
                  type="button"
                  disabled
                  className="px-6 py-3 rounded-xl bg-amber-500/80 text-white text-sm font-extrabold cursor-not-allowed"
                >
                  পেমেন্ট যাচাই চলছে...
                </button>
              ) : Number(detailsCourse.fee || 0) <= 0 ? (
                <button
                  type="button"
                  disabled={enrollingFreeCourse}
                  onClick={() => handleDirectFreeEnroll(detailsCourse)}
                  className="px-7 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-70 text-white text-sm font-extrabold shadow-lg shadow-emerald-600/20 flex items-center gap-2 cursor-pointer"
                >
                  {enrollingFreeCourse ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>ভর্তি কনফার্ম হচ্ছে...</span>
                    </>
                  ) : (
                    <>
                      <span>ভর্তি কনফার্ম</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleOpenCourseCheckout(detailsCourse)}
                  className="px-7 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-lg shadow-emerald-600/20 flex items-center gap-2 cursor-pointer"
                >
                  <span>ভর্তি কনফার্ম</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          PART 8: COURSE PURCHASE CHECKOUT MODAL
          (Reusing existing Mobile Banking Methods)
      ========================================== */}
      {checkoutCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/60">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  কোর্স পেমেন্ট সম্পন্ন করুন
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">
                  {checkoutCourse.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCheckoutCourse(null);
                  resetCouponState();
                }}
                className="p-2 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {paymentSuccessTrx ? (
              <div className="p-8 text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <h4 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  পেমেন্ট তথ্য সফলভাবে জমা হয়েছে!
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {paymentSuccessTrx === 'QR_NO_TRX' ? (
                    <>আপনার <strong>Bangla QR</strong> পেমেন্ট তথ্য যাচাইয়ের জন্য পাঠানো হয়েছে। এডমিন অনুমোদন দিলেই আপনার এই কোর্সটি স্বয়ংক্রিয়ভাবে আনলক হয়ে যাবে।</>
                  ) : (
                    <>আপনার ট্রানজেকশন আইডি (<strong>{paymentSuccessTrx}</strong>) যাচাইয়ের জন্য পাঠানো হয়েছে। এডমিন অনুমোদন দিলেই আপনার এই কোর্সটি স্বয়ংক্রিয়ভাবে আনলক হয়ে যাবে।</>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutCourse(null);
                    resetCouponState();
                  }}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold cursor-pointer"
                >
                  ঠিক আছে
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitCoursePayment} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
                {/* Course Fee Banner */}
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                      পরিশোধযোগ্য কোর্স ফি
                    </div>
                    <div className="text-sm font-extrabold text-slate-800 dark:text-slate-200 line-clamp-1">
                      {checkoutCourse.title}
                    </div>
                    {appliedCoupon && (
                      <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                        কুপন: {appliedCoupon.code} ({toBengaliDigits(appliedCoupon.discountPercent)}% ছাড়)
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    {appliedCoupon && (
                      <div className="text-xs line-through text-slate-400 font-bold tabular-nums">
                        ৳{toBengaliDigits(checkoutCourse.fee)}
                      </div>
                    )}
                    <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                      ৳{toBengaliDigits(appliedCoupon ? appliedCoupon.finalFee : checkoutCourse.fee)}
                    </div>
                  </div>
                </div>

                {/* Coupon Code input synced inside Checkout modal */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    <Tag className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Use Coupons Code</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      disabled={Boolean(appliedCoupon)}
                      onChange={(e) => {
                        setCouponError('');
                        setCouponInput(e.target.value.toUpperCase().replace(/\s+/g, ''));
                      }}
                      placeholder="কুপন কোড লিখুন"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold uppercase text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-75"
                    />
                    {appliedCoupon ? (
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-extrabold cursor-pointer shrink-0"
                      >
                        সরান
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleApplyCoupon(checkoutCourse)}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-emerald-600 dark:bg-emerald-600 text-white text-xs font-extrabold cursor-pointer shrink-0"
                      >
                        প্রয়োগ করুন
                      </button>
                    )}
                  </div>
                  {couponError && (
                    <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                      {couponError}
                    </p>
                  )}
                </div>

                {/* Method Selector */}
                <div className="space-y-2">
                  <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    ১. পেমেন্ট মাধ্যম নির্বাচন করুন
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(Object.keys(paymentMethods) as PaymentMethodType[]).map((key) => {
                      const m = paymentMethods[key];
                      if (!m?.enabled) return null;
                      const active = selectedMethodId === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setSelectedMethodId(key)}
                          className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            active
                              ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300'
                          }`}
                        >
                          <PaymentMethodLogo methodKey={key} className="h-6 max-w-full object-contain" />
                          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 text-center leading-tight">
                            {m.nameBn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Account Number, QR Image & Instruction */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {currentMethod.nameBn} ({currentMethod.accountType || 'Send Money'})
                      </div>
                      {currentMethod.accountNumber?.trim() ? (
                        <div className="text-lg font-black text-slate-900 dark:text-white font-mono tracking-wide truncate">
                          {currentMethod.accountNumber}
                        </div>
                      ) : (
                        <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                          {currentMethod.accountName || 'মেধা এক্সাম অফিসিয়াল'}
                        </div>
                      )}
                    </div>
                    {currentMethod.accountNumber?.trim() && (
                      <button
                        type="button"
                        onClick={() => handleCopyAccount(currentMethod.accountNumber)}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer hover:border-emerald-500 shrink-0"
                      >
                        {copiedNumber ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>কপি হয়েছে</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>নম্বর কপি</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <PaymentQrDisplay
                    qrImageUrl={currentMethod.qrImageUrl}
                    methodKey={selectedMethodId}
                    methodName={currentMethod.nameBn || currentMethod.name}
                    accentColor={currentMethod.brandColor || '#006A4E'}
                  />

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {currentMethod.instruction}
                  </p>
                </div>

                {/* Transaction Inputs */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {selectedMethodId === 'bangla_qr'
                        ? '২. প্রেরক মোবাইল নম্বর অথবা ব্যাংক নাম *'
                        : '২. প্রেরক মোবাইল নম্বর *'}
                    </label>
                    <div className="relative">
                      <Smartphone className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={senderNumber}
                        onChange={(e) => setSenderNumber(e.target.value)}
                        placeholder={
                          selectedMethodId === 'bangla_qr'
                            ? 'যেমন: 01XXXXXXXXX অথবা City Bank / DBBL'
                            : '01XXXXXXXXX'
                        }
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  {selectedMethodId !== 'bangla_qr' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        ৩. ট্রানজেকশন আইডি (TrxID) *
                      </label>
                      <div className="relative">
                        <Hash className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={transactionId}
                          onChange={(e) => setTransactionId(e.target.value)}
                          placeholder="যেমন: BH87K92LPQ"
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      নোট (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={paymentNote}
                      onChange={(e) => setPaymentNote(e.target.value)}
                      placeholder="অতিরিক্ত কোনো তথ্য থাকলে লিখুন"
                      className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {paymentError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{paymentError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    এডমিন যাচাইয়ের পর কোর্স অ্যাক্সেস চালু হবে। অনুমোদনের আগে পরীক্ষা অ্যাক্সেস করা যাবে না।
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  {submittingPayment ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>যাচাই ও সাবমিট হচ্ছে...</span>
                    </>
                  ) : (
                    <span>পেমেন্ট তথ্য সাবমিট করুন</span>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {shareToastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs sm:text-sm font-bold shadow-xl flex items-center gap-2 border border-slate-700/60 dark:border-emerald-500/50"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-white shrink-0" />
          <span>{shareToastMsg}</span>
        </div>
      )}
    </div>
  );
}
