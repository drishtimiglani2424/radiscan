import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  X,
  ExternalLink,
  AlertTriangle,
  RotateCcw,
  BookOpen,
  ShieldCheck,
  ArrowRight,
  Loader2,
  Info,
} from 'lucide-react';
import { MEDICAL_CASES } from '../data/cases';
import { searchWikipedia, WIKIPEDIA_PAGE_LIMIT } from '../services/wikipedia';

const DEBOUNCE_MS = 400;

const SUGGESTED_QUERIES = [
  'Colles fracture',
  'Scaphoid fracture',
  'Pneumothorax',
  'Tibial plateau fracture',
  'Osteomyelitis',
  'Bankart lesion',
];

function matchesLocalCase(caseItem, rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const searchableParts = [
    caseItem.title,
    caseItem.shortTitle,
    caseItem.category,
    caseItem.difficulty,
    caseItem.modality,
    caseItem.projection,
    caseItem.description,
    caseItem.impression,
    caseItem.clinicalHistory,
    caseItem.classification?.system,
    caseItem.classification?.type,
    ...(caseItem.findings || []),
    ...(caseItem.teachingPoints || []),
    ...(caseItem.anatomicalRegions || []).flatMap((r) => [r.name, r.latinName]),
  ];

  return searchableParts.some(
    (part) => typeof part === 'string' && part.toLowerCase().includes(q)
  );
}

