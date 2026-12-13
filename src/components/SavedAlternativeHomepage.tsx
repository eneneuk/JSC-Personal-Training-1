import React from 'react';
import { User } from 'firebase/auth';
import { ChevronRight, Flag, Target } from 'lucide-react';
import { ForumPost, MemberGoal, OfferCategory } from '../types';
import { HeroStudioVisual } from './EditorialIllustrations';
import { BusinessSocialLinksBar } from './ClientGoalsQuestionnaireModal';
import { PT_GOAL_OPTIONS } from './GeneralPtHomePage';

export interface SavedAlternativeHomepageProps {
  currentUser: User | null;
  forumPosts: ForumPost[];
  onOpenGoalsQuestionnaire: () => void;
  onNavigateToMealPhotoAiPage: () => void;
  onOpenParkrunPopup: () => void;
  onOpenWhatsAppModal: () => void;
  onSignOut: () => void;
  onSelectGoalPathway: (goal: {
    title: string;
    recommendedProgram: string;
    mappedGoal: MemberGoal;
    mappedCategory: OfferCategory;
  }) => void;
  onScrollToDiary: () => void;
}

/**
 * Saved Alternative Homepage component (archived for instant reinstatement when needed).
 * Set ENABLE_SAVED_ALTERNATIVE_HOMEPAGE = true in src/App.tsx to re-enable in the UI.
 */
