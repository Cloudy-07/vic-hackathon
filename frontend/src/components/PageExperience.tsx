import React, { RefObject, useEffect, useRef } from 'react';
import { ArrowUp, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const MAIN_REVEAL_TARGETS =
  'section, article, form, .card-3d, .elevate-3d, div[class*="rounded-3xl"][class*="bg-white"], div[class*="rounded-3xl"][class*="bg-primary-800"]';
const REVEAL_CANDIDATES = `[data-scroll-reveal], ${MAIN_REVEAL_TARGETS}`;

interface PageScrollEffectsProps {
  rootRef: RefObject<HTMLDivElement | null>;
  topOffset?: number;
}

export const PageScrollEffects: React.FC<PageScrollEffectsProps> = ({ rootRef, topOffset = 68 }) => {
  const progressRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const bar = progressRef.current;
    const root = rootRef.current;
    if (!bar || !root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let frame = 0;
    const updateProgress = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
        bar.style.transform = `scaleX(${progress})`;
      });
    };

    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);
    const sizeObserver = 'ResizeObserver' in window ? new ResizeObserver(updateProgress) : null;
    sizeObserver?.observe(root);

    return () => {
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
      sizeObserver?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [rootRef]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const target = entry.target as HTMLElement;
          target.dataset.scrollRevealed = 'true';
          observer.unobserve(target);
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );

    const shouldReveal = (element: HTMLElement) => {
      if (element.matches('[data-scroll-reveal]')) return true;
      return Boolean(element.closest('main')) && element.matches(MAIN_REVEAL_TARGETS);
    };

    const observe = (element: HTMLElement) => {
      if (!shouldReveal(element) || element.dataset.scrollRevealed === 'true') return;
      element.dataset.scrollReveal = 'true';
      observer.observe(element);
    };

    const scan = (node: HTMLElement) => {
      observe(node);
      node.querySelectorAll<HTMLElement>(REVEAL_CANDIDATES).forEach(observe);
    };

    const revealFocusedTarget = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return;
      const target = event.target.closest<HTMLElement>('[data-scroll-reveal]');
      if (!target) return;
      target.dataset.scrollRevealed = 'true';
      observer.unobserve(target);
    };

    root.dataset.scrollEffectsReady = 'true';
    scan(root);
    root.addEventListener('focusin', revealFocusedTarget);

    const contentObserver = new MutationObserver((records) => {
      records.forEach(({ addedNodes, removedNodes }) => {
        addedNodes.forEach((node) => {
          if (node instanceof HTMLElement) scan(node);
        });
        removedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.matches('[data-scroll-reveal]')) observer.unobserve(node);
          node.querySelectorAll<HTMLElement>('[data-scroll-reveal]').forEach((target) => observer.unobserve(target));
        });
      });
    });
    contentObserver.observe(root, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      contentObserver.disconnect();
      root.removeEventListener('focusin', revealFocusedTarget);
      delete root.dataset.scrollEffectsReady;
    };
  }, [rootRef]);

  return (
    <div
      aria-hidden="true"
      className="page-scroll-progress pointer-events-none fixed inset-x-0 z-[60] h-0.5 bg-primary-800/10"
      style={{ top: topOffset }}
    >
      <span ref={progressRef} className="block h-full origin-left scale-x-0 bg-accent-400" />
    </div>
  );
};

export const SiteFooter: React.FC<{ onSynapseOpen?: () => void }> = ({ onSynapseOpen }) => {
  const { user } = useAuth();
  const homePath = user?.role === 'ADMIN' ? '/admin' : '/';
  const homeLabel = user?.role === 'ADMIN' ? 'Vào Admin Portal' : 'Vào không gian học';

  return (
    <footer className="site-footer relative z-10 bg-primary-900 text-white">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.3fr_0.8fr_1fr]">
        <div data-scroll-reveal className="max-w-sm">
          <Link to="/welcome" aria-label="Unimentor - Trang chủ" className="inline-flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
              <Sparkles className="h-5 w-5 text-accent-400" />
            </span>
            <span className="text-lg font-extrabold tracking-tight">
              Uni<span className="text-accent-400">mentor</span>
            </span>
          </Link>
          <p className="mt-4 text-sm leading-relaxed text-inverse-secondary">
            Kết nối sinh viên với Mentor phù hợp qua AI Twin, tư vấn 1–1 và hỗ trợ SOS khi cần.
          </p>
        </div>

        <nav data-scroll-reveal aria-label="Khám phá Unimentor">
          <h2 className="text-sm font-extrabold text-white">Khám phá</h2>
          <ul className="mt-4 space-y-3 text-sm text-inverse-secondary">
            <li><Link to="/welcome#problems" className="transition hover:text-accent-400">Tính năng</Link></li>
            <li><Link to="/welcome#mentors" className="transition hover:text-accent-400">Đội ngũ Mentor</Link></li>
            <li><Link to="/welcome#process" className="transition hover:text-accent-400">Quy trình hoạt động</Link></li>
            <li><Link to="/welcome#faq" className="transition hover:text-accent-400">Câu hỏi thường gặp</Link></li>
          </ul>
        </nav>

        <div data-scroll-reveal>
          <h2 className="text-sm font-extrabold text-white">Bắt đầu</h2>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-inverse-secondary">
            {user ? 'Mở không gian làm việc của bạn.' : 'Tạo tài khoản để kết nối với cộng đồng Mentor.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Link
              to={user ? homePath : '/login'}
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent-400 px-4 py-2.5 text-sm font-extrabold text-primary-900 transition hover:bg-accent-300"
            >
              {user ? homeLabel : 'Đăng nhập'}
            </Link>
            {!user && (
              <Link
                to="/register"
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/25 px-4 py-2.5 text-sm font-bold text-white transition hover:border-white/50 hover:bg-white/10"
              >
                Đăng ký
              </Link>
            )}
            {onSynapseOpen && (
              <button
                type="button"
                onClick={onSynapseOpen}
                className="min-h-11 rounded-lg px-3 py-2.5 text-sm font-semibold text-inverse-secondary transition hover:text-accent-400"
              >
                SynapseOne
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div data-scroll-reveal className="mx-auto flex max-w-[1200px] flex-col gap-3 px-4 py-5 text-xs text-inverse-secondary sm:px-6 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} Unimentor · Nền tảng cố vấn học tập cho sinh viên</p>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
            className="inline-flex min-h-11 items-center gap-1 self-start font-bold transition hover:text-accent-400 md:self-auto"
          >
            Lên đầu trang <ArrowUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </footer>
  );
};
