import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { ArticlesApiClient } from '../client/api/articles.api';
import { SubjectsApiClient } from '../client/api/subjects.api';
import { supabase } from '../lib/supabase';
import type { Article } from '../client/types/article.types';
import type { Subject } from '../client/types/subject.types';
import { SEOHead } from './seo/SEOHead';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { AnimatedCounter } from './AnimatedCounter';
import { useMedicalNews } from '../hooks/useMedicalNews';
import { MedicalDayController, MedicalDayHeroPill } from './MedicalDayBanner';
import './Home.css';

export interface HomeProps {
  onNavigateHome?: () => void;
  onNavigateToArticles: () => void;
  onNavigateToArticleDetail: (article: Article) => void;
  onNavigateToSubjects: () => void;
  onNavigateToSubjectDetail: (subject: Subject) => void;
  onNavigateToQuizzes: () => void;
  onNavigateToAbout: () => void;
  onNavigateToContact: () => void;
  onNavigateToInfoHub: () => void;
  onSearchSubmit?: (searchTerm: string) => void;
}

// Type-safe reference to HTML marquee element
const MarqueeElement = 'marquee' as unknown as React.ElementType;

export const Home: React.FC<HomeProps> = ({
  onNavigateHome,
  onNavigateToArticles,
  onNavigateToArticleDetail,
  onNavigateToSubjects,
  onNavigateToSubjectDetail,
  onNavigateToQuizzes,
  onNavigateToAbout,
  onNavigateToContact,
  onNavigateToInfoHub,
  onSearchSubmit,
}) => {
  const [articles, setArticles] = useState<Article[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [counts, setCounts] = useState<{
    articles: number | null;
    subjects: number | null;
    topics: number | null;
  }>({
    articles: null,
    subjects: null,
    topics: null,
  });
  const [loading, setLoading] = useState<boolean>(true);

  // Registered user count for stats strip
  const [userCount, setUserCount] = useState<number | null>(null);

  // Live medical news feed for Clinical Dispatch marquee
  const { news: medicalNews } = useMedicalNews();

  // Search widget state
  const [searchTopic, setSearchTopic] = useState<string>('');
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('all');
  const [selectedContentType, setSelectedContentType] = useState<string>('all');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');

  // Hero Slideshow state & auto-advance
  const [heroSlide, setHeroSlide] = useState<number>(0);
  const [isHeroHovered, setIsHeroHovered] = useState<boolean>(false);

  // Popular Cards Carousel slider ref & auto-slide state
  const carouselTrackRef = useRef<HTMLDivElement>(null);
  const [carouselIndex, setCarouselIndex] = useState<number>(0);
  const [isCarouselHovered, setIsCarouselHovered] = useState<boolean>(false);
  const [dailyNewsIndex, setDailyNewsIndex] = useState<number>(0);

  // Newsletter state
  const [newsletterEmail, setNewsletterEmail] = useState<string>('');
  const [newsletterSubscribed, setNewsletterSubscribed] = useState<boolean>(false);

  // Activate scroll-reveal animations across sections & cards
  useScrollReveal(loading);

  // Fetch database counts (cached in localStorage for 10 minutes to minimize Supabase egress)
  const fetchStatsCounts = useCallback(async (forceRefresh = false) => {
    const STATS_CACHE_KEY = 'medcore_home_stats_cache';
    const STATS_TTL_MS = 10 * 60 * 1000;

    if (!forceRefresh && typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(STATS_CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Date.now() - parsed.timestamp < STATS_TTL_MS) {
            setCounts({
              topics: parsed.topics,
              subjects: parsed.subjects,
              articles: parsed.articles,
            });
            if (typeof parsed.profiles === 'number') {
              setUserCount(parsed.profiles);
            }
            return;
          }
        }
      } catch {
        // Ignore storage errors
      }
    }

    try {
      const [topicsRes, subjectsRes, articlesRes, profilesRes] = await Promise.allSettled([
        supabase.from('topics').select('id', { count: 'exact', head: true }),
        supabase.from('subjects').select('id', { count: 'exact', head: true }),
        supabase.from('articles').select('id', { count: 'exact', head: true }).eq('status', 'PUBLISHED'),
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
      ]);

      const topicsCount = topicsRes.status === 'fulfilled' ? topicsRes.value.count : null;
      const subjectsCount = subjectsRes.status === 'fulfilled' ? subjectsRes.value.count : null;
      const articlesCount = articlesRes.status === 'fulfilled' ? articlesRes.value.count : null;
      const profilesCount = profilesRes.status === 'fulfilled' ? profilesRes.value.count : null;

      setCounts((prev) => ({
        topics: topicsCount !== null ? topicsCount : prev.topics,
        subjects: subjectsCount !== null ? subjectsCount : prev.subjects,
        articles: articlesCount !== null ? articlesCount : prev.articles,
      }));

      if (profilesCount !== null) {
        setUserCount(profilesCount);
      }

      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            STATS_CACHE_KEY,
            JSON.stringify({
              topics: topicsCount,
              subjects: subjectsCount,
              articles: articlesCount,
              profiles: profilesCount,
              timestamp: Date.now(),
            }),
          );
        } catch {
          // Ignore storage quota errors
        }
      }
    } catch (err) {
      console.warn('Failed to fetch exact database stats for stats strip:', err);
    }
  }, []);

  // Refresh stats only on initial load (cached) or explicit in-app content mutations
  // (Removed continuous Realtime subscriptions and tab-focus polling to save Supabase Free Plan egress)
  useEffect(() => {
    fetchStatsCounts(false);

    const handleStatsRefresh = () => fetchStatsCounts(true);
    window.addEventListener('medcore:articles-updated', handleStatsRefresh);
    window.addEventListener('medcore:subjects-updated', handleStatsRefresh);
    window.addEventListener('medcore:topics-updated', handleStatsRefresh);

    return () => {
      window.removeEventListener('medcore:articles-updated', handleStatsRefresh);
      window.removeEventListener('medcore:subjects-updated', handleStatsRefresh);
      window.removeEventListener('medcore:topics-updated', handleStatsRefresh);
    };
  }, [fetchStatsCounts]);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    Promise.allSettled([
      ArticlesApiClient.getArticles({ page: 1, limit: 20 }),
      SubjectsApiClient.getSubjects({ limit: 50 }),
    ])
      .then(([articlesRes, subjectsRes]) => {
        if (!isMounted) return;

        const articlesData = articlesRes.status === 'fulfilled' ? articlesRes.value.data || [] : [];
        const subjectsData = subjectsRes.status === 'fulfilled' ? subjectsRes.value.data || [] : [];

        const totalArticles = articlesRes.status === 'fulfilled' ? articlesRes.value.meta?.total || articlesData.length : 0;
        const totalSubjects = subjectsRes.status === 'fulfilled' ? subjectsRes.value.meta?.total || subjectsData.length : 0;

        setArticles(articlesData);
        setSubjects(subjectsData);
        setCounts((prev) => ({
          articles: prev.articles !== null ? prev.articles : totalArticles,
          subjects: prev.subjects !== null ? prev.subjects : totalSubjects,
          topics: prev.topics,
        }));
      })
      .catch((err) => {
        console.error('Failed to load home page data from DB', err);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Compute Top Viewed Articles
  const topViewedArticles = useMemo(() => {
    if (articles.length === 0) return [];
    const prioritized = [...articles].sort((a, b) => {
      const isAHighYield = /heart|cardio|brachial|thorac|sepsis/i.test(a.title);
      const isBHighYield = /heart|cardio|brachial|thorac|sepsis/i.test(b.title);
      if (isAHighYield && !isBHighYield) return -1;
      if (!isAHighYield && isBHighYield) return 1;
      return (b.content?.length || 0) - (a.content?.length || 0);
    });
    return prioritized.slice(0, 6);
  }, [articles]);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchSubmit && searchTopic.trim()) {
      onSearchSubmit(searchTopic.trim());
    } else {
      onNavigateToArticles();
    }
  };

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newsletterEmail.trim()) {
      setNewsletterSubscribed(true);
      setNewsletterEmail('');
    }
  };

  // Carousel navigation
  const scrollCarousel = (direction: 'prev' | 'next') => {
    if (!carouselTrackRef.current) return;
    const cardWidth = 320;
    const maxIndex = Math.max(0, topViewedArticles.length - 3);
    const newIdx = direction === 'next'
      ? Math.min(carouselIndex + 1, maxIndex)
      : Math.max(carouselIndex - 1, 0);

    setCarouselIndex(newIdx);
    carouselTrackRef.current.scrollTo({
      left: newIdx * cardWidth,
      behavior: 'smooth',
    });
  };

  // Auto-slide effect for Popular Clinical Guides (smoothly moving left to right)
  useEffect(() => {
    if (isCarouselHovered || !carouselTrackRef.current) return;
    const interval = setInterval(() => {
      const el = carouselTrackRef.current;
      if (!el) return;
      const cardWidth = 320;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (el.scrollLeft + cardWidth >= maxScroll - 10) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
        setCarouselIndex(0);
      } else {
        el.scrollBy({ left: cardWidth, behavior: 'smooth' });
        setCarouselIndex((prev) => prev + 1);
      }
    }, 3400);

    return () => clearInterval(interval);
  }, [isCarouselHovered, topViewedArticles.length]);

  useEffect(() => {
    setDailyNewsIndex(0);
  }, [medicalNews.length]);

  useEffect(() => {
    if (medicalNews.length < 2) return;
    const interval = setInterval(() => {
      setDailyNewsIndex((current) => (current + 1) % Math.min(medicalNews.length, 3));
    }, 5600);
    return () => clearInterval(interval);
  }, [medicalNews.length]);

  // Fallback card images when article has no featured image
  const fallbackCardImages = [
    '/images/cardio-heart.jpg',
    '/images/neuro-brain.jpg',
    '/images/thorax-anatomy.jpg',
    '/images/emergency-care.jpg',
  ];

  // Helper: estimate read time from article content
  const getReadTime = (article: Article): string => {
    const wordCount = (article.content || '').split(/\s+/).filter(Boolean).length;
    return `${Math.max(2, Math.ceil(wordCount / 200))} min read`;
  };

  const dailyNewsItem = medicalNews[dailyNewsIndex] || medicalNews[0];

  // Hero slides data with medical images and distinct layouts
  const defaultHeroSlides = [
    {
      id: 0,
      layout: 'layout-left',
      bgImage: '/images/medical-hero-1.jpg',
      eyebrow: 'DIAGNOSTIC PRECISION & NEUROLOGY',
      titleLine1: 'Discover Medicine.',
      titleLine2: 'Find Your Precision.',
      lead: 'Peer-reviewed clinical neuro-imaging, surgical anatomy guides, and high-yield diagnostic algorithms crafted for healthcare practitioners.',
      cta: 'Explore Guides',
      target: 'articles',
      badgeTitle: 'MRI Diagnostic Protocol',
      badgeSubtitle: '99.4% Peer-Reviewed Concordance',
      badgeDoctor: 'Dr. Sarah Chen, MD (Chief Neurologist)',
    },
    {
      id: 1,
      layout: 'layout-right',
      bgImage: '/images/medical-hero-2.jpg',
      eyebrow: 'OPERATIVE THEATER CURRICULUM',
      titleLine1: 'Master Board Exams.',
      titleLine2: 'Empower Operative Care.',
      lead: 'Over 500+ clinically verified surgical procedures and USMLE Step 1 & 2 diagnostic question banks designed to reinforce bedside decision-making.',
      cta: 'Start Quizzes',
      target: 'quizzes',
      badgeTitle: 'Operative Anatomy & Critical Care',
      badgeSubtitle: '500+ Surgical Protocols Verified',
      badgeDoctor: 'Reviewed by ACS Board Certified Surgeons',
    },
    {
      id: 2,
      layout: 'layout-center',
      bgImage: '/images/medical-hero-3.jpg',
      eyebrow: 'CARDIOVASCULAR MEDICINE & CATH LAB',
      titleLine1: 'Cardiology Algorithms.',
      titleLine2: 'Master Systemic Hemodynamics.',
      lead: 'Comprehensive 3D anatomical breakdowns, coronary angiography pathways, and valvular guidelines with zero paywalls.',
      cta: 'Browse Specialties',
      target: 'subjects',
      leftBadge: 'Left Ventricular EF: 55-70% • Cath Protocols',
      rightBadge: '2026 ACC/AHA Valvular Guidelines Active',
    },
    {
      id: 3,
      layout: 'layout-split',
      bgImage: '/images/medical-hero-4.jpg',
      eyebrow: 'PEDIATRICS & EMERGENCY RESUSCITATION',
      titleLine1: 'Trauma & Critical Triage.',
      titleLine2: 'Real-Time Bedside Care.',
      lead: 'Instant access to emergency protocols, pediatric Glasgow Coma Scale (pGCS), and trauma resuscitation guidelines.',
      cta: 'View Emergency Care',
      target: 'articles',
      badgeTitle: 'Pediatric Triage Matrix',
      badgeSubtitle: 'Real-Time Evidence-Based Algorithms',
      badgeDoctor: 'Free Open Access for All Healthcare Workers',
    },
  ];

  const getHeroSlides = () => {
    try {
      const stored = localStorage.getItem('medcore_hero_slides');
      if (stored) {
        const parsed = JSON.parse(stored);
        // Merge with defaults to preserve layout/bgImage/target fields
        return defaultHeroSlides.map((def, i) => ({
          ...def,
          ...(parsed[i] || {}),
        }));
      }
    } catch { }
    return defaultHeroSlides;
  };

  const [heroSlides, setHeroSlides] = useState(getHeroSlides);

  // Listen for hero slides updates from admin panel
  useEffect(() => {
    const handleHeroUpdate = () => {
      setHeroSlides(getHeroSlides());
    };
    window.addEventListener('medcore:hero-slides-updated', handleHeroUpdate);
    return () => window.removeEventListener('medcore:hero-slides-updated', handleHeroUpdate);
  }, []);

  // Auto-advance hero slideshow (pauses on hover)
  useEffect(() => {
    if (isHeroHovered) return;
    const timer = setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % heroSlides.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [isHeroHovered, heroSlides.length]);

  const activeHero = heroSlides[heroSlide];

  const handleHeroCtaClick = () => {
    if (activeHero.target === 'quizzes') onNavigateToQuizzes();
    else if (activeHero.target === 'subjects') onNavigateToSubjects();
    else onNavigateToArticles();
  };

  const handleNextHero = () => {
    setHeroSlide((prev) => (prev + 1) % heroSlides.length);
  };

  const handlePrevHero = () => {
    setHeroSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  };

  return (
    <div className="pomaii-home-page">
      {/* MEDICAL AWARENESS DAY — popup on first load, pill in hero thereafter */}
      <MedicalDayController />
      <SEOHead
        title="MedCore | Open Medical Learning Platform"
        description="Explore medical learning resources, educational articles and quizzes on MedCore. An open-access platform for students and educators to learn, practise and create content."
        canonicalPath="/"
      />
      {/* =========================================================================
          LIVE CLINICAL MARQUEE TICKER (Continuous updates banner)
          ========================================================================= */}
      <section className="clinical-marquee-container" aria-label="Clinical Updates Ticker">
        <div className="marquee-badge">
          <span className="marquee-dot" />
          <span className="marquee-label">CLINICAL DISPATCH</span>
        </div>
        <div className="marquee-scroll-wrapper">
          <MarqueeElement className="clinical-marquee-content" behavior="scroll" direction="left" scrollamount="6">
            {medicalNews.map((item, idx) => (
              <React.Fragment key={item.id}>
                <span>
                  <strong>{item.headline}</strong> {item.source ? `(${item.source})` : ''}
                </span>
                {idx < medicalNews.length - 1 && <span className="ticker-divider">•</span>}
              </React.Fragment>
            ))}
          </MarqueeElement>
        </div>
      </section>

      {/* =========================================================================
          1. HERO SECTION (Dynamic Medical Slideshow with Multi-Component Alignments)
          ========================================================================= */}
      <section
        className={`pomaii-hero-section ${activeHero.layout}`}
        onMouseEnter={() => setIsHeroHovered(true)}
        onMouseLeave={() => setIsHeroHovered(false)}
      >
        {/* Medical Awareness Day floating pill — shown in corner after popup closed */}
        <MedicalDayHeroPill />
        {/* Background Image Container with Soft Glass Wave Overlay */}
        <div
          className="hero-background-wrapper"
          style={{ backgroundImage: `url('${activeHero.bgImage}')` }}
        >
          <div className="hero-scenic-overlay" />
          <svg className="hero-organic-wave" viewBox="0 0 1440 280" fill="none" preserveAspectRatio="none">
            <path
              d="M0,160 C320,280 540,60 900,180 C1200,280 1360,140 1440,200 L1440,280 L0,280 Z"
              fill="#ffffff"
            />
          </svg>
        </div>

        {/* Hero Slideshow Navigation Arrows */}
        <button
          type="button"
          className="hero-slide-nav-arrow prev"
          onClick={handlePrevHero}
          aria-label="Previous Slide"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <button
          type="button"
          className="hero-slide-nav-arrow next"
          onClick={handleNextHero}
          aria-label="Next Slide"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>

        <div key={heroSlide} className={`pomaii-hero-content-container ${activeHero.layout} hero-slide-animated-block`}>
          {/* SLIDE 1 (LAYOUT-RIGHT): Floating Surgical Milestones Badge on the Left */}
          {activeHero.layout === 'layout-right' && (
            <div className="hero-floating-badge-card surgical-badge-left">
              <div className="badge-card-header">
                <div className="badge-card-icon-box bg-orange">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ea580c" strokeWidth="2">
                    <line x1="6" y1="18" x2="18" y2="6" />
                    <circle cx="6" cy="6" r="3" />
                    <circle cx="18" cy="18" r="3" />
                  </svg>
                </div>
                <div>
                  <span className="badge-tag-pill">SURGICAL THEATER</span>
                  <h4 className="badge-card-title">{activeHero.badgeTitle}</h4>
                </div>
              </div>
              <p className="badge-card-sub">{activeHero.badgeSubtitle}</p>
              <div className="badge-card-footer">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2.5">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
                <span>{activeHero.badgeDoctor}</span>
              </div>
            </div>
          )}

          {/* MAIN HERO TEXT CONTENT BLOCK */}
          <div className="hero-text-block hero-slide-up">
            <div className="hero-eyebrow-pill">
              <span>{activeHero.eyebrow}</span>
              <svg className="eyebrow-svg-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
            </div>

            <h1 className="hero-display-title">
              {activeHero.titleLine1}<br />
              <span className="highlight-text-wrapper">
                {activeHero.titleLine2}
                <svg className="curved-underline-svg" viewBox="0 0 280 18" fill="none">
                  <path
                    d="M3 14C70 4 190 2 277 11"
                    stroke="#f97316"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="hero-lead-description">
              {activeHero.lead}
            </p>

            {/* Bilateral Stats Badges for Center Layout */}
            {activeHero.layout === 'layout-center' && (
              <div className="hero-center-stats-row">
                <div className="hero-center-stat-pill">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ea580c" strokeWidth="2.5">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                  <span>{activeHero.leftBadge}</span>
                </div>
                <div className="hero-center-stat-pill">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2.5">
                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                  </svg>
                  <span>{activeHero.rightBadge}</span>
                </div>
              </div>
            )}

            <div className="hero-action-row">
              <button
                type="button"
                className="hero-cta-pill-btn"
                onClick={handleHeroCtaClick}
              >
                <span>{activeHero.cta}</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>

              {/* Hero Slideshow Switcher Indicators */}
              <div className="hero-slide-indicators">
                {heroSlides.map((s, sIdx) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`hero-dot-btn ${heroSlide === sIdx ? 'active' : ''}`}
                    onClick={() => setHeroSlide(sIdx)}
                    aria-label={`Slide ${sIdx + 1}: ${s.eyebrow}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* SLIDE 0 (LAYOUT-LEFT): Floating Diagnostic Verification Card on the Right */}
          {activeHero.layout === 'layout-left' && (
            <div className="hero-floating-badge-card diagnostic-badge-right">
              <div className="badge-card-header">
                <div className="badge-card-icon-box bg-green">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 16v-4" />
                    <path d="M12 8h.01" />
                  </svg>
                </div>
                <div>
                  <span className="badge-tag-pill green">NEURO-IMAGING</span>
                  <h4 className="badge-card-title">{activeHero.badgeTitle}</h4>
                </div>
              </div>
              <p className="badge-card-sub">{activeHero.badgeSubtitle}</p>
              <div className="pulse-wave-visual">
                <svg viewBox="0 0 200 40" fill="none" className="pulse-svg">
                  <path
                    d="M0 20 L40 20 L50 8 L60 32 L70 12 L80 26 L90 20 L200 20"
                    stroke="#10b981"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div className="badge-card-footer">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2.5">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
                <span>{activeHero.badgeDoctor}</span>
              </div>
            </div>
          )}

          {/* SLIDE 3 (LAYOUT-SPLIT): Pediatric & Trauma Resuscitation Badge */}
          {activeHero.layout === 'layout-split' && (
            <div className="hero-floating-badge-card triage-badge-right">
              <div className="badge-card-header">
                <div className="badge-card-icon-box bg-purple">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="2">
                    <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
                    <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
                  </svg>
                </div>
                <div>
                  <span className="badge-tag-pill purple">EMERGENCY TRIAGE</span>
                  <h4 className="badge-card-title">{activeHero.badgeTitle}</h4>
                </div>
              </div>
              <p className="badge-card-sub">{activeHero.badgeSubtitle}</p>
              <div className="triage-status-bar">
                <div className="triage-dot active" />
                <span>Level 1 Trauma Verified Protocols</span>
              </div>
              <div className="badge-card-footer">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="2.5">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
                <span>{activeHero.badgeDoctor}</span>
              </div>
            </div>
          )}

          {/* Overlapping Floating Interactive Search & Filter Card */}
          <div className="hero-floating-filter-card hero-slide-up">
            <form className="filter-card-grid" onSubmit={handleHeroSearch}>
              {/* Field 1: Topic */}
              <div className="filter-cell">
                <div className="cell-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2">
                    <circle cx="12" cy="10" r="3" />
                    <path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z" />
                  </svg>
                </div>
                <div className="cell-info">
                  <label htmlFor="search-topic-input">Where to?</label>
                  <input
                    id="search-topic-input"
                    type="text"
                    placeholder="Any clinical topic or drug"
                    value={searchTopic}
                    onChange={(e) => setSearchTopic(e.target.value)}
                  />
                </div>
              </div>

              <div className="filter-divider" />

              {/* Field 2: Specialty */}
              <div className="filter-cell">
                <div className="cell-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2">
                    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                  </svg>
                </div>
                <div className="cell-info">
                  <label htmlFor="specialty-select">Specialty</label>
                  <select
                    id="specialty-select"
                    value={selectedSpecialty}
                    onChange={(e) => setSelectedSpecialty(e.target.value)}
                  >
                    <option value="all">All Specialties ({subjects.length > 0 ? subjects.length : 'All'})</option>
                    {subjects.length > 0 ? (
                      subjects.map((sub) => (
                        <option key={sub.id} value={sub.slug || sub.id}>
                          {sub.title}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="cardiology">Cardiology</option>
                        <option value="neurology">Neurology</option>
                        <option value="anatomy">Gross Anatomy</option>
                        <option value="surgery">General Surgery</option>
                        <option value="pediatrics">Pediatrics</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div className="filter-divider" />

              {/* Field 3: Resource Type */}
              <div className="filter-cell">
                <div className="cell-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                  </svg>
                </div>
                <div className="cell-info">
                  <label htmlFor="format-select">Format</label>
                  <select
                    id="format-select"
                    value={selectedContentType}
                    onChange={(e) => setSelectedContentType(e.target.value)}
                  >
                    <option value="all">Articles &amp; Cases</option>
                    <option value="articles">Peer-Reviewed Articles</option>
                    <option value="quizzes">USMLE Quizzes</option>
                    <option value="guides">High-Yield Overviews</option>
                  </select>
                </div>
              </div>

              <div className="filter-divider" />

              {/* Field 4: Level */}
              <div className="filter-cell">
                <div className="cell-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </div>
                <div className="cell-info">
                  <label htmlFor="level-select">Learner Level</label>
                  <select
                    id="level-select"
                    value={selectedLevel}
                    onChange={(e) => setSelectedLevel(e.target.value)}
                  >
                    <option value="all">All Levels</option>
                    <option value="student">Medical Student</option>
                    <option value="resident">Resident / Fellow</option>
                    <option value="physician">Attending Physician</option>
                  </select>
                </div>
              </div>

              {/* Search Button */}
              <div className="filter-action-cell">
                <button type="submit" className="filter-search-submit-btn">
                  <span>Search</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* =========================================================================
          2. TRUST PILLARS STRIP (4 Pillars with Clean Vector SVG Icons)
          ========================================================================= */}
      <section className="pomaii-trust-strip-section reveal-on-scroll">
        <div className="strip-container reveal-stagger">
          <div className="trust-pillar-card">
            <div className="pillar-icon-box">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
              </svg>
            </div>
            <div className="pillar-text">
              <h4>Handpicked Clinical Guides</h4>
              <p>Curated and validated by board-certified physicians.</p>
            </div>
          </div>

          <div className="trust-pillar-card">
            <div className="pillar-icon-box">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 9.9-1" />
              </svg>
            </div>
            <div className="pillar-text">
              <h4>Open Clinical Access</h4>
              <p>Free, peer-reviewed medical knowledge for everyone.</p>
            </div>
          </div>

          <div className="trust-pillar-card">
            <div className="pillar-icon-box">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </div>
            <div className="pillar-text">
              <h4>Evidence-Based Accuracy</h4>
              <p>Synthesized directly from current medical literature.</p>
            </div>
          </div>

          <div className="trust-pillar-card">
            <div className="pillar-icon-box">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
              </svg>
            </div>
            <div className="pillar-text">
              <h4>24/7 Clinical Reference</h4>
              <p>Responsive learning anytime on web, tablet, or mobile.</p>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          3. POPULAR CLINICAL GUIDES (With Interactive Slideshow / Carousel)
          ========================================================================= */}
      <section className="pomaii-popular-section reveal-on-scroll">
        <div className="pomaii-section-container">
          <div className="section-title-row">
            <div className="section-title-left">
              <h2 className="pomaii-section-heading">
                Popular Clinical Guides
                <span className="svg-icon-badge">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#00285b" strokeWidth="2">
                    <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                    <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                  </svg>
                </span>
              </h2>
              <p className="pomaii-section-description">
                Explore focused, practical resources selected to support exam preparation and confident clinical learning.
              </p>
            </div>

            {/* Slideshow Controls & View All */}
            <div className="carousel-control-group">
              <button
                type="button"
                className="carousel-arrow-btn"
                onClick={() => scrollCarousel('prev')}
                title="Previous Guides"
                aria-label="Previous"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>

              <button
                type="button"
                className="carousel-arrow-btn"
                onClick={() => scrollCarousel('next')}
                title="Next Guides"
                aria-label="Next"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>

              <button type="button" className="pomaii-view-all-btn" onClick={onNavigateToArticles}>
                <span>View All Articles</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="popular-cards-grid">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="popular-card-skeleton" />
              ))}
            </div>
          ) : (
            <div
              className="popular-carousel-wrapper"
              onMouseEnter={() => setIsCarouselHovered(true)}
              onMouseLeave={() => setIsCarouselHovered(false)}
            >
              <div className="popular-cards-slider" ref={carouselTrackRef}>
                {(topViewedArticles.length > 0 ? topViewedArticles : articles.slice(0, 6)).map(
                  (article, idx) => {
                    const bgImage = article.featuredImageUrl || fallbackCardImages[idx % fallbackCardImages.length];
                    const specialtyName = article.subject?.title || 'Clinical Guide';
                    const readTime = getReadTime(article);
                    const statusBadge = article.status === 'PUBLISHED' ? 'Verified' : 'Guide';

                    return (
                      <div
                        key={article.id}
                        className="popular-guide-card"
                        onClick={() => onNavigateToArticleDetail(article)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onNavigateToArticleDetail(article);
                          }
                        }}
                      >
                        <div className="card-image-layer" style={{ backgroundImage: `url(${bgImage})` }} />
                        <div className="card-gradient-overlay" />

                        {/* Top status badge */}
                        <div className="card-top-pill">
                          <svg className="star-icon-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2.5">
                            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                            <path d="M9 12l2 2 4-4" />
                          </svg>
                          <span className="rating-value">{statusBadge}</span>
                        </div>

                        {/* Bottom content info */}
                        <div className="card-bottom-info">
                          <h3 className="card-guide-title">{article.title}</h3>
                          <p className="card-guide-specialty">{specialtyName}</p>
                          <div className="card-price-reads-badge">
                            <span>{readTime}</span>
                          </div>
                        </div>
                      </div>
                    );
                  },
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =========================================================================
          4. SPECIALTY CATEGORY FILTER PILLS (With Clean Vector SVGs, No Emojis)
          ========================================================================= */}
      <section className="pomaii-categories-strip-section reveal-on-scroll">
        <div className="pomaii-section-container">
          <div className="category-pills-row reveal-stagger">
            {subjects.length > 0 ? (
              subjects.slice(0, 8).map((sub, idx) => {
                const bgColors = ['bg-orange', 'bg-teal', 'bg-green', 'bg-blue', 'bg-amber', 'bg-purple', 'bg-emerald', 'bg-rose'];
                const strokeColors = ['#ea580c', '#0d9488', '#16a34a', '#0284c7', '#d97706', '#9333ea', '#059669', '#e11d48'];
                const bgClass = bgColors[idx % bgColors.length];
                const strokeColor = strokeColors[idx % strokeColors.length];

                return (
                  <button
                    key={sub.id}
                    type="button"
                    className="category-pill-item"
                    onClick={() => onNavigateToSubjectDetail(sub)}
                  >
                    <div className={`category-icon-circle ${bgClass}`}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth="2">
                        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                      </svg>
                    </div>
                    <span>{sub.title}</span>
                  </button>
                );
              })
            ) : (
              /* Fallback when DB is empty */
              <button type="button" className="category-pill-item" onClick={onNavigateToSubjects}>
                <div className="category-icon-circle bg-teal">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#0d9488" strokeWidth="2">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                  </svg>
                </div>
                <span>Browse All Specialties</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* =========================================================================
          4.5 LEARNING NETWORK (Audience pathways)
          ========================================================================= */}
      <section className="learning-network-section reveal-on-scroll">
        <div className="pomaii-section-container">
          <div className="learning-network-header">
            <div>
              <span className="hiw-label">Built For Clinical Growth</span>
              <h2 className="hiw-title">One platform for every stage of practice</h2>
            </div>
            <p>
              Move from foundational anatomy to confident clinical decisions with resources designed around the way healthcare professionals learn.
            </p>
          </div>

          <div className="learning-network-grid reveal-stagger">
            <article className="learning-network-card">
              <div className="learning-network-icon student-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="m3 9 9-5 9 5-9 5-9-5Z" />
                  <path d="M7 11v5c2.8 2.4 7.2 2.4 10 0v-5M21 10v6" />
                </svg>
              </div>
              <span className="learning-network-kicker">For Students</span>
              <h3>Build exam-ready foundations</h3>
              <p>Review structured systems, practise high-yield questions, and connect mechanisms to clinical presentations.</p>
              <button type="button" onClick={onNavigateToQuizzes}>Explore question banks <span aria-hidden="true">→</span></button>
            </article>

            <article className="learning-network-card">
              <div className="learning-network-icon clinician-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M6 3h12v18H6z" />
                  <path d="M9 7h6M9 11h6M9 15h3M16 3v4" />
                </svg>
              </div>
              <span className="learning-network-kicker">For Clinicians</span>
              <h3>Keep decisions evidence-led</h3>
              <p>Use concise algorithms, case debriefs, and updated reference material when time and clarity matter most.</p>
              <button type="button" onClick={onNavigateToArticles}>Read clinical guides <span aria-hidden="true">→</span></button>
            </article>

            <article className="learning-network-card">
              <div className="learning-network-icon educator-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
                  <path d="M8 6h8M8 10h8" />
                </svg>
              </div>
              <span className="learning-network-kicker">For Educators</span>
              <h3>Share knowledge that lasts</h3>
              <p>Contribute practical teaching resources and help shape a trusted, open clinical learning community.</p>
              <button type="button" onClick={onNavigateToAbout}>Meet the MedCore team <span aria-hidden="true">→</span></button>
            </article>
          </div>
        </div>
      </section>

      {/* =========================================================================
          4.75 TODAY'S MEDICAL NEWS
          ========================================================================= */}
      <section className="daily-news-section reveal-on-scroll">
        <div className="pomaii-section-container">
          <div className="daily-news-heading">
            <div>
              <span className="hiw-label">Worldwide Information Hub</span>
              <h2>Today&apos;s Medical News</h2>
            </div>
            <button type="button" className="daily-news-more-btn" onClick={onNavigateToInfoHub}>
              More News
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </button>
          </div>
          {dailyNewsItem && (
            <article
              className="daily-news-feature-card"
              key={dailyNewsItem.id}
              role="button"
              tabIndex={0}
              onClick={(event) => {
                if ((event.target as HTMLElement).closest('button, a')) return;
                onNavigateToInfoHub();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onNavigateToInfoHub();
                }
              }}
            >
              <div className="daily-news-feature-media">
                <img
                  src={dailyNewsItem.imageUrl || '/images/cardio-heart.jpg'}
                  alt=""
                  loading="lazy"
                  onError={(event) => {
                    event.currentTarget.src = '/images/cardio-heart.jpg';
                  }}
                />
                <div className="daily-news-feature-media-overlay" />
                <span className="daily-news-feature-label">Featured update</span>
              </div>
              <div className="daily-news-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
                  <path d="M8 6h8M8 10h6" />
                </svg>
              </div>
              <div className="daily-news-feature-content">
                <div className="daily-news-meta">
                  <span>{dailyNewsItem.source}</span>
                  <time>{dailyNewsItem.time || 'Today'}</time>
                </div>
                <h3>{dailyNewsItem.headline}</h3>
                <p>{dailyNewsItem.description || 'Stay informed with a concise daily view of the medical developments shaping clinical practice and health policy.'}</p>
              </div>
              <button type="button" className="daily-news-read-btn" onClick={onNavigateToInfoHub}>
                Open Information Hub
                <span aria-hidden="true">→</span>
              </button>
              {medicalNews.length > 1 && (
                <div className="daily-news-carousel-controls" aria-label="Medical news carousel controls">
                  <button
                    type="button"
                    className="daily-news-carousel-arrow"
                    onClick={() => setDailyNewsIndex((current) => (current - 1 + Math.min(medicalNews.length, 3)) % Math.min(medicalNews.length, 3))}
                    aria-label="Previous medical news story"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polyline points="15 18 9 12 15 6" />
                    </svg>
                  </button>
                  <div className="daily-news-carousel-dots">
                    {medicalNews.slice(0, 3).map((item, index) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`daily-news-carousel-dot ${index === dailyNewsIndex ? 'active' : ''}`}
                        onClick={() => setDailyNewsIndex(index)}
                        aria-label={`Show medical news story ${index + 1}`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    className="daily-news-carousel-arrow"
                    onClick={() => setDailyNewsIndex((current) => (current + 1) % Math.min(medicalNews.length, 3))}
                    aria-label="Next medical news story"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                </div>
              )}
            </article>
          )}
        </div>
      </section>

      {/* =========================================================================
          5. CLINICAL STORIES & GUIDES (Matches "Travel Stories & Guides")
          ========================================================================= */}
      <section className="pomaii-stories-section">
        <div className="pomaii-section-container">
          <div className="stories-two-column-layout">
            {/* Left Box: Sage promotional card */}
            <div className="stories-callout-card">
              <span className="callout-eyebrow">Need Clinical Insights?</span>
              <h2 className="callout-heading">Clinical Pearls &amp; High-Yield Guides</h2>
              <p className="callout-description">
                Get diagnostic pearls, case debriefs, and step-by-step algorithms directly from academic clinicians and peer-reviewers.
              </p>
              <button type="button" className="callout-action-btn" onClick={onNavigateToArticles}>
                <span>Read Clinical Guides</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>
            </div>

            {/* Right side: 2 Landscape Story Cards from DB */}
            <div className="story-cards-horizontal-group">
              {(articles.length > 0 ? articles.slice(0, 2) : []).map((storyArticle, idx) => {
                const readTime = getReadTime(storyArticle);
                const bgImage = storyArticle.featuredImageUrl || (idx === 0 ? '/images/cardio-heart.jpg' : '/images/emergency-care.jpg');

                return (
                  <div
                    key={storyArticle.id}
                    className="story-landscape-card"
                    onClick={() => onNavigateToArticleDetail(storyArticle)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onNavigateToArticleDetail(storyArticle);
                      }
                    }}
                  >
                    <div
                      className="story-thumbnail"
                      style={{
                        backgroundImage: `url(${bgImage})`,
                      }}
                    />
                    <div className="story-card-body">
                      <h4>{storyArticle.title}</h4>
                      <span className="story-read-time">{readTime}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          6. WIDE FEATURED PROMO BANNER (With Clean Medical Vector Badge)
          ========================================================================= */}
      <section className="pomaii-promo-banner-section reveal-on-scroll">
        <div className="pomaii-section-container">
          <div className="wide-forest-banner">
            <div
              className="banner-left-scenic"
              style={{ backgroundImage: `url('/images/hero-nature.jpg')` }}
            />
            <div className="banner-content-right">
              <span className="banner-special-offer-tag">
                <span>SPECIAL CLINICAL MODULE</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M12 2L2 7l10 5 10-5-10-5z" />
                  <path d="M2 17l10 5 10-5" />
                  <path d="M2 12l10 5 10-5" />
                </svg>
              </span>
              <h2 className="banner-title">
                Master Your Board Exams &amp; Clinical Rotations
              </h2>
              <p className="banner-description">
                Comprehensive USMLE Step question banks, verified clinical case debriefs, and evidence-based reviews.
              </p>
              <button
                type="button"
                className="banner-cta-orange-btn"
                onClick={onNavigateToQuizzes}
              >
                <span>Discover Modules</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          6.5 HOW MEDCORE WORKS (Clinical Learning & Practice Pathways)
          ========================================================================= */}
      <section className="how-it-works-section reveal-on-scroll">
        <div className="pomaii-section-container">
          <div className="hiw-header">
            <span className="hiw-label">Structured Clinical Pathway</span>
            <h2 className="hiw-title">How MedCore Empowers Your Learning</h2>
            <p className="hiw-desc">
              From foundational medical knowledge to bedside diagnostic mastery, follow our evidence-based three-step continuum.
            </p>
          </div>

          <div className="hiw-steps-grid reveal-stagger">
            {/* Step 1 */}
            <div className="hiw-step-card">
              <div className="hiw-step-top">
                <span className="hiw-step-number">STEP 01</span>
                <div className="hiw-step-icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2v6"/><path d="M18 2v6"/><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M9 12h6"/><path d="M9 16h6"/></svg></div>
              </div>
              <h3 className="hiw-step-heading">Discover &amp; Explore</h3>
              <p className="hiw-step-text">
                Browse open-access clinical guides across Cardiology, Neurology, Pediatrics, and Surgical Anatomy curated by academic clinicians.
              </p>
              <div className="hiw-step-feature-tag">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>Zero paywalls, 100% peer-reviewed</span>
              </div>
            </div>

            {/* Step 2 */}
            <div className="hiw-step-card">
              <div className="hiw-step-top">
                <span className="hiw-step-number">STEP 02</span>
                <div className="hiw-step-icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-1.16z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-1.16z"/></svg></div>
              </div>
              <h3 className="hiw-step-heading">Synthesize &amp; Learn</h3>
              <p className="hiw-step-text">
                Study high-yield differential diagnostic algorithms, ECG interpretation pearls, and operative theater techniques with interactive visuals.
              </p>
              <div className="hiw-step-feature-tag">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>Evidence-based clinical guidelines</span>
              </div>
            </div>

            {/* Step 3 */}
            <div className="hiw-step-card">
              <div className="hiw-step-top">
                <span className="hiw-step-number">STEP 03</span>
                <div className="hiw-step-icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg></div>
              </div>
              <h3 className="hiw-step-heading">Practice &amp; Master</h3>
              <p className="hiw-step-text">
                Test diagnostic recall with USMLE-aligned question banks and case challenges. Receive instant rationales for every option.
              </p>
              <div className="hiw-step-feature-tag">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>Diagnostic case simulations</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          7. METRICS & TRUST STATS STRIP (Clean Vector SVG Icons)
          ========================================================================= */}
      <section className="pomaii-stats-strip-section reveal-on-scroll">
        <div className="pomaii-section-container">
          <div className="stats-inner-wrapper">
            <div className="stats-items-row reveal-stagger">
              <div className="stat-pill-item">
                <div className="stat-icon-wrapper">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#00285b" strokeWidth="2">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                  </svg>
                </div>
                <div className="stat-text-meta">
                  <strong>
                    <AnimatedCounter
                      value={counts.topics}
                      suffix="+"
                    />
                  </strong>
                  <span>Clinical Topics</span>
                </div>
              </div>

              <div className="stat-pill-item">
                <div className="stat-icon-wrapper">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#00285b" strokeWidth="2">
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="14" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                  </svg>
                </div>
                <div className="stat-text-meta">
                  <strong>
                    <AnimatedCounter
                      value={counts.subjects}
                      suffix=""
                    />
                  </strong>
                  <span>Medical Specialties</span>
                </div>
              </div>

              <div className="stat-pill-item">
                <div className="stat-icon-wrapper">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#00285b" strokeWidth="2">
                    <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                </div>
                <div className="stat-text-meta">
                  <strong>
                    <AnimatedCounter
                      value={counts.articles}
                      suffix="+"
                    />
                  </strong>
                  <span>Published Guides</span>
                </div>
              </div>

              <div className="stat-pill-item">
                <div className="stat-icon-wrapper">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#00285b" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </div>
                <div className="stat-text-meta">
                  <strong>
                    <AnimatedCounter
                      value={userCount}
                      suffix="+"
                    />
                  </strong>
                  <span>Registered Learners</span>
                </div>
              </div>
            </div>

            {/* Social Icons Right */}
            <div className="social-links-row">
              <span className="social-label">Follow Us</span>
              <div className="social-icon-bubbles">
                <a
                  href="https://www.instagram.com/med_core03?mdxt=NjN0cWt2OXp3czU="
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="social-bubble"
                  title="MedCore Instagram"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                  </svg>
                </a>
                <a
                  href="https://www.linkedin.com/company/medcore-srilanka/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn"
                  className="social-bubble"
                  title="MedCore LinkedIn"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
                  </svg>
                </a>
                <a
                  href="mailto:med03core@gmail.com"
                  aria-label="Email Us"
                  className="social-bubble"
                  title="Email MedCore"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          8. MULTI-COLUMN FOOTER
          ========================================================================= */}
      <footer className="pomaii-main-footer reveal-on-scroll">
        <div className="pomaii-section-container">
          <div className="footer-columns-grid">
            {/* Col 1: Brand & Bio */}
            <div className="footer-brand-column">
              <div
                className="footer-logo-row"
                onClick={() => {
                  if (onNavigateHome) {
                    onNavigateHome();
                  }
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                role="button"
                tabIndex={0}
                style={{ cursor: 'pointer' }}
                aria-label="Navigate to MedCore Home"
              >
                <div className="footer-brand-icon">
                  <img src="/medcore-logo.png" alt="MedCore Logo" className="footer-brand-logo-img" />
                </div>
                <div>
                  <h3 className="footer-brand-title">MedCore</h3>
                  <span className="footer-brand-tagline">Explore. Learn. Discover.</span>
                </div>
              </div>
              <p className="footer-brand-bio">
                We bring you closer to the world's most authoritative clinical knowledge, evidence-based guides, and verified learning materials.
              </p>
            </div>

            {/* Col 2: Company */}
            <div className="footer-links-column">
              <h4 className="footer-column-heading">Company</h4>
              <ul className="footer-links-list">
                <li><button type="button" onClick={onNavigateToAbout}>About Us</button></li>
                <li><button type="button" onClick={onNavigateToArticles}>Clinical Library</button></li>
                <li><button type="button" onClick={onNavigateToAbout}>Editorial Board</button></li>
                <li><button type="button" onClick={onNavigateToContact}>Contact Us</button></li>
              </ul>
            </div>

            {/* Col 3: Support & Resources */}
            <div className="footer-links-column">
              <h4 className="footer-column-heading">Support</h4>
              <ul className="footer-links-list">
                <li><button type="button" onClick={onNavigateToQuizzes}>Clinical Quizzes</button></li>
                <li><button type="button" onClick={onNavigateToSubjects}>Specialty Guides</button></li>
                <li><button type="button" onClick={onNavigateToContact}>Help Center</button></li>
                <li><button type="button" onClick={onNavigateToContact}>Terms &amp; Conditions</button></li>
              </ul>
            </div>

            {/* Col 4: Top Specialties */}
            <div className="footer-links-column">
              <h4 className="footer-column-heading">Specialties</h4>
              <ul className="footer-links-list">
                {subjects.length > 0 ? (
                  subjects.slice(0, 4).map((sub) => (
                    <li key={sub.id}>
                      <button type="button" onClick={() => onNavigateToSubjectDetail(sub)}>
                        {sub.title}
                      </button>
                    </li>
                  ))
                ) : (
                  <>
                    <li><button type="button" onClick={onNavigateToSubjects}>Cardiovascular</button></li>
                    <li><button type="button" onClick={onNavigateToSubjects}>Neurology &amp; Spine</button></li>
                    <li><button type="button" onClick={onNavigateToSubjects}>Surgical Anatomy</button></li>
                    <li><button type="button" onClick={onNavigateToSubjects}>Emergency Medicine</button></li>
                  </>
                )}
              </ul>
            </div>

            {/* Col 5: Newsletter */}
            <div className="footer-newsletter-column">
              <div className="footer-newsletter-header-row">
                <h4 className="footer-column-heading">Newsletter</h4>
                <span className="newsletter-coming-soon-badge">Coming Soon</span>
              </div>
              <p className="newsletter-explainer">
                Subscribe for weekly clinical pearls, high-yield summaries, and updates.
              </p>
              {newsletterSubscribed ? (
                <div className="newsletter-success-msg newsletter-coming-soon-box">
                  <div className="newsletter-cs-badge-pill">
                    <span className="newsletter-cs-pulse" />
                    <span>COMING SOON</span>
                  </div>
                  <p className="newsletter-cs-text">
                    MedCore Weekly Clinical Pearls &amp; Summaries newsletter is currently under development. Stay tuned!
                  </p>
                </div>
              ) : (
                <form className="footer-newsletter-form" onSubmit={handleNewsletterSubmit}>
                  <input
                    type="email"
                    placeholder="Enter your email"
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    required
                  />
                  <button type="submit" className="footer-newsletter-btn">
                    Subscribe
                  </button>
                </form>
              )}
            </div>
          </div>

          <div className="footer-bottom-copyright-row">
            <p>&copy; {new Date().getFullYear()} MedCore Medical Platform. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