export const SavedAlternativeHomepage: React.FC<SavedAlternativeHomepageProps> = ({
  currentUser,
  forumPosts,
  onOpenGoalsQuestionnaire,
  onNavigateToMealPhotoAiPage,
  onOpenParkrunPopup,
  onOpenWhatsAppModal,
  onSignOut,
  onSelectGoalPathway,
  onScrollToDiary,
}) => {
  return (
    <section
      id="training-offers"
      className="max-w-7xl mx-auto px-4 sm:px-6 pt-7 sm:pt-10 pb-10 sm:pb-14 border-b border-slate-200"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        {/* Left Column: Core Proposition */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
              <span>Strength Training</span>
              <span aria-hidden="true">·</span>
              <span>Weight Loss &amp; Nutrition Groups</span>
              <span aria-hidden="true">·</span>
              <span>Duo Sessions</span>
              <span aria-hidden="true">·</span>
              <span>Running Clubs</span>
            </div>

            <h1
              className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-900 uppercase leading-[1.06]"
              style={{ textWrap: 'balance' }}
            >
              Personal Training Built Around Mates You Refuse To Let Down.
            </h1>

            <p className="text-sm sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Most people quit 1-on-1 training once they learn the movements. At{' '}
              <strong className="font-semibold text-slate-900">
                JSC PT &amp; Performance
              </strong>
              , everyone I coach knows each other. Search and message fellow members directly,
              organize informal meetups in the club forum, earn achievement badges on your
              profile, and highlight your workouts and meals.
            </p>
          </div>

          {/* Primary CTA & Member Status Bar */}
          <div className="pt-2 space-y-4">
            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onOpenGoalsQuestionnaire}
                className="animate-discreet-pulse px-5 py-3 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-2 text-center sm:whitespace-nowrap"
              >
                <Target className="w-4 h-4 shrink-0" />
                <span>What are Your Goals</span>
              </button>
              <a
                href="#diary"
                className="px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors text-center sm:whitespace-nowrap"
              >
                Explore Diary &amp; Group Book
              </a>
              <button
                type="button"
                onClick={onNavigateToMealPhotoAiPage}
                className="px-5 py-3 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors text-center sm:whitespace-nowrap cursor-pointer"
              >
                Photograph Your Meal (AI Sugar, Salt &amp; Macro Scanner)
              </button>
              <a
                href="#social-badges"
                className="px-5 py-3 text-sm font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors text-center sm:whitespace-nowrap"
              >
                Badges &amp; Social Highlights
              </a>
              <button
                onClick={onOpenParkrunPopup}
                className="px-4 py-3 text-sm font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 text-center sm:whitespace-nowrap"
              >
                <Flag className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Free Saturday Irchester parkrun Sign-Up</span>
              </button>
              <button
                type="button"
                onClick={onOpenWhatsAppModal}
                className="px-5 py-3 text-sm font-semibold text-white bg-[#25D366] hover:bg-[#1da851] rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-2 text-center sm:whitespace-nowrap shadow-xs"
              >
                <svg
                  className="w-4 h-4 fill-current shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824zm-3.423-14.416c-6.627 0-12 5.373-12 12 0 2.125.556 4.119 1.529 5.849l-1.529 5.584 5.715-1.499c1.679.898 3.595 1.409 5.629 1.409 6.627 0 12-5.373 12-12s-5.373-12-12.344-11.343z" />
                </svg>
                <span>Join our WhatsApp Group</span>
              </button>
              {currentUser && (
                <button
                  onClick={onSignOut}
                  className="px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors text-center cursor-pointer"
                >
                  Sign Out
                </button>
              )}
            </div>

            {/* Attributable Testimonial (Claim-to-Proof Adjacency) */}
            <div className="pt-4 border-t border-slate-200 text-sm text-slate-600">
              <p className="italic text-slate-800">
                &ldquo;I originally booked 6 strength sessions just to learn barbell form. Fourteen
                months later I&apos;m still here 3x a week—because Sam, Priya, and I message in
                the app, organize Sunday recovery runs on the forum, and chase our next
                Deadlift PB badges together.&rdquo;
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                Liam Henderson · Member Since 2025 · 10-Session Iron Regular &amp; +42.5kg Squat PB
              </p>
            </div>

            {/* Official Business Social Media Links */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
              <span className="text-xs font-semibold text-slate-600">
                Official Collett PT Business Channels:
              </span>
              <BusinessSocialLinksBar variant="compact" />
            </div>
          </div>
        </div>

        {/* Right Column: Studio Visual + Direct Coaching Pathways */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-slate-50 border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-900">
            <HeroStudioVisual />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-mono uppercase tracking-wider font-semibold text-slate-800">
                Direct Coaching Pathways
              </span>
              <span>Click a goal to match your plan</span>
            </div>

            <div className="space-y-2">
              {PT_GOAL_OPTIONS.slice(0, 4).map((goal) => (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => onSelectGoalPathway(goal)}
                  className="w-full text-left p-3 rounded-lg bg-white border border-slate-200 hover:border-slate-900 transition-colors flex items-center justify-between gap-3 group cursor-pointer"
                >
                  <div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-rose-700 transition-colors">
                      {goal.title}
                    </p>
                    <p className="text-[11px] text-slate-500 line-clamp-1">{goal.subtitle}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>Already a Collett PT client?</span>
            <button
              type="button"
              onClick={onScrollToDiary}
              className="font-semibold text-rose-700 hover:underline cursor-pointer"
            >
              Open Live Booking Diary →
            </button>
          </div>
        </div>
      </div>

      {/* Full-Width 4-Column Quantitative Proof & Quick-Jump Strip */}
      <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div>
          <div className="text-xs text-slate-500">01. Strength &amp; Barbell Club</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            Up to 8 Mates / Squad
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Progressive strength cycles with shared platform spotting.
          </p>
        </div>
        <div>
          <div className="text-xs text-slate-500">02. Duo Partner Sessions</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            2-Person Shared PT
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Search for a partner and book together via Direct Messaging.
          </p>
        </div>
        <div>
          <div className="text-xs text-slate-500">03. Community Forum &amp; Meetups</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {forumPosts.length} Active Threads
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Member-led park runs, coffee catch-ups, and macro prep swaps.
          </p>
        </div>
        <div>
          <div className="text-xs text-slate-500">04. Badges &amp; Social Feed</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            8 Milestone Badges
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Earn profile badges for PBs, attendance streaks, and challenges.
          </p>
        </div>
      </div>
    </section>
  );
};
