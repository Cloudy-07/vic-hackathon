import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PublicUser } from '../types';
import { MentorCard } from './MentorCard';

const CARD_SIZE = 'min-w-0 shrink-0 basis-[86%] sm:basis-[calc((100%-1.5rem)/2)] lg:basis-[calc((100%-3rem)/3)]';
const SCROLL_SPEED = 24;
const MANUAL_PAUSE_MS = 1200;

export function FeaturedMentors({ mentors, signedIn }: { mentors: PublicUser[]; signedIn: boolean }) {
  const railRef = useRef<HTMLDivElement>(null);
  const firstCardRef = useRef<HTMLLIElement>(null);
  const nextCopyRef = useRef<HTMLLIElement>(null);
  const cycleRef = useRef(0);
  const resumeAt = useRef(0);
  const [canLoop, setCanLoop] = useState(false);
  const [visible, setVisible] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touching, setTouching] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useLayoutEffect(() => {
    const rail = railRef.current;
    const first = firstCardRef.current;
    const next = nextCopyRef.current;
    if (!rail || !first || !next) {
      cycleRef.current = 0;
      setCanLoop(false);
      return;
    }

    const measure = () => {
      const previous = cycleRef.current;
      const width = next.offsetWidth ? next.offsetLeft - first.offsetLeft : 0;
      if (width !== previous) {
        const position = previous ? (rail.scrollLeft % previous) / previous : 0;
        cycleRef.current = width;
        rail.scrollLeft = width ? width * (1 + position) : 0;
      }
      setCanLoop(width > 0);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    observer.observe(first);
    return () => observer.disconnect();
  }, [mentors.length]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(rail);
    return () => observer.disconnect();
  }, [canLoop]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail || !canLoop) return;

    const handleScroll = () => {
      const now = performance.now();
      if (now < resumeAt.current) resumeAt.current = now + MANUAL_PAUSE_MS;

      // Keep a keyboard-focused card visible while Tab moves through the real list.
      const active = document.activeElement;
      if (active !== rail && rail.contains(active) && active?.matches(':focus-visible')) return;

      const cycle = cycleRef.current;
      const position = rail.scrollLeft;
      const end = rail.scrollWidth - rail.clientWidth;
      const buffer = Math.min(rail.clientWidth / 2, cycle / 4);
      if (position < buffer) rail.scrollLeft = position + cycle;
      else if (position > end - buffer) rail.scrollLeft = position - cycle;
    };

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      resumeAt.current = performance.now() + MANUAL_PAUSE_MS;
      // Keep horizontal trackpad gestures (including their momentum) native.
      if (event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || !event.cancelable) return;

      event.preventDefault();
      const scale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? rail.clientWidth
        : 1;
      rail.scrollLeft += event.deltaY * scale;
    };

    rail.addEventListener('scroll', handleScroll, { passive: true });
    rail.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      rail.removeEventListener('scroll', handleScroll);
      rail.removeEventListener('wheel', handleWheel);
    };
  }, [canLoop]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail || !canLoop || !visible || hovered || focused || touching || paused || reducedMotion) return;

    let frame = 0;
    let previous = performance.now();
    let remainder = 0;
    const scroll = (now: number) => {
      if (now >= resumeAt.current && !document.hidden) {
        remainder += Math.min(now - previous, 50) * SCROLL_SPEED / 1000;
        const pixels = Math.floor(remainder);
        if (pixels > 0) {
          rail.scrollLeft += pixels;
          remainder -= pixels;
        }
      }
      previous = now;
      frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [canLoop, visible, hovered, focused, touching, paused, reducedMotion]);

  const copies = mentors.length > 1 ? [-1, 0, 1] : [0];
  const copyVisibility = mentors.length === 2 ? 'sm:hidden' : mentors.length === 3 ? 'lg:hidden' : '';
  const toggleLabel = paused ? 'Tiếp tục tự cuộn Mentor' : 'Dừng tự cuộn Mentor';

  function releaseTouch() {
    resumeAt.current = performance.now() + MANUAL_PAUSE_MS;
    setTouching(false);
  }

  return (
    <section id="mentors" data-scroll-reveal className="relative z-10 scroll-mt-[72px] border-y border-stroke bg-surface py-16 px-4 sm:px-6">
      <div className="mx-auto max-w-[1200px]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center rounded-full bg-accent-100 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-accent-700">
              Đội ngũ cố vấn
            </span>
            <h2 id="featured-mentors-title" className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-ink">Mentor tiêu biểu</h2>
            <p className="mt-1 text-xs sm:text-sm text-secondary">
              Hồ sơ đã xác thực, sẵn sàng hỗ trợ qua AI Twin 24/7 và lịch hẹn 1–1.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {canLoop && !reducedMotion && (
              <button
                type="button"
                aria-label={toggleLabel}
                title={toggleLabel}
                onClick={() => setPaused((value) => !value)}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-stroke-strong text-primary-800 transition hover:bg-primary-50"
              >
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
            )}
            <Link
              to={signedIn ? '/' : '/login'}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-primary-800 bg-white px-4 py-2.5 text-xs font-bold text-primary-800 hover:bg-primary-800 hover:text-white transition"
            >
              Xem tất cả Mentor <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div
          ref={railRef}
          role="region"
          aria-labelledby="featured-mentors-title"
          tabIndex={canLoop ? 0 : undefined}
          onPointerEnter={(event) => {
            if (event.pointerType === 'mouse') setHovered(true);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') setHovered(false);
          }}
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
          }}
          onTouchStart={() => setTouching(true)}
          onTouchEnd={releaseTouch}
          onTouchCancel={releaseTouch}
          className="mt-6 min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-contain py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <ul className="relative flex gap-6">
            {mentors.length === 0 ? (
              [1, 2, 3].map((id) => (
                <li key={id} aria-hidden="true" className={`h-96 rounded-3xl border border-stroke bg-white motion-safe:animate-pulse ${CARD_SIZE}`} />
              ))
            ) : (
              copies.flatMap((copy) => mentors.map((mentor, index) => (
                <li
                  key={`${copy}:${mentor.id}`}
                  ref={index === 0 ? (copy === 0 ? firstCardRef : copy === 1 ? nextCopyRef : undefined) : undefined}
                  aria-hidden={copy !== 0 || undefined}
                  className={`${CARD_SIZE} ${copy !== 0 ? copyVisibility : ''}`}
                >
                  <MentorCard
                    mentor={mentor}
                    to={signedIn ? `/mentors/${mentor.id}` : '/login'}
                    ctaLabel={signedIn ? 'Xem hồ sơ & AI Twin' : 'Đăng nhập để kết nối'}
                    linkTabIndex={copy !== 0 ? -1 : undefined}
                  />
                </li>
              )))
            )}
          </ul>
        </div>
      </div>
    </section>
  );
}
