/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Question {
  id: string;
  text: string;
  options: string[]; // Exactly 4 options
  correctAnswer: number; // 0 to 3 index
  explanation?: string;
  subject: string;
  category?: string;
  questionNumber?: number;
}

export interface Exam {
  id: string;
  examId?: string;
  title: string;
  description?: string;
  subject: 'বাংলা সাহিত্য' | 'ইংরেজি' | 'গণিত' | 'বাংলাদেশ বিষয়াবলি -GK' | 'আন্তর্জাতিক বিষয়াবলি-GK' | 'ICT' | 'বিজ্ঞান' | 'বাংলা ব্যাকরণ' | 'নৈতিকতা মূল্যবোধ ও সুশাসন' | 'ভূগোল' | 'BCS' | 'Bank' | '11th - 20th Grade Job' | 'NTRCA - নিবন্ধন' | 'Primary' | 'Nurse 10th Grade (BPSC)' | string;
  durationMinutes: number;
  totalQuestions: number;
  totalMarks: number;
  questions: Question[];
  status: 'live' | 'upcoming' | 'archive' | 'archived' | string;
  startTime?: string; // For upcoming exams
  startDate?: string; // Start date field for upcoming exams
  examDateTime?: string; // Standard exam datetime
  examDate?: string; // Standard exam date
  archiveTime?: string; // For auto-archiving
  archiveDateTime?: string; // Standard archive timestamp
  dateCreated: string;
  isPremium?: boolean; // True if the exam is premium
  isPublished?: boolean;
  createdBy?: string;
  liveOrder?: number; // Custom display priority/order in live section (1 = highest)
  sortOrder?: number; // General sorting order
  isPinned?: boolean; // If pinned to the top of live section
  liveAt?: string; // Timestamp when transitioned or made live
  updatedAt?: any;
}

export interface SubjectStats {
  subject: string;
  examsCount: number;
  questionsCount: number;
  iconName: string;
  colorClass: string;
}

export interface ExamResult {
  id: string;
  examId: string;
  examTitle: string;
  subject: string;
  userId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentAvatar?: string;
  studentPhotoURL?: string;
  score: number;
  totalMarks: number;
  percentage: number;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  skippedAnswers: number;
  unansweredQuestions: number;
  submittedAt: string;
  dateTaken: string;
  timeSpentSeconds: number;
  subjectPerformance: {
    [subject: string]: {
      correct: number;
      total: number;
    };
  };
  questions?: Question[];
  userAnswers?: Record<string, number>;
  isFirstAttempt?: boolean;
  attemptNumber?: number;
  isLiveExam?: boolean;
  accuracy?: number;
  examDate?: string;
  examType?: string;
}

export interface MeritLeaderboardEntry {
  rank: number;
  studentId: string;
  name: string;
  avatar?: string;
  meritPercentage: number;
  eligibleLiveExamsCount: number;
  totalObtainedMarks: number;
  totalFullMarks: number;
  averageAccuracy: number;
  averageWrongAnswers: number;
  totalWrongAnswers: number;
  isCurrentUser: boolean;
  firstAttemptExams?: Array<{
    examId: string;
    examTitle: string;
    obtainedMarks: number;
    fullMarks: number;
    percentage: number;
    submittedAt: string;
  }>;
}

export interface UserProfile {
  id: string;
  uid: string;
  name: string;
  fullName: string;
  displayName?: string;
  email: string;
  phone?: string;
  photoURL?: string;
  avatar?: string;
  role: 'student' | 'admin';
  accountStatus: 'active' | 'blocked';
  createdAt: string;
  lastLogin: string;
  studentId?: string;
  institution?: string;
  batch?: string;
  registrationDate?: string;
  joinedDate?: string;
  earnedCertificates?: Certificate[];
  isPremium?: boolean;
  isPremiumDate?: string;
  isPremiumExpiryDate?: string;
  inPremiumDate?: string;
  inPremiumExpiryDate?: string;
  referralCode?: string;
  referralCount?: number;
  referredBy?: string;
  referredAt?: string;
}

export interface ReferralRecord {
  id: string;
  referrerId: string;
  referrerCode: string;
  referredUserId: string;
  referredUserName: string;
  referredUserEmail: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  gateway: 'bkash' | 'nagad' | 'rocket' | 'card' | string;
  transactionId: string;
  amount: number;
  paymentStatus: 'completed' | 'pending' | 'failed';
  createdAt: string;
}

