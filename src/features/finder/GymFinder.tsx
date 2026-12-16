import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { amenities, bestForOptions } from '@/features/gyms/data';
import type { Gym } from '@/features/gyms/types';
import { formatPrice, type Coordinates } from '@/features/gyms/utils';
import { completeAnswers, emptyAnswers, getFinderQuestions, type SingleQuestionId } from './questions';
import { recommendGyms, type Extra, type FinderAnswers, type MatchReason } from './recommend';

type GymFinderProps = {
  gyms: Gym[];
  /** Null while unknown or when the visitor did not share a location. */
  userLocation: Coordinates | null;
  onBrowseAll: () => void;
};

type Stage = 'intro' | number | 'results';

const tileClass = 'finder-tile flex min-h-16 w-full items-center gap-3 border-2 px-4 py-3 text-left text-base font-semibold transition-colors duration-150 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';

function tagLabel(tag: string, language: 'bs' | 'en'): string {
  return amenities[tag as keyof typeof amenities]?.label[language]
    ?? bestForOptions[tag as keyof typeof bestForOptions]?.label[language]
    ?? tag;
}

export function GymFinder({ gyms, userLocation, onBrowseAll }: GymFinderProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language.startsWith('bs') ? 'bs' : 'en';
  const [stage, setStage] = useState<Stage>('intro');
  const [answers, setAnswers] = useState<Partial<FinderAnswers>>(emptyAnswers);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const questions = getFinderQuestions(userLocation !== null);
  const question = typeof stage === 'number' ? questions[stage] : undefined;

  const matches = useMemo(
    () => (stage === 'results' ? recommendGyms(gyms, completeAnswers(answers), answers.distance === 'near' ? userLocation : null) : []),
    [answers, gyms, stage, userLocation],
  );

  useEffect(() => {
    if (stage !== 'intro') headingRef.current?.focus();
  }, [stage]);

  const goNext = (from: number) => setStage(from + 1 < questions.length ? from + 1 : 'results');
  const restart = () => {
    setAnswers(emptyAnswers);
    setStage(0);
  };

  const chooseSingle = (id: SingleQuestionId, value: string, index: number) => {
    setAnswers((current) => ({ ...current, [id]: value }));
    goNext(index);
  };

  const toggleExtra = (value: Extra) => {
    setAnswers((current) => {
      const selected = current.extras ?? [];
      return { ...current, extras: selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value] };
    });
  };

  const reasonText = (reason: MatchReason): string => {
    switch (reason.kind) {
      case 'tag': return tagLabel(reason.tag, language);
      case 'level': return t(`finder.reason.${reason.level}`);
      case 'budget': return t('finder.reason.budget', { price: formatPrice(reason.price) });
      case 'distance': return t('finder.reason.distance', { distance: reason.km.toFixed(1) });
      case 'recommended': return t('finder.reason.recommended');
    }
  };

  if (gyms.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="finder-title" className="finder mb-8 border-2 border-[var(--ink)] bg-[var(--paper)]">
      {stage === 'intro' ? (
        <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--accent-deep)]">{t('finder.kicker')}</p>
            <h2 id="finder-title" className="mt-2 text-2xl font-semibold text-[var(--ink)] sm:text-3xl">{t('finder.introTitle')}</h2>
            <p className="mt-2 text-[var(--muted)]">{t('finder.introText', { count: questions.length })}</p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            <button type="button" onClick={() => setStage(0)} className="min-h-12 bg-[var(--accent-deep)] px-6 text-base font-semibold text-[var(--paper)] hover:bg-[var(--ink)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]">
              {t('finder.start')}
            </button>
            <button type="button" onClick={onBrowseAll} className="min-h-11 px-2 text-sm text-[var(--muted)] underline underline-offset-4">
              {t('finder.skip')}
            </button>
          </div>
        </div>
      ) : null}

      {question && typeof stage === 'number' ? (
        <div className="p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4">
            <button type="button" onClick={() => setStage(stage === 0 ? 'intro' : stage - 1)} className="min-h-11 px-2 text-sm font-semibold text-[var(--ink)] underline underline-offset-4">
              ← {t('finder.back')}
            </button>
            <p className="text-sm text-[var(--muted)]">{t('finder.progress', { current: stage + 1, total: questions.length })}</p>
          </div>
          <div className="mt-3 h-2 bg-[var(--muted-light)]" aria-hidden="true">
            <div className="h-2 bg-[var(--accent)] transition-[width] duration-300" style={{ width: `${((stage + 1) / questions.length) * 100}%` }} />
          </div>
          <div key={question.id} className="finder-step mt-6">
            <h2 id="finder-title" ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-[var(--ink)] outline-none sm:text-3xl">
              {t(`finder.questions.${question.id}.title`)}
            </h2>
            {'multiple' in question ? <p className="mt-1 text-sm text-[var(--muted)]">{t('finder.pickAny')}</p> : null}
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {question.options.map((option) => {
                const selected = 'multiple' in question
                  ? (answers.extras ?? []).includes(option.value as Extra)
                  : answers[question.id as SingleQuestionId] === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => ('multiple' in question
                      ? toggleExtra(option.value as Extra)
                      : chooseSingle(question.id as SingleQuestionId, option.value, stage))}
                    className={`${tileClass} ${selected ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]' : 'border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] hover:border-[var(--ink)]'}`}
                  >
                    <span aria-hidden="true" className="text-2xl">{option.icon}</span>
                    <span>{t(`finder.questions.${question.id}.${option.value}`)}</span>
                  </button>
                );
              })}
            </div>
            {'multiple' in question ? (
              <button type="button" onClick={() => goNext(stage)} className="mt-6 min-h-12 w-full bg-[var(--accent-deep)] px-6 text-base font-semibold text-[var(--paper)] hover:bg-[var(--ink)] sm:w-auto">
                {(answers.extras ?? []).length > 0 ? t('finder.showMatches') : t('finder.noExtras')}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {stage === 'results' ? (
        <div className="finder-step p-6 sm:p-8">
          <h2 id="finder-title" ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-[var(--ink)] outline-none sm:text-3xl">
            {t('finder.resultsTitle')}
          </h2>
          {matches.some((match) => !match.withinBudget && match.priceKnown) ? (
            <p className="mt-2 border-l-4 border-[var(--accent)] pl-3 text-sm text-[var(--muted)]">{t('finder.overBudgetNote')}</p>
          ) : null}
          <ol className="mt-5 grid gap-4 lg:grid-cols-3">
            {matches.map((match, index) => (
              <li key={match.gym.slug} className="flex flex-col border-2 border-[var(--line)] bg-[var(--panel)] p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-3xl font-semibold text-[var(--accent-deep)]">#{index + 1}</span>
                  <span className="bg-[var(--ink)] px-2 py-1 text-sm font-semibold text-[var(--paper)]">{t('finder.matchPercent', { percent: match.percent })}</span>
                </div>
                <h3 className="mt-3 text-xl font-semibold text-[var(--ink)]">{match.gym.name}</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">{match.gym.address}</p>
                {match.reasons.length > 0 ? (
                  <ul className="mt-4 flex flex-wrap gap-2" aria-label={t('finder.whyLabel')}>
                    {match.reasons.map((reason) => (
                      <li key={`${reason.kind}-${'tag' in reason ? reason.tag : ''}`} className="border border-[var(--line)] bg-[var(--paper)] px-2 py-1 text-xs font-semibold text-[var(--ink)]">
                        ✓ {reasonText(reason)}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {!match.withinBudget ? <p className="mt-3 text-xs text-[var(--accent-deep)]">{match.priceKnown ? t('finder.overBudget') : t('gym.priceNotListed')}</p> : null}
                <div className="mt-auto pt-5">
                  <Link to={`/gyms/${match.gym.slug}`} className="inline-flex min-h-11 w-full items-center justify-center bg-[var(--ink)] px-4 text-sm font-semibold text-[var(--paper)] hover:bg-[var(--accent-deep)]">
                    {t('finder.viewGym')}
                  </Link>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={restart} className="min-h-11 border-2 border-[var(--ink)] px-4 text-sm font-semibold text-[var(--ink)]">
              {t('finder.restart')}
            </button>
            <button type="button" onClick={onBrowseAll} className="min-h-11 px-4 text-sm font-semibold text-[var(--ink)] underline underline-offset-4">
              {t('finder.browseAll')}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
