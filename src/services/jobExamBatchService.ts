/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  JobExamCourse,
  JobExamTest,
  JobExamQuestion,
  JobExamQuestionWithKey,
  JobExamAnswerKeyDoc,
  JobExamAnswerKeyEntry,
  JobExamPurchase,
  JobExamEnrollment,
  JobExamAttempt,
  PaymentMethodType,
} from '../types';
import {
  parseCsvText,
  sanitizeText,
  mapCorrectAnswer,
} from './csvQuestionService';
import { triggerAutomatedEmailEvent } from './emailService';

function formatCourseEmailDateBn(iso: string): string {
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

// ==========================================
// 1. CANONICAL HOMEPAGE SUBJECT SYNC
// ==========================================

/**
 * Exact canonical subject categories synced with Homepage & AdminView.
 * Never auto-creates rogue/duplicate categories.
 */
export const CANONICAL_HOME_SUBJECTS: readonly string[] = [
  'বাংলা সাহিত্য',
  'ইংরেজি',
  'গণিত',
  'বাংলাদেশ বিষয়াবলি -GK',
  'আন্তর্জাতিক বিষয়াবলি-GK',
  'ICT',
  'বিজ্ঞান',
  'বাংলা ব্যাকরণ',
  'নৈতিকতা মূল্যবোধ ও সুশাসন',
  'ভূগোল',
];

const SUBJECT_ALIAS_MAP: Record<string, string> = {
  'বাংলা সাহিত্য': 'বাংলা সাহিত্য',
  'বাংলা': 'বাংলা সাহিত্য',
  'bangla': 'বাংলা সাহিত্য',
  'bengali': 'বাংলা সাহিত্য',
  'বাংলা ভাষা ও সাহিত্য': 'বাংলা সাহিত্য',

  'বাংলা ব্যাকরণ': 'বাংলা ব্যাকরণ',
  'bangla grammar': 'বাংলা ব্যাকরণ',
  'ব্যাকরণ': 'বাংলা ব্যাকরণ',

  'ইংরেজি': 'ইংরেজি',
  'ইংরেজী': 'ইংরেজি',
  'english': 'ইংরেজি',
  'english grammar': 'ইংরেজি',
  'english literature': 'ইংরেজি',

  'গণিত': 'গণিত',
  'গনিত': 'গণিত',
  'math': 'গণিত',
  'mathematics': 'গণিত',
  'গাণিতিক যুক্তি': 'গণিত',
  'মানসিক দক্ষতা': 'গণিত',

  'বাংলাদেশ বিষয়াবলি -gk': 'বাংলাদেশ বিষয়াবলি -GK',
  'বাংলাদেশ বিষয়াবলি - gk': 'বাংলাদেশ বিষয়াবলি -GK',
  'বাংলাদেশ বিষয়াবলি': 'বাংলাদেশ বিষয়াবলি -GK',
  'বাংলাদেশ বিষয়াবলী': 'বাংলাদেশ বিষয়াবলি -GK',
  'বাংলাদেশ বিষয়': 'বাংলাদেশ বিষয়াবলি -GK',
  'বাংলাদেশ বিষয়াবলি': 'বাংলাদেশ বিষয়াবলি -GK',
  'বাংলাদেশ বিষয়াবলী': 'বাংলাদেশ বিষয়াবলি -GK',
  'bangladesh affairs': 'বাংলাদেশ বিষয়াবলি -GK',
  'bd gk': 'বাংলাদেশ বিষয়াবলি -GK',

  'আন্তর্জাতিক বিষয়াবলি-gk': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'আন্তর্জাতিক বিষয়াবলি -gk': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'আন্তর্জাতিক বিষয়াবলি - gk': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'আন্তর্জাতিক সাধারন জ্ঞান': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'আন্তর্জাতিক সাধারণ জ্ঞান': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'আন্তর্জাতিক বিষয়াবলি': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'আন্তর্জাতিক বিষয়াবলী': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'আন্তর্জাতিক বিষয়াবলি': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'আন্তর্জাতিক বিষয়াবলী': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'আন্তর্জাতিক': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'international affairs': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'international gk': 'আন্তর্জাতিক বিষয়াবলি-GK',
  'intl gk': 'আন্তর্জাতিক বিষয়াবলি-GK',

  'ict': 'ICT',
  'আইসিটি': 'ICT',
  'কম্পিউটার': 'ICT',
  'কম্পিউটার ও তথ্যপ্রযুক্তি': 'ICT',
  'তথ্য ও যোগাযোগ প্রযুক্তি': 'ICT',
  'তথ্যপ্রযুক্তি': 'ICT',
  'computer': 'ICT',

  'বিজ্ঞান': 'বিজ্ঞান',
  'সাধারণ বিজ্ঞান': 'বিজ্ঞান',
  'সাধারন বিজ্ঞান': 'বিজ্ঞান',
  'science': 'বিজ্ঞান',
  'general science': 'বিজ্ঞান',

  'নৈতিকতা মূল্যবোধ ও সুশাসন': 'নৈতিকতা মূল্যবোধ ও সুশাসন',
  'নৈতিকতা, মূল্যবোধ ও সুশাসন': 'নৈতিকতা মূল্যবোধ ও সুশাসন',
  'নৈতিকতা ও সুশাসন': 'নৈতিকতা মূল্যবোধ ও সুশাসন',
  'সুশাসন': 'নৈতিকতা মূল্যবোধ ও সুশাসন',
  'ethics': 'নৈতিকতা মূল্যবোধ ও সুশাসন',

  'ভূগোল': 'ভূগোল',
  'ভুগোল': 'ভূগোল',
  'ভূগোল ও পরিবেশ': 'ভূগোল',
  'geography': 'ভূগোল',
};

export function normalizeCanonicalSubject(rawInput: string): {
  matched: boolean;
  canonical: string;
  raw: string;
} {
  const cleaned = sanitizeText(rawInput || '');
  if (!cleaned) {
    return { matched: false, canonical: '', raw: '' };
  }

  // 1. Exact canonical match
  const exact = CANONICAL_HOME_SUBJECTS.find((s) => s === cleaned);
  if (exact) {
    return { matched: true, canonical: exact, raw: cleaned };
  }

  // 2. Alias match (case-insensitive)
  const lower = cleaned.toLowerCase().replace(/\s+/g, ' ').trim();
  if (SUBJECT_ALIAS_MAP[lower]) {
    return { matched: true, canonical: SUBJECT_ALIAS_MAP[lower], raw: cleaned };
  }

  // 3. Unmatched — do NOT invent new category
  return { matched: false, canonical: '', raw: cleaned };
}

export function formatCourseSlug(rawInput: string): string {
  return sanitizeText(rawInput || '')
    .toLowerCase()
    .replace(/[^\u0980-\u09FFa-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function sanitizeCourseSlugTyping(rawInput: string): string {
  return (rawInput || '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\u0980-\u09FFa-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+/, '');
}

export function generateCourseSlug(title: string): string {
  const cleaned = formatCourseSlug(title);
  return cleaned || `job-batch-${Date.now()}`;
}

export function calculateDiscountedCourseFee(
  fee: number,
  discountPercent?: number
): number {
  const base = Math.max(0, Number(fee || 0));
  const pct = Math.min(100, Math.max(0, Number(discountPercent || 0)));
  if (pct <= 0) return base;
  return Math.max(0, Math.round((base * (100 - pct)) / 100));
}

export function validateCourseCoupon(
  course: JobExamCourse,
  rawInput: string
): {
  valid: boolean;
  code: string;
  discountPercent: number;
  finalFee: number;
} {
  const cleanInput = sanitizeText(rawInput).toUpperCase().replace(/\s+/g, '');
  const storedCode = sanitizeText(course.couponCode || '')
    .toUpperCase()
    .replace(/\s+/g, '');
  const discountPct = Math.min(
    100,
    Math.max(0, Number(course.couponDiscountPercent || 0))
  );

  if (!cleanInput || !storedCode || discountPct <= 0 || cleanInput !== storedCode) {
    return {
      valid: false,
      code: '',
      discountPercent: 0,
      finalFee: Math.max(0, Number(course.fee || 0)),
    };
  }

  return {
    valid: true,
    code: storedCode,
    discountPercent: discountPct,
    finalFee: calculateDiscountedCourseFee(course.fee, discountPct),
  };
}

// ==========================================
// 2. COURSES CRUD (jobExamCourses)
// ==========================================

export function subscribePublishedJobCourses(
  callback: (courses: JobExamCourse[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'jobExamCourses'),
    where('status', '==', 'published')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: JobExamCourse[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as JobExamCourse;
        list.push({ ...data, id: d.id });
      });
      list.sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      callback(list);
    },
    (err) => {
      console.warn('Error subscribing to published jobExamCourses:', err);
      callback([]);
    }
  );
}

export function subscribeAllJobCoursesAdmin(
  callback: (courses: JobExamCourse[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'jobExamCourses'),
    (snapshot) => {
      const list: JobExamCourse[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as JobExamCourse;
        list.push({ ...data, id: d.id });
      });
      list.sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      callback(list);
    },
    (err) => {
      console.warn('Error subscribing to admin jobExamCourses:', err);
      callback([]);
    }
  );
}

export async function saveJobExamCourse(
  courseInput: Omit<JobExamCourse, 'id' | 'createdAt' | 'updatedAt'> & {
    id?: string;
    createdAt?: string;
  },
  adminIdentity: string
): Promise<JobExamCourse> {
  const nowIso = new Date().toISOString();
  const isNew = !courseInput.id;
  const courseRef = isNew
    ? doc(collection(db, 'jobExamCourses'))
    : doc(db, 'jobExamCourses', courseInput.id!);

  const cleanCoupon = sanitizeText(courseInput.couponCode || '')
    .toUpperCase()
    .replace(/\s+/g, '');
  const discountPct = cleanCoupon
    ? Math.min(100, Math.max(0, Number(courseInput.couponDiscountPercent || 0)))
    : 0;

  const normalizedInputSlug = formatCourseSlug(courseInput.slug || '');
  const payload: JobExamCourse = {
    id: courseRef.id,
    title: courseInput.title.trim(),
    slug: normalizedInputSlug || generateCourseSlug(courseInput.title),
    fee: Math.max(0, Number(courseInput.fee || 0)),
    bannerUrl: courseInput.bannerUrl.trim(),
    description: courseInput.description.trim(),
    totalExamsCount: Math.max(0, Number(courseInput.totalExamsCount || 0)),
    targetPosts: (courseInput.targetPosts || []).map((p) => p.trim()).filter(Boolean),
    marksDistribution: (courseInput.marksDistribution || [])
      .map((m) => {
        const cleanTopics = m.syllabusTopics
          ? sanitizeText(String(m.syllabusTopics)).trim().slice(0, 500)
          : '';
        return {
          subject: sanitizeText(String(m.subject || '')).trim(),
          marks: m.marks,
          ...(cleanTopics ? { syllabusTopics: cleanTopics } : {}),
        };
      })
      .filter((m) => m.subject.length > 0),
    couponCode: cleanCoupon && discountPct > 0 ? cleanCoupon : '',
    couponDiscountPercent: cleanCoupon && discountPct > 0 ? discountPct : 0,
    status: courseInput.status === 'published' ? 'published' : 'draft',
    createdAt: courseInput.createdAt || nowIso,
    updatedAt: nowIso,
    createdBy: courseInput.createdBy || adminIdentity || 'admin',
  };

  await setDoc(courseRef, payload, { merge: true });
  return payload;
}

export async function toggleJobExamCourseStatus(
  courseId: string,
  nextStatus: 'draft' | 'published'
): Promise<void> {
  await updateDoc(doc(db, 'jobExamCourses', courseId), {
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteJobExamCourse(courseId: string): Promise<void> {
  // Delete associated tests, questions, answer keys inside this course; preserve attempt records for audit if needed or clean cleanly
  const testsSnap = await getDocs(
    query(collection(db, 'jobExamTests'), where('courseId', '==', courseId))
  );
  for (const tDoc of testsSnap.docs) {
    await deleteJobExamTest(tDoc.id);
  }
  await deleteDoc(doc(db, 'jobExamCourses', courseId));
}

// ==========================================
// 3. COURSE-WISE EXAMS CRUD (jobExamTests)
// ==========================================

export function subscribePublishedCourseTests(
  courseId: string,
  callback: (tests: JobExamTest[]) => void
): Unsubscribe {
  if (!courseId) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'jobExamTests'),
    where('courseId', '==', courseId),
    where('status', '==', 'published')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: JobExamTest[] = [];
      snapshot.forEach((d) => {
        list.push({ ...(d.data() as JobExamTest), id: d.id });
      });
      list.sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999) || a.createdAt.localeCompare(b.createdAt));
      callback(list);
    },
    (err) => {
      console.warn(`Error listening to published tests for course ${courseId}:`, err);
      callback([]);
    }
  );
}

