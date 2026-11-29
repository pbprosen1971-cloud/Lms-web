/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { JobExamCourse } from '../types';
import { subscribePublishedJobCourses } from '../services/jobExamBatchService';
import { toBengaliDigits } from '../lib/dateUtils';

interface OngoingCourseBannerCarouselProps {
  onSelectCourse: (courseSlug: string) => void;
}

const SLIDE_HOLD_MS = 3000;
const SLIDE_TRANSITION_MS = 700;

export default function OngoingCourseBannerCarousel({
  onSelectCourse,
}: OngoingCourseBannerCarouselProps) {
  const [courses, setCourses] = useState<JobExamCourse[]>([]);
  const [step, setStep] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    const unsub = subscribePublishedJobCourses((list) => {
      const withBanners = list.filter(
        (c) => c.status === 'published' && Boolean((c.bannerUrl || '').trim())
      );
      setCourses(withBanners);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (courses.length < 2 || isHovered) return;

    const timer = window.setTimeout(() => {
      setStep((prev) => prev + 1);
    }, SLIDE_HOLD_MS + SLIDE_TRANSITION_MS);

    return () => window.clearTimeout(timer);
  }, [step, courses.length, isHovered]);

  if (courses.length === 0) {
    return null;
  }

  const getCourseSlug = (course: JobExamCourse): string =>
    course.slug && course.slug.trim() ? course.slug.trim() : course.id;

  const slots = courses.length === 1 ? [0] : [-2, -1, 0, 1, 2];
  const n = courses.length;

  return (
    <section
      aria-label="চলমান Exam কোর্স সমুহ"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-1 space-y-4"
    >
      <div className="text-center">
        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          চলমান Exam কোর্স সমুহ
        </h2>
      </div>

      <div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="relative w-full overflow-hidden h-[175px] sm:h-[215px] md:h-[245px] select-none"
      >
        {slots.map((rel) => {
          const vIdx = step + rel;
          const courseIdx = ((vIdx % n) + n) % n;
          const course = courses[courseIdx];
          const isCenter = rel === 0;
          const isAdjacent = Math.abs(rel) === 1;

          const translateX = `calc(-50% + ${rel * 96}%)`;
          const scale = isCenter ? 1 : isAdjacent ? 0.82 : 0.7;
          const opacity = isCenter ? 1 : isAdjacent ? 0.45 : 0;

          return (
            <button
              key={vIdx}
              type="button"
              onClick={() => onSelectCourse(getCourseSlug(course))}
              aria-label={course.title}
              tabIndex={isCenter || isAdjacent ? 0 : -1}
              style={{
                left: '50%',
                top: '50%',
                transform: `translate3d(${translateX}, -50%, 0) scale(${scale})`,
                opacity,
                zIndex: isCenter ? 20 : isAdjacent ? 10 : 1,
                transitionProperty: 'transform, opacity, box-shadow',
                transitionDuration: `${SLIDE_TRANSITION_MS}ms`,
                transitionTimingFunction: 'cubic-bezier(0.42, 0, 1, 1)',
              }}
              className={`absolute w-[70%] max-w-[330px] sm:w-[360px] sm:max-w-none md:w-[410px] aspect-video rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border cursor-pointer ${
                isCenter
                  ? 'border-emerald-400/70 dark:border-emerald-500/60 shadow-lg'
                  : isAdjacent
                  ? 'border-slate-200/80 dark:border-slate-700/70 shadow-sm'
                  : 'border-transparent pointer-events-none'
              }`}
            >
              <img
                src={course.bannerUrl}
                alt={course.title}
                loading="lazy"
                draggable={false}
                className="w-full h-full object-contain"
              />
              <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-950/80 backdrop-blur-xs text-white border border-white/15 text-[11px] font-extrabold tabular-nums shadow-xs pointer-events-none">
                ৳{toBengaliDigits(Number(course.fee ?? 0))}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
