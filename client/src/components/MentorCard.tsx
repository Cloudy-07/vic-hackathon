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
}

export const MentorCard: React.FC<MentorCardProps> = ({
  mentor,
  to,
  ctaLabel = 'Xem hồ sơ & AI Twin',
}) => {
  const majorInfo = MAJORS[mentor.majorCode];
  const target = to || `/mentors/${mentor.id}`;
  const visibleSkills = (mentor.skills || []).slice(0, 2);
  const extraSkills = Math.max(0, (mentor.skills || []).length - 2);
  const photoUrl = getUserAvatar(mentor);

  return (
    <TiltCard className="h-full min-w-0 flex flex-col overflow-hidden rounded-3xl border border-[#d2e4de] bg-white">
      {/* Portrait Photo Header (Uniform 224px height, top-focused framing) */}
      <Link to={target} className="relative block h-56 w-full shrink-0 overflow-hidden bg-[#eaf4f1]">
        <img
          src={photoUrl}
          alt={mentor.fullName}
          loading="lazy"
          className="h-full w-full object-cover object-[50%_16%] transition-transform duration-500 ease-out group-hover:scale-105"
        />
        {/* Subtle contrast vignette for badges */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#062819]/50 via-transparent to-black/15" />

        {/* Top-left Verified Pill */}
        <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1 rounded-full bg-[#FF69B4] px-2.5 py-1 text-[11px] font-bold text-white shadow-md">
          <CheckCircle2 className="h-3 w-3" />
          Đã xác thực
        </span>

        {/* Top-right Live Status */}
        {mentor.isOnline ? (
          <span className="absolute right-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#063b22]/80 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md border border-white/15">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            SOS Online
          </span>
        ) : (
          <span className="absolute right-3.5 top-3.5 inline-flex items-center gap-1 rounded-full bg-[#063b22]/75 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-md border border-white/15">
            <Bot className="h-3 w-3 text-[#FF69B4]" />
            AI Twin
          </span>
        )}

        {/* Bottom-right Rating Pill */}
        <span className="absolute bottom-3 right-3.5 inline-flex items-center gap-1 rounded-full bg-[#0A5C36] px-2.5 py-1 text-xs font-extrabold text-white shadow-lg border-2 border-white">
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
              className="block truncate text-base font-extrabold text-[#08211b] group-hover:text-[#0A5C36] transition"
            >
              {mentor.fullName}
            </Link>
            <p className="mt-0.5 truncate text-xs font-medium text-[#4e6b63]">
              <span className="font-mono font-semibold text-[#0A5C36]">{mentor.studentId}</span> ·{' '}
              {majorInfo?.shortName || mentor.majorCode}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <div className="flex items-center justify-end gap-0.5 text-amber-400">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="h-3 w-3 fill-amber-400 text-amber-400" />
              ))}
            </div>
            <p className="mt-0.5 text-[10px] font-medium text-[#708c84]">{mentor.ratingCount || 1} đánh giá</p>
          </div>
        </div>

        {/* Concise 1-line Headline */}
        <p className="mt-2 truncate text-xs text-[#4e6b63]">{mentor.headline || mentor.bio}</p>

        {/* Balanced 3-Column Metrics Strip */}
        <div className="mt-3.5 grid grid-cols-3 rounded-2xl bg-[#edf4f1] py-2 px-2 text-center text-[11px] font-bold text-[#08211b]">
          <span className="inline-flex items-center justify-center gap-1">
            <GraduationCap className="h-3.5 w-3.5 text-[#0A5C36]" />
            {mentor.cohort}
          </span>
          <span className="inline-flex items-center justify-center gap-1 border-x border-[#d2e4de]">
            <Bot className="h-3.5 w-3.5 text-[#0A5C36]" />
            {mentor.sessionsCompleted || 0} buổi
          </span>
          <span className="inline-flex items-center justify-center gap-1">
            <Zap className="h-3.5 w-3.5 text-[#FF69B4]" />
            {mentor.sosResolved || 0} SOS
          </span>
        </div>

        {/* Single-Row Locked Skill Pills (Prevents height mismatch across grid) */}
        <div className="mt-3.5 flex h-7 items-center gap-1.5 overflow-hidden">
          {visibleSkills.map((skill) => (
            <span
              key={skill}
              className="truncate max-w-[122px] rounded-lg bg-[#eaf4f1] px-2.5 py-1 text-[11px] font-semibold text-[#0A5C36] border border-[#d2e4de]/80"
            >
              {skill}
            </span>
          ))}
          {extraSkills > 0 && (
            <span className="shrink-0 rounded-lg bg-[#fff0f7] px-2 py-1 text-[11px] font-bold text-[#d1247a] border border-blossom-200">
              +{extraSkills}
            </span>
          )}
        </div>

        {/* Pinned Bottom CTA */}
        <div className="mt-auto pt-4">
          <Link
            to={target}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0A5C36] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#063B22] transition"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </TiltCard>
  );
};