export function subscribeCourseTestsAdmin(
  courseId: string,
  callback: (tests: JobExamTest[]) => void
): Unsubscribe {
  if (!courseId) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'jobExamTests'),
    where('courseId', '==', courseId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: JobExamTest[] = [];
      snapshot.forEach((d) => {
        list.push({ ...(d.data() as JobExamTest), id: d.id });
      });
      list.sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999) || a.createdAt.localeCompare(b.createdAt));
      callback(list);
    },
    (err) => {
      console.warn(`Error listening to admin tests for course ${courseId}:`, err);
      callback([]);
    }
  );
}

export async function saveJobExamTest(
  input: Omit<JobExamTest, 'id' | 'createdAt' | 'updatedAt'> & {
    id?: string;
    createdAt?: string;
  },
  adminIdentity: string
): Promise<JobExamTest> {
  const nowIso = new Date().toISOString();
  const isNew = !input.id;
  const ref = isNew
    ? doc(collection(db, 'jobExamTests'))
    : doc(db, 'jobExamTests', input.id!);

  const marksPerQuestion = Math.max(0.1, Number(input.marksPerQuestion || 1));
  const negativeMark = Math.max(0, Number(input.negativeMark ?? 0));
  const totalQuestions = Math.max(0, Number(input.totalQuestions || 0));
  const totalMarks = Number((totalQuestions * marksPerQuestion).toFixed(2));

  const payload: JobExamTest = {
    id: ref.id,
    courseId: input.courseId,
    title: input.title.trim(),
    durationMinutes: Math.max(1, Number(input.durationMinutes || 30)),
    marksPerQuestion,
    negativeMark,
    totalQuestions,
    totalMarks,
    status: input.status === 'published' ? 'published' : 'draft',
    order: input.order ?? Date.now(),
    createdAt: input.createdAt || nowIso,
    updatedAt: nowIso,
    createdBy: input.createdBy || adminIdentity || 'admin',
  };

  await setDoc(ref, payload, { merge: true });
  return payload;
}

export interface JobExamQuestionIssue {
  hasOptionOrTextError: boolean;
  hasAnswerError: boolean;
  hasSubjectMismatch: boolean;
  hasAnyError: boolean;
  reasons: string[];
}

