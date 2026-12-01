/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { JobExamCourse } from '../types';
import { subscribePublishedJobCourses } from '../services/jobExamBatchService';
import { toBengaliDigits } from '../lib/dateUtils';

interface OngoingCourseBannerCarouselProps {
  onSelectCourse: (courseSlug: string) => void;
}

const SLIDE_HOLD_MS = 3000;
const SLIDE_TRANSITION_MS = 700;
const SWIPE_TRIGGER_RATIO = 0.2;
const SWIPE_VELOCITY_THRESHOLD = 0.28; // px per ms

export default function OngoingCourseBannerCarousel({
  onSelectCourse,
}: OngoingCourseBannerCarouselProps) {
  const [courses, setCourses] = useState<JobExamCourse[]>([]);
  const [step, setStep] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [stepPx, setStepPx] = useState(320);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const axisLockRef = useRef<'x' | 'y' | null>(null);
  const didDragRef = useRef(false);
  const latestDragPxRef = useRef(0);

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
    if (courses.length < 2 || isHovered || isDragging) return;

    const timer = window.setTimeout(() => {
      setStep((prev) => prev + 1);
    }, SLIDE_HOLD_MS + SLIDE_TRANSITION_MS);

    return () => window.clearTimeout(timer);
  }, [step, courses.length, isHovered, isDragging]);

  const measureCardStepPx = (): number => {
    const width = trackRef.current?.clientWidth || 360;
    const cardWidth =
      width >= 768
        ? 410
        : width >= 640
        ? 360
        : Math.min(330, Math.max(200, width * 0.7));
    return Math.max(180, cardWidth * 0.96);
  };

  const clampDragOffset = (rawDx: number, maxStep: number): number => {
    const limit = maxStep * 1.05;
    if (rawDx > limit) return limit;
    if (rawDx < -limit) return -limit;
    return rawDx;
  };

  const beginDrag = (clientX: number, clientY: number) => {
    if (courses.length < 2) return;
    setStepPx(measureCardStepPx());
    dragStartRef.current = { x: clientX, y: clientY, time: Date.now() };
    axisLockRef.current = null;
    latestDragPxRef.current = 0;
  };

  const moveDrag = (clientX: number, clientY: number) => {
    if (!dragStartRef.current || courses.length < 2) return;
    const dx = clientX - dragStartRef.current.x;
    const dy = clientY - dragStartRef.current.y;

    if (!axisLockRef.current) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        axisLockRef.current = 'y';
        return;
      }
      axisLockRef.current = 'x';
      didDragRef.current = true;
      setIsDragging(true);
    }

    if (axisLockRef.current !== 'x') return;

    const currentStepPx = measureCardStepPx();
    const clamped = clampDragOffset(dx, currentStepPx);
    latestDragPxRef.current = clamped;
    setDragOffsetPx(clamped);
  };

  const endDrag = () => {
    if (!dragStartRef.current) return;
    const startTime = dragStartRef.current.time;
    const dx = latestDragPxRef.current;
    const wasHorizontal = axisLockRef.current === 'x';

    dragStartRef.current = null;
    axisLockRef.current = null;
    latestDragPxRef.current = 0;
    setIsDragging(false);
    setDragOffsetPx(0);

    if (wasHorizontal && courses.length >= 2) {
      const elapsed = Math.max(1, Date.now() - startTime);
      const velocity = dx / elapsed;
      const distanceThreshold = stepPx * SWIPE_TRIGGER_RATIO;

      if (dx <= -distanceThreshold || (dx < -16 && velocity <= -SWIPE_VELOCITY_THRESHOLD)) {
        setStep((prev) => prev + 1);
      } else if (dx >= distanceThreshold || (dx > 16 && velocity >= SWIPE_VELOCITY_THRESHOLD)) {
        setStep((prev) => prev - 1);
      }

      window.setTimeout(() => {
        didDragRef.current = false;
      }, 80);
    } else {
      didDragRef.current = false;
    }
  };

  const moveDragRef = useRef(moveDrag);
  const endDragRef = useRef(endDrag);
  moveDragRef.current = moveDrag;
  endDragRef.current = endDrag;

  // Mouse drag support for desktop / pointer devices
  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      if (dragStartRef.current) {
        moveDragRef.current(e.clientX, e.clientY);
      }
    };
    const handleWindowMouseUp = () => {
      if (dragStartRef.current) {
        endDragRef.current();
      }
    };
    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, []);

  if (courses.length === 0) {
    return null;
  }

  const getCourseSlug = (course: JobExamCourse): string =>
    course.slug && course.slug.trim() ? course.slug.trim() : course.id;

  const slots = courses.length === 1 ? [0] : [-2, -1, 0, 1, 2];
  const n = courses.length;
  const dragProgress = isDragging && stepPx > 0 ? dragOffsetPx / stepPx : 0;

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
        ref={trackRef}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onTouchStart={(e) => {
          if (e.touches.length === 1) {
            beginDrag(e.touches[0].clientX, e.touches[0].clientY);
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 1) {
            moveDrag(e.touches[0].clientX, e.touches[0].clientY);
          }
        }}
        onTouchEnd={endDrag}
        onTouchCancel={endDrag}
        onMouseDown={(e) => {
          if (e.button === 0) {
            beginDrag(e.clientX, e.clientY);
          }
        }}
        style={{ touchAction: 'pan-y' }}
        className={`relative w-full overflow-hidden h-[175px] sm:h-[215px] md:h-[245px] select-none ${
          courses.length >= 2 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
      >
        {slots.map((rel) => {
          const vIdx = step + rel;
          const courseIdx = ((vIdx % n) + n) % n;
          const course = courses[courseIdx];

          const effectiveRel = rel + dragProgress;
          const absEff = Math.abs(effectiveRel);

          const isCenter = Math.round(effectiveRel) === 0;
          const isAdjacent = Math.abs(rel) === 1;

          const translateX = `calc(-50% + ${rel * 96}% + ${dragOffsetPx}px)`;
          const scale =
            absEff <= 1
              ? 1 - 0.18 * absEff
              : absEff <= 2
              ? 0.82 - 0.12 * (absEff - 1)
              : 0.7;
          const opacity =
            absEff <= 1
              ? 1 - 0.55 * absEff
              : absEff <= 2
              ? 0.45 * (1 - (absEff - 1))
              : 0;

          return (
            <button
              key={vIdx}
              type="button"
              onClick={() => {
                if (!didDragRef.current) {
                  onSelectCourse(getCourseSlug(course));
                }
              }}
              aria-label={course.title}
              tabIndex={rel === 0 || isAdjacent ? 0 : -1}
              style={{
                left: '50%',
                top: '50%',
                transform: `translate3d(${translateX}, -50%, 0) scale(${scale})`,
                opacity,
                zIndex: isCenter ? 20 : absEff <= 1.5 ? 10 : 1,
                transitionProperty: 'transform, opacity, box-shadow',
                transitionDuration: isDragging ? '0ms' : `${SLIDE_TRANSITION_MS}ms`,
                transitionTimingFunction: 'cubic-bezier(0.42, 0, 1, 1)',
              }}
              className={`absolute w-[70%] max-w-[330px] sm:w-[360px] sm:max-w-none md:w-[410px] aspect-video rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border ${
                courses.length >= 2 ? (isDragging ? 'cursor-grabbing' : 'cursor-pointer') : 'cursor-pointer'
              } ${
                isCenter
                  ? 'border-emerald-400/70 dark:border-emerald-500/60 shadow-lg'
                  : absEff <= 1.5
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