function ReferenceSkeletonGrid({ count = 4 }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading Wikipedia reference results"
      className="grid grid-cols-1 md:grid-cols-2 gap-6"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-[#0F172A] border border-[#1E293B] p-5 sm:p-6 flex flex-col justify-between gap-4 animate-pulse"
        >
          <div className="flex gap-4">
            <div className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 bg-[#162035] border border-[#25334D]" />
            <div className="flex-1 space-y-2.5">
              <div className="h-3 w-24 bg-[#162035]" />
              <div className="h-6 w-4/5 bg-[#162035]" />
              <div className="h-3.5 w-full bg-[#131B2E]" />
              <div className="h-3.5 w-11/12 bg-[#131B2E]" />
              <div className="h-3.5 w-3/4 bg-[#131B2E]" />
            </div>
          </div>
          <div className="pt-4 border-t border-[#1E293B] flex items-center justify-between">
            <div className="h-3 w-28 bg-[#131B2E]" />
            <div className="h-9 w-48 bg-[#162035] border border-[#25334D]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function WikipediaResultCard({ item }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showThumbnail = Boolean(item.thumbnail?.source) && !imgFailed;

  return (
    <article className="bg-[#0F172A] border border-[#1E293B] hover:border-[#60A5FA]/70 transition-colors p-5 sm:p-6 flex flex-col justify-between gap-5">
      <div className="flex flex-col sm:flex-row gap-4">
        {showThumbnail && (
          <div className="w-full sm:w-28 h-44 sm:h-28 shrink-0 bg-[#06080E] border border-[#25334D] overflow-hidden">
            <img
              src={item.thumbnail.source}
              alt={item.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[2px] text-[#60A5FA] mb-1.5">
            <span>WIKIPEDIA REFERENCE</span>
            {item.description && (
              <>
                <span className="text-[#475569]">•</span>
                <span className="text-[#94A3B8] truncate normal-case tracking-normal">
                  {item.description}
                </span>
              </>
            )}
          </div>

          <h3 className="text-xl font-bold text-white font-syne leading-snug mb-2 break-words">
            {item.title}
          </h3>

          <p className="text-xs sm:text-sm text-[#94A3B8] font-sans leading-relaxed line-clamp-4">
            {item.extract}
          </p>
        </div>
      </div>

      <div className="pt-4 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#64748B]">
          General Reference • Uncurated
        </span>

        <a
          href={item.articleUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#162035] hover:bg-[#60A5FA] text-[#60A5FA] hover:text-[#090D16] border border-[#25334D] hover:border-[#60A5FA] text-xs font-mono font-bold uppercase tracking-wider transition-colors"
        >
          <span>Read full article on Wikipedia</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
      </div>
    </article>
  );
}

export const SearchPanel = ({ onSelectCase, onNavigate }) => {
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const [wikiResults, setWikiResults] = useState([]);
  const [totalHits, setTotalHits] = useState(0);
  const [nextOffset, setNextOffset] = useState(null);
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'success' | 'empty' | 'error'
  const [errorMessage, setErrorMessage] = useState('');

  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState('');
  const [autoLoadOnScroll, setAutoLoadOnScroll] = useState(false);

  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const sentinelRef = useRef(null);
  const inputRef = useRef(null);

  // Filter local verified cases immediately as the user types
  const matchingLocalCases = useMemo(
    () => MEDICAL_CASES.filter((c) => matchesLocalCase(c, query)),
    [query]
  );

  // Debounce search input by 400ms
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      requestIdRef.current += 1;
      setDebouncedQuery('');
      setWikiResults([]);
      setTotalHits(0);
      setNextOffset(null);
      setStatus('idle');
      setErrorMessage('');
      setLoadMoreError('');
      setIsLoadingMore(false);
      return;
    }

    const timerId = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timerId);
  }, [query]);

  // Abort any pending fetch on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const executeInitialSearch = useCallback(async (searchTerm) => {
    const cleanTerm = String(searchTerm || '').trim();
    if (!cleanTerm) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const currentRequestId = ++requestIdRef.current;

    setStatus('loading');
    setErrorMessage('');
    setLoadMoreError('');
    setIsLoadingMore(false);
    setWikiResults([]);
    setTotalHits(0);
    setNextOffset(null);

    try {
      const data = await searchWikipedia(cleanTerm, {
        offset: 0,
        limit: WIKIPEDIA_PAGE_LIMIT,
        signal: controller.signal,
      });

      if (controller.signal.aborted || currentRequestId !== requestIdRef.current) {
        return;
      }

      setWikiResults(data.results);
      setTotalHits(data.totalHits);
      setNextOffset(data.nextOffset);
      setStatus(data.results.length > 0 ? 'success' : 'empty');
    } catch (err) {
      if (
        err?.name === 'AbortError' ||
        controller.signal.aborted ||
        currentRequestId !== requestIdRef.current
      ) {
        return;
      }

      setStatus('error');
      setErrorMessage(
        err?.message || 'Unable to reach Wikipedia right now. Please try again.'
      );
    }
  }, []);

  useEffect(() => {
    if (!debouncedQuery) return;
    executeInitialSearch(debouncedQuery);
  }, [debouncedQuery, executeInitialSearch]);

  const handleLoadMore = useCallback(async () => {
    if (
      !debouncedQuery ||
      nextOffset === null ||
      status === 'loading' ||
      isLoadingMore
    ) {
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const currentRequestId = ++requestIdRef.current;

    setIsLoadingMore(true);
    setLoadMoreError('');

    try {
      const data = await searchWikipedia(debouncedQuery, {
        offset: nextOffset,
        limit: WIKIPEDIA_PAGE_LIMIT,
        signal: controller.signal,
      });

      if (controller.signal.aborted || currentRequestId !== requestIdRef.current) {
        return;
      }

      setWikiResults((prev) => {
        const seen = new Set(prev.map((item) => item.pageid));
        const uniqueIncoming = data.results.filter((item) => !seen.has(item.pageid));
        return [...prev, ...uniqueIncoming];
      });
      setTotalHits(data.totalHits);
      setNextOffset(data.nextOffset);
      setIsLoadingMore(false);
    } catch (err) {
      if (
        err?.name === 'AbortError' ||
        controller.signal.aborted ||
        currentRequestId !== requestIdRef.current
      ) {
        return;
      }

      setIsLoadingMore(false);
      setLoadMoreError(
        err?.message || 'Failed to load additional Wikipedia results.'
      );
    }
  }, [debouncedQuery, nextOffset, status, isLoadingMore]);

  // Optional IntersectionObserver infinite scroll when enabled by user
  useEffect(() => {
    if (!autoLoadOnScroll || nextOffset === null || status !== 'success' || isLoadingMore) {
      return;
    }

    const target = sentinelRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          handleLoadMore();
        }
      },
      { rootMargin: '200px' }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [autoLoadOnScroll, nextOffset, status, isLoadingMore, handleLoadMore]);

  const handleOpenVerifiedCase = (caseId) => {
    if (onSelectCase) onSelectCase(caseId);
    if (onNavigate) {
      onNavigate('workspace');
    }
    navigate(`/workspace?case=${caseId}`);
  };

  const handleClearSearch = () => {
    setQuery('');
    inputRef.current?.focus();
  };

  const handleSelectSuggestion = (term) => {
    setQuery(term);
    inputRef.current?.focus();
  };

  const hasActiveQuery = query.trim().length > 0;
  const isWaitingForDebounce =
    hasActiveQuery && query.trim() !== debouncedQuery && status !== 'loading';

  return (
    <main className="pt-24 pb-24 max-w-7xl mx-auto px-4 sm:px-6 min-h-screen text-white">
      {/* Page Header */}
      <div className="pb-8 mb-8 border-b border-[#1E293B]">
        <div className="inline-flex items-center gap-2 text-xs font-mono text-[#60A5FA] uppercase tracking-[3px] mb-3">
          <BookOpen className="w-4 h-4" />
          <span>EXTERNAL KNOWLEDGE // REFERENCE SEARCH</span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <h1 className="text-4xl md:text-5xl font-black uppercase tracking-tight text-white font-syne">
              Reference Search
            </h1>
            <p className="text-[#94A3B8] text-sm mt-2 max-w-2xl font-sans leading-relaxed">
              Search our curated, verified radiographic cases first, then browse general background articles from Wikipedia for conditions outside our local archive.
            </p>
          </div>

          <div className="bg-[#0F172A] border border-[#25334D] px-4 py-3 max-w-md flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
            <p className="text-[11px] font-mono text-[#94A3B8] leading-relaxed">
              Note: Wikipedia articles shown below are general reference material, not curated medical advice or a substitute for clinical diagnosis.
            </p>
          </div>
        </div>
      </div>

      {/* Search Input & Quick Topics */}
      <section aria-label="Reference Search Input" className="mb-12">
        <div className="relative font-mono">
          <Search className="w-4 h-4 text-[#60A5FA] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            id="reference-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search fractures, anatomical landmarks, or medical conditions (e.g., Colles fracture, pneumothorax)..."
            aria-label="Search local verified cases and Wikipedia reference articles"
            className="w-full bg-[#0F172A] border border-[#25334D] focus:border-[#60A5FA] pl-11 pr-28 py-4 text-sm text-white placeholder-[#64748B] focus:outline-none transition-colors"
          />

          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
            {(status === 'loading' || isWaitingForDebounce) && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#60A5FA] px-2 py-1 bg-[#162035] border border-[#25334D]">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>{status === 'loading' ? 'Fetching' : 'Typing'}</span>
              </span>
            )}

            {hasActiveQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search query"
                className="p-1.5 text-[#94A3B8] hover:text-white hover:bg-[#162035] border border-transparent hover:border-[#25334D] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Suggested Topics */}
        <div className="mt-3 flex flex-wrap items-center gap-2 font-mono">
          <span className="text-[10px] uppercase tracking-[2px] text-[#64748B] mr-1">
            Quick Lookup:
          </span>
          {SUGGESTED_QUERIES.map((term) => {
            const isActive = query.trim().toLowerCase() === term.toLowerCase();
            return (
              <button
                key={term}
                type="button"
                onClick={() => handleSelectSuggestion(term)}
                className={`px-2.5 py-1 text-[11px] border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#60A5FA] text-[#090D16] border-[#60A5FA] font-bold'
                    : 'bg-[#0B1120] text-[#94A3B8] border-[#1E293B] hover:border-[#60A5FA] hover:text-white'
                }`}
              >
                {term}
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 1: Local Verified Cases (Shown First) */}
      <section aria-labelledby="local-verified-heading" className="mb-14">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-[#1E293B]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#60A5FA]" />
            <h2
              id="local-verified-heading"
              className="text-xl sm:text-2xl font-bold uppercase tracking-tight font-syne text-white"
            >
              Local Verified Cases
            </h2>
          </div>

          <span className="text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 bg-[#162035] border border-[#25334D] text-[#60A5FA]">
            {matchingLocalCases.length}{' '}
            {matchingLocalCases.length === 1 ? 'Verified Match' : 'Verified Matches'}
          </span>
        </div>

        {matchingLocalCases.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {matchingLocalCases.map((c) => (
              <article
                key={c.id}
                onClick={() => handleOpenVerifiedCase(c.id)}
                className="bg-[#0F172A] border border-[#1E293B] hover:border-[#60A5FA] transition-colors p-5 flex flex-col justify-between gap-4 cursor-pointer group"
              >
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="w-full sm:w-28 h-40 sm:h-28 shrink-0 bg-black border border-[#25334D] overflow-hidden">
                    <img
                      src={c.imageUrl}
                      alt={c.title}
                      className="w-full h-full object-cover opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all duration-300"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5 font-mono text-[10px] uppercase">
                      <span className="px-2 py-0.5 bg-[#60A5FA]/15 text-[#60A5FA] border border-[#60A5FA]/40 font-bold">
                        Verified Case
                      </span>
                      <span className="text-[#94A3B8]">{c.category}</span>
                      <span className="text-[#475569]">•</span>
                      <span className="text-[#94A3B8]">{c.difficulty}</span>
                    </div>

                    <h3 className="text-lg font-bold uppercase text-white group-hover:text-[#60A5FA] transition-colors font-syne mb-1.5">
                      {c.title}
                    </h3>

                    <p className="text-xs text-[#94A3B8] font-sans leading-relaxed line-clamp-3">
                      {c.description}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#1E293B] flex items-center justify-between gap-2 font-mono text-xs">
                  <span className="text-[10px] text-[#64748B] uppercase truncate">
                    {c.modality} // {c.projection}
                  </span>
                  <span className="text-[#60A5FA] font-bold uppercase tracking-wider inline-flex items-center gap-1 shrink-0 group-hover:translate-x-0.5 transition-transform">
                    <span>Open Case</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="bg-[#0B1120] border border-[#1E293B] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs font-mono text-[#94A3B8]">
              No matching cases in our local verified library for{' '}
              <span className="text-white font-bold">"{query.trim()}"</span>.
            </p>
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#60A5FA]">
              Showing external Wikipedia reference below ↓
            </span>
          </div>
        )}
      </section>

      {/* Section 2: Wikipedia Fallback / Extension */}
      <section aria-labelledby="wikipedia-section-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-3 border-b border-[#1E293B]">
          <div>
            <h2
              id="wikipedia-section-heading"
              className="text-xl sm:text-2xl font-bold uppercase tracking-tight font-syne text-white"
            >
              Not in our library? Read it on Wikipedia
            </h2>
            <p className="text-xs font-mono text-[#64748B] mt-1">
              {status === 'success' && debouncedQuery
                ? `Showing ${wikiResults.length} of ${totalHits.toLocaleString()} Wikipedia results for "${debouncedQuery}"`
                : 'Live lookup via Wikipedia Search & REST Summary APIs (400ms debounced)'}
            </p>
          </div>

          {status === 'success' && nextOffset !== null && (
            <label className="inline-flex items-center gap-2 text-[11px] font-mono text-[#94A3B8] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoLoadOnScroll}
                onChange={(e) => setAutoLoadOnScroll(e.target.checked)}
                className="accent-[#60A5FA] w-3.5 h-3.5 cursor-pointer"
              />
              <span>Auto-load on scroll</span>
            </label>
          )}
        </div>

        {/* Idle State */}
        {!hasActiveQuery && status === 'idle' && (
          <div className="bg-[#0B1120] border border-dashed border-[#25334D] p-8 sm:p-12 text-center">
            <BookOpen className="w-8 h-8 text-[#60A5FA] mx-auto mb-3 opacity-80" />
            <h3 className="text-base font-bold uppercase font-syne text-white mb-2">
              Search Wikipedia Reference Articles
            </h3>
            <p className="text-xs sm:text-sm text-[#94A3B8] max-w-lg mx-auto font-sans leading-relaxed">
              Type a condition, fracture pattern, or anatomical term in the search bar above—or choose a quick lookup chip—to fetch summarized Wikipedia reference cards.
            </p>
          </div>
        )}

        {/* Loading Skeleton State (debouncing or fetching) */}
        {(status === 'loading' || isWaitingForDebounce) && <ReferenceSkeletonGrid count={4} />}

        {/* Error State with Retry Button */}
        {status === 'error' && !isWaitingForDebounce && (
          <div
            role="alert"
            className="bg-[#0F172A] border border-red-500/40 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-red-300">
                  Wikipedia Lookup Failed
                </h3>
                <p className="text-xs text-[#94A3B8] mt-1 font-sans">
                  {errorMessage}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => executeInitialSearch(debouncedQuery || query.trim())}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/40 text-xs font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Empty State */}
        {status === 'empty' && !isWaitingForDebounce && (
          <div className="bg-[#0B1120] border border-[#1E293B] p-10 text-center">
            <Search className="w-7 h-7 text-[#64748B] mx-auto mb-3" />
            <h3 className="text-lg font-bold uppercase font-syne text-white mb-1">
              No results
            </h3>
            <p className="text-xs text-[#94A3B8] font-mono">
              No Wikipedia articles matched "{debouncedQuery}". Try broader or alternate terminology.
            </p>
          </div>
        )}

        {/* Results Grid */}
        {status === 'success' && !isWaitingForDebounce && wikiResults.length > 0 && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {wikiResults.map((item) => (
                <WikipediaResultCard key={item.pageid} item={item} />
              ))}
            </div>

            {/* Pagination / Load More */}
            {nextOffset !== null && (
              <div className="mt-8 flex flex-col items-center gap-3">
                {loadMoreError && (
                  <div className="text-xs font-mono text-red-300 bg-red-500/10 border border-red-500/30 px-4 py-2 flex items-center gap-3">
                    <span>{loadMoreError}</span>
                    <button
                      type="button"
                      onClick={handleLoadMore}
                      className="underline font-bold hover:text-white cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={isLoadingMore}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#0F172A] hover:bg-[#60A5FA] text-[#60A5FA] hover:text-[#090D16] border border-[#60A5FA] disabled:opacity-60 disabled:cursor-not-allowed text-xs font-mono font-bold uppercase tracking-[2px] transition-colors cursor-pointer"
                >
                  {isLoadingMore ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Loading more...</span>
                    </>
                  ) : (
                    <span>Load more</span>
                  )}
                </button>

                <div ref={sentinelRef} className="h-1 w-full" aria-hidden="true" />
              </div>
            )}
          </>
        )}
      </section>

      {/* Section Footer Attribution & Disclaimer */}
      <footer className="mt-14 pt-6 border-t border-[#1E293B] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[11px] font-mono text-[#64748B]">
        <div>
          Content from Wikipedia, licensed{' '}
          <a
            href="https://creativecommons.org/licenses/by-sa/4.0/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#94A3B8] hover:text-[#60A5FA] underline transition-colors"
          >
            CC BY-SA
          </a>
        </div>
        <div className="text-[#94A3B8]">
          General reference material only — not curated medical advice.
        </div>
      </footer>
    </main>
  );
};

export default SearchPanel;