export function getJobExamQuestionIssues(
  q: JobExamQuestionWithKey
): JobExamQuestionIssue {
  const reasons: string[] = [];
  const hasOptionOrTextError =
    !q.questionText?.trim() ||
    !Array.isArray(q.options) ||
    q.options.length !== 4 ||
    q.options.some((o) => !String(o || '').trim());
  if (hasOptionOrTextError) {
    reasons.push('প্রশ্ন বা ৪টি অপশন সম্পূর্ণ নেই');
  }

  const hasAnswerError = ![0, 1, 2, 3].includes(Number(q.correctAnswer));
  if (hasAnswerError) {
    reasons.push('সঠিক উত্তর নির্বাচন করা হয়নি');
  }

  const hasSubjectMismatch =
    !q.subject || !CANONICAL_HOME_SUBJECTS.includes(q.subject);
  if (hasSubjectMismatch) {
    reasons.push(
      q.subject
        ? `অমিল বিষয় ("${q.subject}") — Homepage ক্যাটাগরির সাথে মেলেনি`
        : 'বিষয়/টপিক খালি রয়েছে'
    );
  }

  return {
    hasOptionOrTextError,
    hasAnswerError,
    hasSubjectMismatch,
    hasAnyError: hasOptionOrTextError || hasAnswerError || hasSubjectMismatch,
    reasons,
  };
}

export function validateExamReadyToPublish(
  exam: JobExamTest,
  questionsWithKeys: JobExamQuestionWithKey[]
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!exam.title || !exam.title.trim()) {
    errors.push('Exam Title অবশ্যই প্রদান করতে হবে।');
  }
  if (!exam.durationMinutes || Number(exam.durationMinutes) <= 0) {
    errors.push('পরীক্ষার সময় (Duration) ০ মিনিটের বেশি হতে হবে।');
  }
  if (!exam.marksPerQuestion || Number(exam.marksPerQuestion) <= 0) {
    errors.push('প্রতি প্রশ্নের নম্বর (Marks per question) ০-এর বেশি হতে হবে।');
  }
  if (Number(exam.negativeMark) < 0 || Number.isNaN(Number(exam.negativeMark))) {
    errors.push('Negative Marking সঠিক সংখ্যা হতে হবে (০ বা তার বেশি)।');
  }
  if (!questionsWithKeys || questionsWithKeys.length === 0) {
    errors.push('Publish করার আগে পরীক্ষায় কমপক্ষে ১টি প্রশ্ন যুক্ত করতে হবে।');
  }

  let missingOptionCount = 0;
  let missingAnswerCount = 0;
  let invalidSubjectCount = 0;

  for (const q of questionsWithKeys) {
    const issue = getJobExamQuestionIssues(q);
    if (issue.hasOptionOrTextError) missingOptionCount++;
    if (issue.hasAnswerError) missingAnswerCount++;
    if (issue.hasSubjectMismatch) invalidSubjectCount++;
  }

  if (missingOptionCount > 0) {
    errors.push(`${missingOptionCount}টি প্রশ্নে প্রশ্ন বিবরণ বা ৪টি অপশন সম্পূর্ণ নেই।`);
  }
  if (missingAnswerCount > 0) {
    errors.push(`${missingAnswerCount}টি প্রশ্নে সঠিক উত্তর নির্বাচন করা হয়নি।`);
  }
  if (invalidSubjectCount > 0) {
    errors.push(`${invalidSubjectCount}টি প্রশ্নের Subject/Topic Homepage-এর ক্যাটাগরির সাথে মেলেনি।`);
  }

  return { valid: errors.length === 0, errors };
}

export async function toggleJobExamTestPublish(
  exam: JobExamTest,
  nextStatus: 'draft' | 'published',
  questionsWithKeys?: JobExamQuestionWithKey[]
): Promise<{ success: boolean; errors?: string[] }> {
  if (nextStatus === 'published') {
    const qList = questionsWithKeys ?? (await fetchJobExamQuestionsWithKeysAdmin(exam.id));
    const check = validateExamReadyToPublish(exam, qList);
    if (!check.valid) {
      return { success: false, errors: check.errors };
    }
    const totalQuestions = qList.length;
    const totalMarks = Number((totalQuestions * exam.marksPerQuestion).toFixed(2));
    await updateDoc(doc(db, 'jobExamTests', exam.id), {
      status: 'published',
      totalQuestions,
      totalMarks,
      updatedAt: new Date().toISOString(),
    });
    return { success: true };
  } else {
    // Unpublishing preserves existing student attempts/results cleanly
    await updateDoc(doc(db, 'jobExamTests', exam.id), {
      status: 'draft',
      updatedAt: new Date().toISOString(),
    });
    return { success: true };
  }
}

export async function deleteJobExamTest(examId: string): Promise<void> {
  const qSnap = await getDocs(
    query(collection(db, 'jobExamQuestions'), where('examId', '==', examId))
  );
  const batch = writeBatch(db);
  qSnap.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, 'jobExamAnswerKeys', examId));
  batch.delete(doc(db, 'jobExamTests', examId));
  await batch.commit();
}

// ==========================================
// 4. QUESTIONS & PROTECTED ANSWER KEYS
// ==========================================

/**
 * Student-safe fetch: reads jobExamQuestions ONLY (NO answer keys or explanations).
 */
export async function fetchJobExamQuestionsForStudent(
  courseId: string,
  examId: string
): Promise<JobExamQuestion[]> {
  const qSnap = await getDocs(
    query(
      collection(db, 'jobExamQuestions'),
      where('examId', '==', examId),
      where('courseId', '==', courseId)
    )
  );
  const list: JobExamQuestion[] = [];
  qSnap.forEach((d) => {
    list.push({ ...(d.data() as JobExamQuestion), id: d.id });
  });
  list.sort((a, b) => (a.questionNumber ?? 0) - (b.questionNumber ?? 0));
  return list;
}

/**
 * Admin-only fetch: merges jobExamQuestions with protected jobExamAnswerKeys/{examId}.
 */
export async function fetchJobExamQuestionsWithKeysAdmin(
  examId: string
): Promise<JobExamQuestionWithKey[]> {
  const adminEmail = (auth.currentUser?.email || '').toLowerCase().trim();
  if (adminEmail !== 'pbprosen1971@gmail.com') {
    throw new Error('শুধুমাত্র অনুমোদিত এডমিন প্রশ্ন ও উত্তরপত্র লোড করতে পারবেন।');
  }

  const [qSnap, keySnap] = await Promise.all([
    getDocs(query(collection(db, 'jobExamQuestions'), where('examId', '==', examId))),
    getDoc(doc(db, 'jobExamAnswerKeys', examId)),
  ]);

  const answersMap: Record<string, JobExamAnswerKeyEntry> = keySnap.exists()
    ? ((keySnap.data() as JobExamAnswerKeyDoc).answers || {})
    : {};

  const list: JobExamQuestionWithKey[] = [];
  qSnap.forEach((d) => {
    const qData = d.data() as JobExamQuestion;
    const keyEntry = answersMap[d.id];
    list.push({
      ...qData,
      id: d.id,
      correctAnswer:
        keyEntry && [0, 1, 2, 3].includes(Number(keyEntry.correctAnswer))
          ? Number(keyEntry.correctAnswer)
          : -1,
      explanation: keyEntry?.explanation || '',
    });
  });

  list.sort((a, b) => (a.questionNumber ?? 0) - (b.questionNumber ?? 0));
  return list;
}

async function syncExamCounts(examId: string): Promise<void> {
  const [testSnap, qSnap] = await Promise.all([
    getDoc(doc(db, 'jobExamTests', examId)),
    getDocs(query(collection(db, 'jobExamQuestions'), where('examId', '==', examId))),
  ]);
  if (!testSnap.exists()) return;
  const testData = testSnap.data() as JobExamTest;
  const count = qSnap.size;
  const marksPerQ = Math.max(0.1, Number(testData.marksPerQuestion || 1));
  await updateDoc(doc(db, 'jobExamTests', examId), {
    totalQuestions: count,
    totalMarks: Number((count * marksPerQ).toFixed(2)),
    updatedAt: new Date().toISOString(),
  });
}