export interface Certificate {
  id: string;
  examTitle: string;
  issueDate: string;
  score: number;
  credentialId: string;
}

export interface Review {
  id: string;
  name: string;
  role: string;
  avatar: string;
  rating: number;
  text: string;
}

export interface MinistryBankQuestion {
  id: string;
  text: string;
  options: string[];
  correctAnswer: number;
  explanation?: string;
  subject?: string;
}

export interface MinistryQuestionBank {
  id: string;
  ministryName: string; // e.g. "অর্থ মন্ত্রণালয়" or "জনপ্রশাসন মন্ত্রণালয়"
  title: string; // e.g. "সহকারী পরিচালক নিয়োগ প্রশ্ন ব্যাংক ২০২৫"
  totalQuestions: number;
  durationMinutes?: number;
  questions: MinistryBankQuestion[];
  dateCreated: string;
  examHeldDate?: string; // পরীক্ষা অনুষ্ঠিত তারিখ
  isPublished?: boolean;
  isPremium?: boolean;
}

export interface LeaderboardUser {
  rank: number;
  name: string;
  avatar: string;
  score: number;
  examsTaken: number;
  streak: number;
}

export interface UpcomingExamSettings {
  id?: string;
  title: string;
  description?: string;
  examId?: string;
  examDate?: string;
  startDate?: string;
  startTime?: string;
  archiveTime?: string;
  duration?: number;
  durationMinutes?: number;
  isPublished?: boolean;
  subject?: string;
  totalQuestions?: number;
  totalMarks?: number;
  isPremium?: boolean;
  updatedBy?: string;
  updatedAt?: string | any;
  lastUpdated?: string;
  items?: UpcomingExamSettings[];
}

export interface UpcomingExamDoc {
  examId: string;
  title: string;
  description?: string;
  examDateTime?: string;
  startDate?: string;
  startTime?: string;
  archiveDateTime?: string;
  archiveTime?: string;
  examDate?: string;
  archiveDate?: string;
  examType: 'free' | 'premium' | string;
  status: 'upcoming' | 'live' | 'archive' | 'completed' | string;
  isPublished: boolean;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
  duration?: number;
  durationMinutes?: number;
  subject?: string;
  totalQuestions?: number;
  totalMarks?: number;
  questions?: Question[];
  liveAt?: string;
  liveOrder?: number;
  sortOrder?: number;
}

export interface ExamContentDoc {
  examId: string;
  title: string;
  description?: string;
  examType?: string;
  duration: number;
  totalMarks: number;
  totalQuestions: number;
  status: string;
  createdAt?: any;
  updatedAt?: any;
  createdBy?: string;
}

