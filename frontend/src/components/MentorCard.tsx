import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bot, CheckCircle2, GraduationCap, Star, Zap } from 'lucide-react';
import { getUserAvatar } from '../lib/media';
import { MAJORS, PublicUser } from '../types';
import { TiltCard } from './TiltCard';

interface MentorCardProps {
  mentor: PublicUser;
  to?: string;
  ctaLabel?: string;
  linkTabIndex?: number;
}

export const MentorCard: React.FC<MentorCardProps> = ({
  mentor,
  to,
  ctaLabel = 'Xem hồ sơ & AI Twin',
  linkTabIndex,
}) => {
  const majorInfo = MAJORS[mentor.majorCode];
  const target = to || `/mentors/${mentor.id}`;
  const visibleSkills = (mentor.skills || []).slice(0, 2);
  const extraSkills = Math.max(0, (mentor.skills || []).length - 2);
  const photoUrl = getUserAvatar(mentor);

  return (
    <TiltCard className="h-full min-w-0 flex flex-col overflow-hidden rounded-3xl border border-stroke bg-white">
      {/* Portrait Photo Header (Uniform 224px height, top-focused framing) */}
      <Link to={target} tabIndex={linkTabIndex} className="relative block h-56 w-full shrink-0 overflow-hidden bg-primary-50">
        <img
          src={photoUrl}
          alt={mentor.fullName}
          loading="lazy"
          className="h-full w-full object-cover object-[50%_16%] transition-transform duration-500 ease-out group-hover:scale-105"
        />
        {/* Top-left Verified Pill */}
        <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-bold text-success-ink shadow-sm">
          <CheckCircle2 className="h-3 w-3" />
          Đã xác thực
        </span>

        {/* Top-right Live Status */}
        {mentor.isOnline ? (
          <span className="absolute right-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-[10px] font-bold text-success-ink shadow-sm">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            SOS Online
          </span>
        ) : (
          <span className="absolute right-3.5 top-3.5 inline-flex items-center gap-1 rounded-full bg-primary-700/75 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-md border border-white/15">
            <Bot className="h-3 w-3 text-accent-400" />
            AI Twin
          </span>
        )}

        {/* Bottom-right Rating Pill */}
        <span className="absolute bottom-3 right-3.5 inline-flex items-center gap-1 rounded-full bg-primary-800 px-2.5 py-1 text-xs font-extrabold text-white shadow-lg border-2 border-white">
          <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
          {(mentor.ratingAvg || 5).toFixed(1)}
        </span>
      </Link>

      {/* Uniform Flex Body */}
      <div className="flex flex-1 flex-col p-5">
        {/* Identity + Review Count (Locked height) */}
        <div className="flex items-start justify-between gap-2 min-h-[44px]">
          <div className="min-w-0">
            <Link
              to={target}
              tabIndex={linkTabIndex}
              className="block truncate text-base font-extrabold text-ink group-hover:text-primary-800 transition"
            >
              {mentor.fullName}
            </Link>
            <p className="mt-0.5 truncate text-xs font-medium text-secondary">
              <span className="font-mono font-semibold text-primary-800">{mentor.studentId}</span> ·{' '}
              {majorInfo?.shortName || mentor.majorCode}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <div className="flex items-center justify-end gap-0.5 text-amber-400">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="h-3 w-3 fill-amber-400 text-amber-400" />
              ))}
            </div>
            <p className="mt-0.5 text-[10px] font-medium text-muted">{mentor.ratingCount || 1} đánh giá</p>
          </div>
        </div>

        {/* Concise 1-line Headline */}
        <p className="mt-2 truncate text-xs text-secondary">{mentor.headline || mentor.bio}</p>

        {/* Balanced 3-Column Metrics Strip */}
        <div className="mt-3.5 grid grid-cols-3 rounded-2xl bg-subtle py-2 px-2 text-center text-[11px] font-bold text-ink">
          <span className="inline-flex items-center justify-center gap-1">
            <GraduationCap className="h-3.5 w-3.5 text-primary-800" />
            {mentor.cohort}
          </span>
          <span className="inline-flex items-center justify-center gap-1 border-x border-stroke">
            <Bot className="h-3.5 w-3.5 text-primary-800" />
            {mentor.sessionsCompleted || 0} buổi
          </span>
          <span className="inline-flex items-center justify-center gap-1">
            <Zap className="h-3.5 w-3.5 text-accent-700" />
            {mentor.sosResolved || 0} SOS
          </span>
        </div>

        {/* Single-Row Locked Skill Pills (Prevents height mismatch across grid) */}
        <div className="mt-3.5 flex h-7 items-center gap-1.5 overflow-hidden">
          {visibleSkills.map((skill) => (
            <span
              key={skill}
              className="truncate max-w-[122px] rounded-md bg-accent-100 px-2.5 py-1 text-[11px] font-semibold text-accent-800"
            >
              {skill}
            </span>
          ))}
          {extraSkills > 0 && (
            <span className="shrink-0 rounded-lg bg-accent-50 px-2 py-1 text-[11px] font-bold text-accent-700 border border-accent-200">
              +{extraSkills}
            </span>
          )}
        </div>

        {/* Pinned Bottom CTA */}
        <div className="mt-auto pt-4">
          <Link
            to={target}
            tabIndex={linkTabIndex}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary-800 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-primary-600 transition"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </TiltCard>
  );
};