export async function saveSingleJobExamQuestion(
  courseId: string,
  examId: string,
  questionInput: {
    id?: string;
    questionText: string;
    subject: string;
    options: [string, string, string, string];
    correctAnswer: number;
    explanation?: string;
    questionNumber?: number;
  }
): Promise<JobExamQuestionWithKey> {
  const nowIso = new Date().toISOString();
  const isNew = !questionInput.id;
  const qRef = isNew
    ? doc(collection(db, 'jobExamQuestions'))
    : doc(db, 'jobExamQuestions', questionInput.id!);

  const keyRef = doc(db, 'jobExamAnswerKeys', examId);
  const existingKeySnap = await getDoc(keyRef);
  const existingAnswers: Record<string, JobExamAnswerKeyEntry> = existingKeySnap.exists()
    ? { ...((existingKeySnap.data() as JobExamAnswerKeyDoc).answers || {}) }
    : {};

  let qNumber = questionInput.questionNumber;
  if (!qNumber) {
    const existingQSnap = await getDocs(
      query(collection(db, 'jobExamQuestions'), where('examId', '==', examId))
    );
    qNumber = existingQSnap.size + 1;
  }

  const publicDoc: JobExamQuestion = {
    id: qRef.id,
    courseId,
    examId,
    questionText: questionInput.questionText.trim(),
    subject: questionInput.subject.trim(),
    options: [
      questionInput.options[0].trim(),
      questionInput.options[1].trim(),
      questionInput.options[2].trim(),
      questionInput.options[3].trim(),
    ],
    questionNumber: qNumber,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  existingAnswers[qRef.id] = {
    correctAnswer: Number(questionInput.correctAnswer),
    explanation: (questionInput.explanation || '').trim(),
  };

  await Promise.all([
    setDoc(qRef, publicDoc, { merge: true }),
    setDoc(
      keyRef,
      {
        examId,
        courseId,
        answers: existingAnswers,
        updatedAt: nowIso,
      },
      { merge: true }
    ),
  ]);

  await syncExamCounts(examId);

  return {
    ...publicDoc,
    correctAnswer: Number(questionInput.correctAnswer),
    explanation: (questionInput.explanation || '').trim(),
  };
}

export async function deleteJobExamQuestion(
  examId: string,
  questionId: string
): Promise<void> {
  const keyRef = doc(db, 'jobExamAnswerKeys', examId);
  const keySnap = await getDoc(keyRef);
  if (keySnap.exists()) {
    const answers = { ...((keySnap.data() as JobExamAnswerKeyDoc).answers || {}) };
    delete answers[questionId];
    await updateDoc(keyRef, {
      answers,
      updatedAt: new Date().toISOString(),
    });
  }
  await deleteDoc(doc(db, 'jobExamQuestions', questionId));
  await syncExamCounts(examId);
}

export async function saveJobExamQuestionsBatch(
  courseId: string,
  examId: string,
  items: Array<{
    questionText: string;
    subject: string;
    options: [string, string, string, string];
    correctAnswer: number;
    explanation?: string;
  }>,
  onProgress?: (current: number, total: number) => void
): Promise<number> {
  if (!items.length) return 0;

  const existingQSnap = await getDocs(
    query(collection(db, 'jobExamQuestions'), where('examId', '==', examId))
  );
  let nextNum = existingQSnap.size + 1;

  const keyRef = doc(db, 'jobExamAnswerKeys', examId);
  const keySnap = await getDoc(keyRef);
  const answersMap: Record<string, JobExamAnswerKeyEntry> = keySnap.exists()
    ? { ...((keySnap.data() as JobExamAnswerKeyDoc).answers || {}) }
    : {};

  const nowIso = new Date().toISOString();
  const CHUNK_SIZE = 200;
  let processed = 0;

  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const item of chunk) {
      const qRef = doc(collection(db, 'jobExamQuestions'));
      const qDoc: JobExamQuestion = {
        id: qRef.id,
        courseId,
        examId,
        questionText: item.questionText.trim(),
        subject: item.subject.trim(),
        options: [
          item.options[0].trim(),
          item.options[1].trim(),
          item.options[2].trim(),
          item.options[3].trim(),
        ],
        questionNumber: nextNum++,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      batch.set(qRef, qDoc);
      answersMap[qRef.id] = {
        correctAnswer: item.correctAnswer,
        explanation: (item.explanation || '').trim(),
      };
      processed++;
    }

    await batch.commit();
    onProgress?.(processed, items.length);
  }

  await setDoc(
    keyRef,
    {
      examId,
      courseId,
      answers: answersMap,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );

  await syncExamCounts(examId);
  return items.length;
}

export async function bulkUpdateJobExamQuestionsSubject(
  updates: Array<{ id: string; subject: string }>
): Promise<number> {
  const validUpdates = updates.filter(
    (u) => u.id && CANONICAL_HOME_SUBJECTS.includes(u.subject)
  );
  if (validUpdates.length === 0) return 0;

  const nowIso = new Date().toISOString();
  const CHUNK_SIZE = 200;

  for (let i = 0; i < validUpdates.length; i += CHUNK_SIZE) {
    const chunk = validUpdates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.update(doc(db, 'jobExamQuestions', item.id), {
        subject: item.subject,
        updatedAt: nowIso,
      });
    }
    await batch.commit();
  }

  return validUpdates.length;
}

// ==========================================
// 5. JOB EXAM BATCH CSV PARSER & SYNC
// ==========================================

export interface JobExamCsvRow {
  id: string;
  serial: number;
  rawSubject: string;
  subject: string; // canonical subject if matched, else empty or raw
  topicMatched: boolean;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswerRaw: string;
  correctAnswerIndex: number; // 0..3 or -1
  correctAnswerLetter: string;
  explanation: string;
  isValid: boolean;
  errors: string[];
  isDuplicateInCsv: boolean;
  isDuplicateInDb: boolean;
}

export interface JobExamCsvParseResult {
  rows: JobExamCsvRow[];
  totalCount: number;
  validCount: number;
  invalidCount: number;
  unmatchedTopicCount: number;
  fileErrors: string[];
}

function validateJobExamCsvRow(
  row: Omit<
    JobExamCsvRow,
    'isValid' | 'errors' | 'isDuplicateInCsv' | 'isDuplicateInDb'
  >,
  allCsvTexts: string[],
  existingTexts: string[]
): {
  isValid: boolean;
  errors: string[];
  isDuplicateInCsv: boolean;
  isDuplicateInDb: boolean;
} {
  const errors: string[] = [];
  const normQ = sanitizeText(row.questionText).toLowerCase();

  if (!row.questionText.trim()) {
    errors.push('প্রশ্ন বিবরণ খালি রয়েছে');
  }
  if (!row.topicMatched || !CANONICAL_HOME_SUBJECTS.includes(row.subject)) {
    errors.push(
      row.rawSubject
        ? `অমিল বিষয়/টপিক ("${row.rawSubject}") — Dropdown থেকে সঠিক বিষয় সিলেক্ট করুন`
        : 'বিষয়/টপিক খালি — Dropdown থেকে বিষয় সিলেক্ট করুন'
    );
  }
  if (!row.optionA.trim()) errors.push('Option A খালি');
  if (!row.optionB.trim()) errors.push('Option B খালি');
  if (!row.optionC.trim()) errors.push('Option C খালি');
  if (!row.optionD.trim()) errors.push('Option D খালি');
  if (!row.correctAnswerRaw.trim()) {
    errors.push('সঠিক উত্তর দেওয়া হয়নি');
  } else if (row.correctAnswerIndex < 0) {
    errors.push('সঠিক উত্তর A/B/C/D বা ক/খ/গ/ঘ হতে হবে');
  }

  const dupCsvCount = normQ
    ? allCsvTexts.filter((t) => sanitizeText(t).toLowerCase() === normQ).length
    : 0;
  const isDuplicateInCsv = dupCsvCount > 1;
  if (isDuplicateInCsv) {
    errors.push('CSV ফাইলে ডুপ্লিকেট প্রশ্ন রয়েছে');
  }

  const isDuplicateInDb = normQ
    ? existingTexts.some((t) => sanitizeText(t).toLowerCase() === normQ)
    : false;
  if (isDuplicateInDb) {
    errors.push('এই প্রশ্নটি ইতিমধ্যে এই পরীক্ষায় যুক্ত আছে');
  }

  return {
    isValid: errors.length === 0,
    errors,
    isDuplicateInCsv,
    isDuplicateInDb,
  };
}