export interface ExamQuestionDoc {
  questionId: string;
  questionNumber?: number;
  question?: string;
  questionText?: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: string;
  explanation?: string;
  marks: number;
  subject?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type StudyMaterialCategory =
  | 'Syllabus'
  | 'Previous Questions'
  | 'Notes'
  | 'Suggestion'
  | 'Job Preparation'
  | 'Admission Preparation'
  | 'Other'
  | string;

export type StudyMaterialAccessType = 'free' | 'premium';
export type StudyMaterialStatus = 'published' | 'draft' | 'hidden';

export interface StudyMaterial {
  id: string;
  title: string;
  slug?: string;
  description?: string;
  category: StudyMaterialCategory;
  driveUrl: string;
  driveFileId: string;
  accessType: StudyMaterialAccessType; // 'free' | 'premium'
  status: StudyMaterialStatus; // 'published' | 'draft' | 'hidden'
  displayOrder?: number;
  thumbnailUrl?: string;
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface MaterialAccessRecord {
  id: string;
  userId: string;
  materialId: string;
  materialTitle: string;
  category?: string;
  accessType: StudyMaterialAccessType;
  accessedAt: string;
  driveUrl?: string;
  driveFileId?: string;
}

// ==========================================
// DAILY PRACTICE TYPES
// ==========================================

export interface DailyPracticeSession {
  id: string;
  userId: string;
  dateKey: string; // e.g. "2026-09-14"
  questionIds: string[];
  questions?: Question[];
  totalQuestions: number;
  completed: boolean;
  score?: number;
  correctAnswers?: number;
  wrongAnswers?: number;
  timeSpentSeconds?: number;
  answers?: Record<string, number>;
  createdAt: string;
  completedAt?: string;
}

// ==========================================
// WRONG QUESTION TYPES
// ==========================================

export interface WrongQuestionRecord {
  questionId: string;
  userId: string;
  questionText: string;
  subject: string;
  options: string[];
  correctAnswer: number;
  explanation?: string;
  addedAt: string;
  wrongCount: number;
  lastWrongAt: string;
  status: 'unmastered' | 'mastered';
  lastPracticedAt?: string;
  lastResult?: 'correct' | 'wrong';
}

// ==========================================
// MANUAL MOBILE BANKING PAYMENT SYSTEM TYPES
// ==========================================

export type PaymentMethodType = 'bkash' | 'nagad' | 'upay' | 'rocket' | 'bangla_qr';

export interface PaymentMethodConfig {
  id: PaymentMethodType;
  name: string;
  nameBn: string;
  enabled: boolean;
  accountNumber: string;
  accountName: string;
  accountType?: string; // 'Personal (Send Money)' | 'Merchant' | 'Agent'
  instruction: string;
  brandColor: string;
  qrImageUrl?: string;
}

export interface PaymentPlan {
  id: string;
  title: string;
  duration: string;
  durationDays: number;
  price: number;
  priceFormatted: string;
  originalPrice?: number;
  originalPriceFormatted?: string;
  description: string;
  badge?: string | null;
  popular?: boolean;
  features: string[];
}

export interface PaymentRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  paymentMethod: PaymentMethodType;
  amount: number;
  packageId: string;
  packageTitle: string;
  packageDurationDays?: number;
  transactionId: string;
  senderNumber: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
}

export interface BannerNoticeSettings {
  enabled: boolean;
  badgeText: string; // e.g. '📢 বিশেষ বিজ্ঞপ্তি'
  text: string; // The scrolling announcement text
  linkUrl?: string; // Optional target link
  speed?: 'slow' | 'normal' | 'fast';
  updatedAt?: string;
}

export interface BroadcastNotification {
  id?: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  sentBy?: string;
  recipientCount?: number;
  createdAt: string;
}

// ==========================================
// JOB EXAMINATION RESULTS (চাকরি পরীক্ষার ফলাফল)
// ==========================================
export interface JobExamResult {
  id: string;
  slug?: string;
  examTitle: string;
  examDate: string; // e.g. '2026-10-25'
  rollNumbers: string[]; // List of qualified roll numbers
  totalQualified: number;
  status: 'published' | 'unpublished';
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  createdBy?: string;
  notes?: string;
  postName?: string; // পদের নাম (Designation / Post Name)
}

export interface JobExamResultSummary {
  id: string;
  slug?: string;
  examTitle: string;
  examDate: string;
  totalQualified: number;
  status: 'published' | 'unpublished';
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  notes?: string;
  postName?: string; // পদের নাম (Designation / Post Name)
}

export interface JobResultCheckResponse {
  success: boolean;
  qualified: boolean;
  examTitle: string;
  examDate: string;
  searchedRoll: string;
  message?: string;
}

// ==========================================
// ARTICLES / আর্টিকেল সিস্টেম
// ==========================================
export interface Article {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  content: string; // Markdown / Rich formatted text
  bannerImage?: string;
  category?: string;
  tags?: string[];
  status: 'draft' | 'published';
  authorId: string;
  authorName: string;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
  readingTimeMinutes?: number;
  viewsCount?: number;
}

// ==========================================
// JOB EXAM BATCH MANAGEMENT SYSTEM TYPES
// ==========================================

export interface JobExamMarksDistributionItem {
  subject: string;
  marks: string | number;
  syllabusTopics?: string;
}

export interface JobExamCourse {
  id: string;
  title: string;
  slug?: string;
  fee: number;
  bannerUrl: string;
  description: string;
  totalExamsCount: number;
  targetPosts: string[];
  marksDistribution: JobExamMarksDistributionItem[];
  couponCode?: string;
  couponDiscountPercent?: number;
  status: 'draft' | 'published';
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface JobExamTest {
  id: string;
  courseId: string;
  title: string;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMark: number;
  totalQuestions: number;
  totalMarks: number;
  status: 'draft' | 'published';
  order?: number;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface JobExamQuestion {
  id: string;
  courseId: string;
  examId: string;
  questionText: string;
  subject: string;
  options: [string, string, string, string];
  questionNumber: number;
  createdAt: string;
  updatedAt?: string;
}

export interface JobExamQuestionWithKey extends JobExamQuestion {
  correctAnswer: number; // 0 to 3 index (admin edit / post-submission review only)
  explanation?: string;
}

export interface JobExamAnswerKeyEntry {
  correctAnswer: number;
  explanation?: string;
}

export interface JobExamAnswerKeyDoc {
  examId: string;
  courseId: string;
  answers: Record<string, JobExamAnswerKeyEntry>;
  updatedAt: string;
}

export interface JobExamPurchase {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  courseId: string;
  courseTitle: string;
  amount: number;
  originalAmount?: number;
  couponCode?: string;
  discountPercent?: number;
  paymentMethod: PaymentMethodType;
  transactionId: string;
  senderNumber: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
}

export interface JobExamEnrollment {
  id: string; // `${userId}_${courseId}`
  userId: string;
  userName: string;
  userEmail: string;
  courseId: string;
  courseTitle: string;
  purchaseId: string;
  amount: number;
  status: 'active' | 'revoked';
  grantedAt: string;
  grantedBy: string;
}

export interface JobExamAttempt {
  id: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  examId: string;
  examTitle: string;
  attemptDate: string;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  unansweredQuestions: number;
  marksPerQuestion: number;
  negativeMarkPerWrong: number;
  positiveMarks: number;
  negativeMarks: number;
  finalScore: number;
  totalPossibleMarks: number;
  timeSpentSeconds: number;
  userAnswers: Record<string, number>;
  status: 'grading' | 'completed';
  isFirstAttempt: boolean;
}

export type WelcomePopupImageSize = 'square' | 'landscape' | 'portrait';

export interface PlatformSettings {
  maintenanceMode: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  siteName: string;
  siteTagline: string;
  siteLogoUrl?: string;
  defaultTheme: 'light' | 'dark';
  seoTitle: string;
  seoDescription: string;
  whatsappUrl: string;
  telegramUrl: string;
  facebookUrl: string;
  youtubeUrl: string;
  supportEmail: string;
  helplinePhone: string;
  officeAddress: string;
  welcomePopupEnabled?: boolean;
  welcomePopupBadge?: string;
  welcomePopupTitle?: string;
  welcomePopupMessage?: string;
  welcomePopupImageUrl?: string;
  welcomePopupImageSize?: WelcomePopupImageSize;
  welcomePopupCtaText?: string;
  welcomePopupCtaLink?: string;
  updatedAt?: string;
  updatedBy?: string;
}

// ==========================================
// AUTOMATED EMAIL NOTIFICATION SYSTEM TYPES
// ==========================================

export type EmailEventKey =
  | 'payment_approved'
  | 'payment_rejected'
  | 'course_purchase_confirmed'
  | 'premium_activated'
  | 'important_announcement'
  | 'custom';

export type EmailLogStatus = 'sent' | 'failed' | 'pending';

export type EmailReferenceType =
  | 'payment_request'
  | 'job_exam_purchase'
  | 'announcement'
  | 'test'
  | 'manual_resend'
  | 'manual_compose'
  | 'bulk_email';

export interface EmailTemplate {
  id: string;
  name: string;
  eventKey: EmailEventKey | string;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  description?: string;
  isActive: boolean;
  isDefault?: boolean;
  availableVariables?: string[];
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface EmailLog {
  id: string;
  eventKey: string;
  idempotencyKey: string;
  userId?: string;
  userName: string;
  userEmail: string;
  subject: string;
  emailType: string;
  templateId?: string;
  templateName?: string;
  referenceType: EmailReferenceType | string;
  referenceId?: string;
  status: EmailLogStatus;
  providerMessageId?: string;
  failureReason?: string;
  isManualResend?: boolean;
  originalLogId?: string;
  renderedHtml?: string;
  variablesSnapshot?: Record<string, string>;
  triggeredBy?: string;
  sentAt?: string;
  createdAt: string;
}

export interface EmailEventRecord {
  id: string;
  eventKey: string;
  referenceType: EmailReferenceType | string;
  referenceId: string;
  status: 'processing' | 'sent' | 'failed';
  providerMessageId?: string;
  lastError?: string;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
}

export interface EmailConfig {
  enabled: boolean;
  senderName: string;
  senderEmail: string;
  replyToEmail?: string;
  websiteName: string;
  websiteUrl: string;
  updatedAt?: string;
  updatedBy?: string;
}