export function parseJobExamCsvData(
  csvText: string,
  existingQuestions: Array<{ questionText: string }> = []
): JobExamCsvParseResult {
  const { rows: rawRows } = parseCsvText(csvText);
  if (!rawRows || rawRows.length === 0) {
    return {
      rows: [],
      totalCount: 0,
      validCount: 0,
      invalidCount: 0,
      unmatchedTopicCount: 0,
      fileErrors: ['CSV ফাইলটি খালি। সঠিক UTF-8 CSV ফাইল আপলোড করুন।'],
    };
  }

  const firstIdx = rawRows.findIndex((r) => r.some((c) => sanitizeText(c).length > 0));
  if (firstIdx === -1) {
    return {
      rows: [],
      totalCount: 0,
      validCount: 0,
      invalidCount: 0,
      unmatchedTopicCount: 0,
      fileErrors: ['CSV ফাইলে কোনো ডেটা পাওয়া যায়নি।'],
    };
  }

  const headers = rawRows[firstIdx].map((h) => sanitizeText(h).toLowerCase());
  const dataRows = rawRows.slice(firstIdx + 1);

  const findCol = (aliases: string[], regex?: RegExp, excludeRegex?: RegExp): number => {
    for (const a of aliases) {
      const idx = headers.findIndex(
        (h) => h === a || h.replace(/[\s\/\-_.:]/g, '') === a.replace(/[\s\/\-_.:]/g, '')
      );
      if (idx !== -1) return idx;
    }
    if (regex) {
      return headers.findIndex((h) => (!excludeRegex || !excludeRegex.test(h)) && regex.test(h));
    }
    return -1;
  };

  const qCol = findCol(
    ['question', 'questiontext', 'প্রশ্ন বিবরণ', 'প্রশ্ন'],
    /(?:question|প্রশ্ন)/i
  );
  const subCol = findCol(
    ['subject', 'topic', 'subject/topic', 'বিষয়/টপিক', 'বিষয়/টপিক', 'বিষয়', 'বিষয়'],
    /(?:subject|topic|বিষয়|বিষয়|টপিক)/i,
    /(?:question|প্রশ্ন)/i
  );
  const aCol = findCol(['optiona', 'option a', 'a', 'ক'], /(?:option\s*a|^a$|^ক$)/i);
  const bCol = findCol(['optionb', 'option b', 'b', 'খ'], /(?:option\s*b|^b$|^খ$)/i);
  const cCol = findCol(['optionc', 'option c', 'c', 'গ'], /(?:option\s*c|^c$|^গ$)/i);
  const dCol = findCol(['optiond', 'option d', 'd', 'ঘ'], /(?:option\s*d|^d$|^ঘ$)/i);
  const ansCol = findCol(
    ['correctanswer', 'correct answer', 'answer', 'সঠিক উত্তর', 'উত্তর'],
    /(?:correct|answer|উত্তর|সঠিক)/i
  );
  const expCol = findCol(
    ['explanation', 'explain', 'solution', 'ব্যাখ্যা'],
    /(?:explanation|explain|ব্যাখ্যা|সমাধান)/i
  );

  const missingCols: string[] = [];
  if (qCol === -1) missingCols.push('question');
  if (subCol === -1) missingCols.push('subject');
  if (aCol === -1) missingCols.push('optionA');
  if (bCol === -1) missingCols.push('optionB');
  if (cCol === -1) missingCols.push('optionC');
  if (dCol === -1) missingCols.push('optionD');
  if (ansCol === -1) missingCols.push('correctAnswer');

  if (missingCols.length > 0) {
    return {
      rows: [],
      totalCount: 0,
      validCount: 0,
      invalidCount: 0,
      unmatchedTopicCount: 0,
      fileErrors: [
        `আবশ্যকীয় কলাম পাওয়া যায়নি: ${missingCols.join(', ')}। অনুগ্রহ করে CSV টেমপ্লেট ফরম্যাট অনুসরণ করুন (question, subject, optionA, optionB, optionC, optionD, correctAnswer, explanation)।`,
      ],
    };
  }

  const parsedBase: Array<
    Omit<JobExamCsvRow, 'isValid' | 'errors' | 'isDuplicateInCsv' | 'isDuplicateInDb'>
  > = [];
  const allTexts: string[] = [];
  let serial = 1;

  for (const row of dataRows) {
    if (row.every((c) => sanitizeText(c).length === 0)) continue;
    const rawSubject = sanitizeText(row[subCol] || '');
    const subjectCheck = normalizeCanonicalSubject(rawSubject);
    const questionText = sanitizeText(row[qCol] || '');
    const optionA = sanitizeText(row[aCol] || '');
    const optionB = sanitizeText(row[bCol] || '');
    const optionC = sanitizeText(row[cCol] || '');
    const optionD = sanitizeText(row[dCol] || '');
    const correctAnswerRaw = sanitizeText(row[ansCol] || '');
    const explanation = expCol !== -1 ? sanitizeText(row[expCol] || '') : '';
    const { index: ansIdx, letter: ansLetter } = mapCorrectAnswer(correctAnswerRaw);

    allTexts.push(questionText);
    parsedBase.push({
      id: `jcsv-${serial}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      serial: serial++,
      rawSubject,
      subject: subjectCheck.matched ? subjectCheck.canonical : '',
      topicMatched: subjectCheck.matched,
      questionText,
      optionA,
      optionB,
      optionC,
      optionD,
      correctAnswerRaw,
      correctAnswerIndex: ansIdx,
      correctAnswerLetter: ansLetter,
      explanation,
    });
  }

  if (parsedBase.length === 0) {
    return {
      rows: [],
      totalCount: 0,
      validCount: 0,
      invalidCount: 0,
      unmatchedTopicCount: 0,
      fileErrors: ['CSV ফাইলে কোনো প্রশ্নের সারি পাওয়া যায়নি।'],
    };
  }

  const existingTexts = existingQuestions.map((q) => q.questionText || '');
  const validatedRows: JobExamCsvRow[] = parsedBase.map((r) => {
    const val = validateJobExamCsvRow(r, allTexts, existingTexts);
    return { ...r, ...val };
  });

  const validCount = validatedRows.filter((r) => r.isValid).length;
  const unmatchedTopicCount = validatedRows.filter((r) => !r.topicMatched).length;

  return {
    rows: validatedRows,
    totalCount: validatedRows.length,
    validCount,
    invalidCount: validatedRows.length - validCount,
    unmatchedTopicCount,
    fileErrors: [],
  };
}

export function revalidateJobExamCsvRows(
  rows: JobExamCsvRow[],
  existingQuestions: Array<{ questionText: string }> = []
): JobExamCsvParseResult {
  const allTexts = rows.map((r) => r.questionText);
  const existingTexts = existingQuestions.map((q) => q.questionText || '');

  const updated: JobExamCsvRow[] = rows.map((row, idx) => {
    const subjCheck = normalizeCanonicalSubject(row.subject || row.rawSubject);
    const { index: ansIdx, letter: ansLetter } = mapCorrectAnswer(row.correctAnswerRaw);
    const base = {
      ...row,
      serial: idx + 1,
      subject: subjCheck.matched ? subjCheck.canonical : '',
      topicMatched: subjCheck.matched,
      correctAnswerIndex: ansIdx,
      correctAnswerLetter: ansLetter,
    };
    const val = validateJobExamCsvRow(base, allTexts, existingTexts);
    return { ...base, ...val };
  });

  const validCount = updated.filter((r) => r.isValid).length;
  const unmatchedTopicCount = updated.filter((r) => !r.topicMatched).length;

  return {
    rows: updated,
    totalCount: updated.length,
    validCount,
    invalidCount: updated.length - validCount,
    unmatchedTopicCount,
    fileErrors: [],
  };
}

export function downloadJobExamCsvTemplate(): void {
  const headers = 'question,subject,optionA,optionB,optionC,optionD,correctAnswer,explanation';
  const sampleRows = [
    '"বাংলাদেশের জাতীয় কবি কে?",বাংলা,কাজী নজরুল ইসলাম,রবীন্দ্রনাথ ঠাকুর,জসীমউদ্দীন,জীবনানন্দ দাশ,A,"কাজী নজরুল ইসলাম বাংলাদেশের জাতীয় কবি।"',
    '"What is the synonym of Benevolent?",ইংরেজি,Kind,Cruel,Selfish,Harsh,A,"Benevolent means well-meaning and kindly."',
    '"২ + ২ × ২ = কত?",গণিত,৬,৮,৪,১০,A,"গুণের কাজ আগে হবে: ২ + ৪ = ৬।"',
  ];
  const csvContent = '\uFEFF' + headers + '\n' + sampleRows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'medha_job_exam_batch_template.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ==========================================
// 6. PURCHASES, VERIFICATION & ENROLLMENTS
// ==========================================

export function subscribeUserJobEnrollments(
  userId: string,
  callback: (enrollments: Record<string, JobExamEnrollment>) => void
): Unsubscribe {
  if (!userId) {
    callback({});
    return () => {};
  }
  const q = query(
    collection(db, 'jobExamEnrollments'),
    where('userId', '==', userId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, JobExamEnrollment> = {};
      snapshot.forEach((d) => {
        const data = d.data() as JobExamEnrollment;
        if (data.status === 'active') {
          map[data.courseId] = { ...data, id: d.id };
        }
      });
      callback(map);
    },
    (err) => {
      console.warn('Error subscribing to user jobExamEnrollments:', err);
      callback({});
    }
  );
}

export function subscribeUserJobPurchases(
  userId: string,
  callback: (purchases: JobExamPurchase[]) => void
): Unsubscribe {
  if (!userId) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'jobExamPurchases'),
    where('userId', '==', userId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: JobExamPurchase[] = [];
      snapshot.forEach((d) => {
        list.push({ ...(d.data() as JobExamPurchase), id: d.id });
      });
      list.sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      callback(list);
    },
    (err) => {
      console.warn('Error subscribing to user jobExamPurchases:', err);
      callback([]);
    }
  );
}

export function subscribeAllJobPurchasesAdmin(
  callback: (purchases: JobExamPurchase[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'jobExamPurchases'),
    (snapshot) => {
      const list: JobExamPurchase[] = [];
      snapshot.forEach((d) => {
        list.push({ ...(d.data() as JobExamPurchase), id: d.id });
      });
      list.sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      callback(list);
    },
    (err) => {
      console.warn('Error subscribing to admin jobExamPurchases:', err);
      callback([]);
    }
  );
}

export async function verifyJobCourseAccessOnServer(courseId: string): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser || !courseId) return false;

  try {
    const idToken = await fbUser.getIdToken();
    const res = await fetch('/api/job-exam-batch/verify-course-access', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ courseId }),
    });
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.hasAccess === 'boolean') {
        return data.hasAccess;
      }
    }
  } catch {
    // Fallback to direct Firestore enrollment verification enforced by firestore.rules
  }

  try {
    const enrollSnap = await getDoc(
      doc(db, 'jobExamEnrollments', `${fbUser.uid}_${courseId}`)
    );
    return enrollSnap.exists() && enrollSnap.data()?.status === 'active';
  } catch {
    return false;
  }
}

export async function submitJobExamPurchaseRequest(data: {
  userId: string;
  userName: string;
  userEmail: string;
  course: JobExamCourse;
  paymentMethod: PaymentMethodType;
  transactionId: string;
  senderNumber: string;
  note?: string;
  couponCode?: string;
}): Promise<{ success: boolean; id?: string; error?: string }> {
  try {
    const fbUser = auth.currentUser;
    if (!fbUser || fbUser.uid !== data.userId) {
      return { success: false, error: 'পেমেন্ট সাবমিট করতে পুনরায় লগইন করুন।' };
    }

    const isQrMethod = data.paymentMethod === 'bangla_qr';
    const rawTrx = sanitizeText(data.transactionId).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const cleanTrx =
      isQrMethod && !rawTrx
        ? `BQR-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
        : rawTrx;
    const cleanSender = sanitizeText(data.senderNumber);
    const cleanInputCoupon = sanitizeText(data.couponCode || '').toUpperCase().replace(/\s+/g, '');

    if (!isQrMethod && cleanTrx.length < 3) {
      return { success: false, error: 'সঠিক ট্রানজেকশন আইডি (TrxID) প্রদান করুন।' };
    }
    if (cleanSender.length < (isQrMethod ? 2 : 6)) {
      return {
        success: false,
        error: isQrMethod
          ? 'যে মোবাইল নম্বর অথবা ব্যাংক থেকে টাকা পাঠিয়েছেন তা লিখুন।'
          : 'সঠিক প্রেরক মোবাইল নম্বর প্রদান করুন।',
      };
    }

    const baseFee = Math.max(0, Number(data.course.fee || 0));
    let finalAmount = baseFee;
    let appliedCoupon = '';
    let appliedDiscountPct = 0;

    if (cleanInputCoupon) {
      const check = validateCourseCoupon(data.course, cleanInputCoupon);
      if (!check.valid) {
        return {
          success: false,
          error: 'প্রদত্ত কুপন কোডটি সঠিক নয় বা এই কোর্সের জন্য প্রযোজ্য নয়।',
        };
      }
      finalAmount = check.finalFee;
      appliedCoupon = check.code;
      appliedDiscountPct = check.discountPercent;
    }

    // 1. Check duplicate active enrollment / pending request
    const enrollSnap = await getDoc(
      doc(db, 'jobExamEnrollments', `${data.userId}_${data.course.id}`)
    );
    if (enrollSnap.exists() && enrollSnap.data()?.status === 'active') {
      return {
        success: false,
        error: 'আপনি ইতিমধ্যে এই কোর্সটি কিনেছেন এবং কোর্সটি সক্রিয় রয়েছে।',
      };
    }

    const existingPurchases = await getDocs(
      query(
        collection(db, 'jobExamPurchases'),
        where('userId', '==', data.userId)
      )
    );
    const hasPendingForCourse = existingPurchases.docs.some((d) => {
      const p = d.data() as JobExamPurchase;
      return p.courseId === data.course.id && p.status === 'pending';
    });
    if (hasPendingForCourse) {
      return {
        success: false,
        error: 'এই কোর্সের জন্য আপনার একটি পেমেন্ট রিকোয়েস্ট ইতিমধ্যে যাচাইয়ের অপেক্ষায় রয়েছে।',
      };
    }

    // 2. Check TrxID lock
    const trxLockRef = doc(db, 'jobExamTrxLocks', cleanTrx);
    const trxLockSnap = await getDoc(trxLockRef);
    if (trxLockSnap.exists()) {
      return {
        success: false,
        error: 'এই ট্রানজেকশন আইডিটি (TrxID) ইতিপূর্বে ব্যবহৃত হয়েছে। অনুগ্রহ করে সঠিক TrxID দিন।',
      };
    }

    // 3. Server-side verification check (when Express API is active)
    try {
      const idToken = await fbUser.getIdToken();
      const verifyRes = await fetch('/api/job-exam-batch/verify-purchase-submission', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          courseId: data.course.id,
          transactionId: cleanTrx,
          senderNumber: cleanSender,
          paymentMethod: data.paymentMethod,
          amount: finalAmount,
          couponCode: appliedCoupon,
        }),
      });
      // Only enforce API rejection if the endpoint exists (not 404 on static hosts)
      if (verifyRes.status !== 404) {
        const verifyJson = await verifyRes.json();
        if (!verifyRes.ok || !verifyJson.success) {
          return {
            success: false,
            error: verifyJson?.message || 'পেমেন্ট যাচাইকরণ ব্যর্থ হয়েছে।',
          };
        }
      }
    } catch {
      // Static fallback still protected by firestore.rules checks
    }

    // 4. Write TrxID lock + pending purchase record atomically
    const nowIso = new Date().toISOString();
    const purchaseRef = doc(collection(db, 'jobExamPurchases'));

    const purchaseDoc: JobExamPurchase = {
      id: purchaseRef.id,
      userId: data.userId,
      userName: data.userName || 'শিক্ষার্থী',
      userEmail: data.userEmail || '',
      courseId: data.course.id,
      courseTitle: data.course.title,
      amount: finalAmount,
      originalAmount: baseFee,
      couponCode: appliedCoupon,
      discountPercent: appliedDiscountPct,
      paymentMethod: data.paymentMethod,
      transactionId: cleanTrx,
      senderNumber: cleanSender,
      note: (data.note || '').trim(),
      status: 'pending',
      adminNote: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const batch = writeBatch(db);
    batch.set(trxLockRef, {
      transactionId: cleanTrx,
      createdAt: nowIso,
    });
    batch.set(purchaseRef, purchaseDoc);
    await batch.commit();

    return { success: true, id: purchaseRef.id };
  } catch (err: any) {
    console.error('submitJobExamPurchaseRequest failed:', err);
    return {
      success: false,
      error: err?.message || 'পেমেন্ট সাবমিট করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।',
    };
  }
}

export async function enrollFreeJobCourse(data: {
  userId: string;
  userName: string;
  userEmail: string;
  course: JobExamCourse;
}): Promise<{ success: boolean; enrollment?: JobExamEnrollment; error?: string }> {
  try {
    const fbUser = auth.currentUser;
    if (!fbUser || fbUser.uid !== data.userId) {
      return { success: false, error: 'ভর্তি কনফার্ম করতে পুনরায় লগইন করুন।' };
    }

    const courseSnap = await getDoc(doc(db, 'jobExamCourses', data.course.id));
    if (!courseSnap.exists()) {
      return { success: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।' };
    }
    const courseData = courseSnap.data() as JobExamCourse;
    if (courseData.status !== 'published') {
      return { success: false, error: 'কোর্সটি বর্তমানে প্রকাশিত অবস্থায় নেই।' };
    }
    if (Number(courseData.fee) !== 0) {
      return {
        success: false,
        error: 'এই কোর্সটির নির্দিষ্ট ফি রয়েছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন।',
      };
    }

    const enrollId = `${data.userId}_${data.course.id}`;
    const enrollRef = doc(db, 'jobExamEnrollments', enrollId);
    const existingSnap = await getDoc(enrollRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as JobExamEnrollment;
      if (existingData.status === 'active') {
        return { success: true, enrollment: existingData };
      }
      return {
        success: false,
        error: 'আপনার এনরোলমেন্ট বর্তমানে স্থগিত রয়েছে। এডমিনের সাথে যোগাযোগ করুন।',
      };
    }

    const nowIso = new Date().toISOString();
    const enrollment: JobExamEnrollment = {
      id: enrollId,
      userId: data.userId,
      userName: sanitizeText(data.userName || 'শিক্ষার্থী').slice(0, 120) || 'শিক্ষার্থী',
      userEmail: sanitizeText(data.userEmail || '').slice(0, 160),
      courseId: data.course.id,
      courseTitle: String(courseData.title || data.course.title || '').slice(0, 200),
      purchaseId: `FREE-${data.course.id}`.slice(0, 140),
      amount: 0,
      status: 'active',
      grantedAt: nowIso,
      grantedBy: 'Auto (Free Course)',
    };

    await setDoc(enrollRef, enrollment);
    return { success: true, enrollment };
  } catch (err: any) {
    console.error('enrollFreeJobCourse failed:', err);
    return {
      success: false,
      error: err?.message || 'ভর্তি কনফার্ম করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।',
    };
  }
}

export async function approveJobExamPurchase(
  purchase: JobExamPurchase,
  adminIdentity: string,
  adminNote?: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);

  const purchaseRef = doc(db, 'jobExamPurchases', purchase.id);
  batch.update(purchaseRef, {
    status: 'approved',
    adminNote: adminNote !== undefined ? adminNote.trim() : (purchase.adminNote || ''),
    approvedAt: nowIso,
    approvedBy: adminIdentity || 'Admin',
    updatedAt: nowIso,
  });

  const enrollId = `${purchase.userId}_${purchase.courseId}`;
  const enrollRef = doc(db, 'jobExamEnrollments', enrollId);
  const enrollment: JobExamEnrollment = {
    id: enrollId,
    userId: purchase.userId,
    userName: purchase.userName,
    userEmail: purchase.userEmail,
    courseId: purchase.courseId,
    courseTitle: purchase.courseTitle,
    purchaseId: purchase.id,
    amount: purchase.amount,
    status: 'active',
    grantedAt: nowIso,
    grantedBy: adminIdentity || 'Admin',
  };
  batch.set(enrollRef, enrollment, { merge: true });

  await batch.commit();

  // Non-blocking course purchase confirmation email (only on transition to approved)
  const resolvedNote = adminNote !== undefined ? adminNote.trim() : (purchase.adminNote || '');
  void triggerAutomatedEmailEvent({
    eventKey: 'course_purchase_confirmed',
    referenceType: 'job_exam_purchase',
    referenceId: purchase.id,
    userId: purchase.userId,
    userName: purchase.userName || 'সম্মানিত শিক্ষার্থী',
    userEmail: purchase.userEmail || '',
    variables: {
      userName: purchase.userName || 'সম্মানিত শিক্ষার্থী',
      userEmail: purchase.userEmail || '',
      serviceName: purchase.courseTitle || 'Job Exam কোর্স',
      amount: `৳ ${purchase.amount}`,
      transactionId: purchase.transactionId || '',
      paymentDate: formatCourseEmailDateBn(nowIso),
      adminNote: resolvedNote,
    },
  }).catch((err) => {
    console.warn('Non-blocking course_purchase_confirmed email trigger skipped:', err?.message || err);
  });
}

export async function rejectJobExamPurchase(
  purchase: JobExamPurchase,
  adminIdentity: string,
  adminNote?: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  const resolvedNote = adminNote !== undefined ? adminNote.trim() : (purchase.adminNote || '');
  await updateDoc(doc(db, 'jobExamPurchases', purchase.id), {
    status: 'rejected',
    adminNote: resolvedNote,
    rejectedAt: nowIso,
    rejectedBy: adminIdentity || 'Admin',
    updatedAt: nowIso,
  });

  // Non-blocking course purchase rejection email (only on transition to rejected)
  void triggerAutomatedEmailEvent({
    eventKey: 'payment_rejected',
    referenceType: 'job_exam_purchase',
    referenceId: purchase.id,
    userId: purchase.userId,
    userName: purchase.userName || 'সম্মানিত শিক্ষার্থী',
    userEmail: purchase.userEmail || '',
    variables: {
      userName: purchase.userName || 'সম্মানিত শিক্ষার্থী',
      userEmail: purchase.userEmail || '',
      serviceName: purchase.courseTitle || 'Job Exam কোর্স',
      amount: `৳ ${purchase.amount}`,
      transactionId: purchase.transactionId || '',
      paymentDate: formatCourseEmailDateBn(nowIso),
      adminNote: resolvedNote,
    },
  }).catch((err) => {
    console.warn('Non-blocking course payment_rejected email trigger skipped:', err?.message || err);
  });
}

// ==========================================
// 7. STANDALONE ATTEMPT & NEGATIVE MARKING
// ==========================================

export async function fetchPostSubmitAnswerKeys(
  examId: string
): Promise<Record<string, JobExamAnswerKeyEntry>> {
  const snap = await getDoc(doc(db, 'jobExamAnswerKeys', examId));
  if (!snap.exists()) return {};
  return (snap.data() as JobExamAnswerKeyDoc).answers || {};
}

export async function fetchFirstAttemptForExam(
  userId: string,
  examId: string
): Promise<JobExamAttempt | null> {
  if (!userId || !examId) return null;
  try {
    const snap = await getDoc(doc(db, 'jobExamAttempts', `${userId}_${examId}`));
    if (!snap.exists()) return null;
    return { ...(snap.data() as JobExamAttempt), id: snap.id };
  } catch {
    return null;
  }
}

export function subscribeUserCourseAttempts(
  userId: string,
  courseId: string,
  callback: (attempts: JobExamAttempt[]) => void
): Unsubscribe {
  if (!userId || !courseId) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'jobExamAttempts'),
    where('userId', '==', userId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: JobExamAttempt[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as JobExamAttempt;
        if (data.courseId === courseId && data.status === 'completed') {
          list.push({ ...data, id: d.id });
        }
      });
      list.sort(
        (a, b) =>
          new Date(b.attemptDate || 0).getTime() - new Date(a.attemptDate || 0).getTime()
      );
      callback(list);
    },
    (err) => {
      console.warn('Error subscribing to user jobExamAttempts:', err);
      callback([]);
    }
  );
}

export function subscribeAllJobExamAttemptsAdmin(
  callback: (attempts: JobExamAttempt[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'jobExamAttempts'),
    (snapshot) => {
      const list: JobExamAttempt[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as JobExamAttempt;
        if (data.status === 'completed') {
          list.push({ ...data, id: d.id });
        }
      });
      list.sort(
        (a, b) =>
          new Date(b.attemptDate || 0).getTime() - new Date(a.attemptDate || 0).getTime()
      );
      callback(list);
    },
    (err) => {
      console.warn('Error subscribing to admin jobExamAttempts:', err);
      callback([]);
    }
  );
}

/**
 * Computes score with custom positive & decimal negative marking:
 * - Correct: +marksPerQuestion
 * - Wrong: -negativeMark
 * - Unanswered: 0
 * First locks answers on Firestore (status: 'grading'), which unlocks protected
 * jobExamAnswerKeys/{examId}, then grades and seals the attempt (status: 'completed').
 */
export async function submitAndGradeJobExamAttempt(params: {
  userId: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  exam: JobExamTest;
  questions: JobExamQuestion[];
  userAnswers: Record<string, number>;
  timeSpentSeconds: number;
}): Promise<{
  attempt: JobExamAttempt;
  answersMap: Record<string, JobExamAnswerKeyEntry>;
}> {
  const {
    userId,
    studentName,
    studentEmail,
    courseId,
    exam,
    questions,
    userAnswers,
    timeSpentSeconds,
  } = params;

  const firstAttemptId = `${userId}_${exam.id}`;
  const firstSnap = await getDoc(doc(db, 'jobExamAttempts', firstAttemptId));
  const isFirstAttempt = !firstSnap.exists();
  const attemptId = isFirstAttempt
    ? firstAttemptId
    : `${userId}_${exam.id}_${Date.now()}`;

  const nowIso = new Date().toISOString();
  const marksPerQ = Math.max(0.1, Number(exam.marksPerQuestion || 1));
  const negPerWrong = Math.max(0, Number(exam.negativeMark ?? 0));
  const totalQ = questions.length;
  const totalPossibleMarks = Number((totalQ * marksPerQ).toFixed(2));

  // Sanitize userAnswers map so every key/value is clean integer index
  const cleanUserAnswers: Record<string, number> = {};
  for (const q of questions) {
    const val = userAnswers[q.id];
    if (typeof val === 'number' && [0, 1, 2, 3].includes(val)) {
      cleanUserAnswers[q.id] = val;
    }
  }

  const initialAttempt: JobExamAttempt = {
    id: attemptId,
    userId,
    studentName: studentName || 'শিক্ষার্থী',
    studentEmail: studentEmail || '',
    courseId,
    examId: exam.id,
    examTitle: exam.title,
    attemptDate: nowIso,
    totalQuestions: totalQ,
    correctAnswers: 0,
    wrongAnswers: 0,
    unansweredQuestions: totalQ,
    marksPerQuestion: marksPerQ,
    negativeMarkPerWrong: negPerWrong,
    positiveMarks: 0,
    negativeMarks: 0,
    finalScore: 0,
    totalPossibleMarks,
    timeSpentSeconds: Math.max(0, Math.round(timeSpentSeconds)),
    userAnswers: cleanUserAnswers,
    status: 'grading',
    isFirstAttempt,
  };

  // Step 1: Write locked attempt doc to unlock jobExamAnswerKeys/{examId}
  const attemptRef = doc(db, 'jobExamAttempts', attemptId);
  await setDoc(attemptRef, initialAttempt);

  // Step 2: Fetch protected answer keys now permitted by Firestore Rules
  const answersMap = await fetchPostSubmitAnswerKeys(exam.id);

  // Step 3: Calculate exact positive, negative, and final score
  let correctAnswers = 0;
  let wrongAnswers = 0;
  let unansweredQuestions = 0;

  for (const q of questions) {
    const selected = cleanUserAnswers[q.id];
    if (selected === undefined) {
      unansweredQuestions++;
    } else {
      const key = answersMap[q.id];
      if (key && selected === Number(key.correctAnswer)) {
        correctAnswers++;
      } else {
        wrongAnswers++;
      }
    }
  }

  const positiveMarks = Number((correctAnswers * marksPerQ).toFixed(2));
  const negativeMarks = Number((wrongAnswers * negPerWrong).toFixed(2));
  const finalScore = Number((positiveMarks - negativeMarks).toFixed(2));

  const completedAttempt: JobExamAttempt = {
    ...initialAttempt,
    correctAnswers,
    wrongAnswers,
    unansweredQuestions,
    positiveMarks,
    negativeMarks,
    finalScore,
    status: 'completed',
  };

  // Step 4: Seal final graded attempt in Firestore
  await updateDoc(attemptRef, {
    correctAnswers,
    wrongAnswers,
    unansweredQuestions,
    positiveMarks,
    negativeMarks,
    finalScore,
    status: 'completed',
  });

  return { attempt: completedAttempt, answersMap };
}
