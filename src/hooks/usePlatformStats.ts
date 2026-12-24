import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';

export interface PlatformStats {
  articles: number;
  subjects: number;
  topics: number;
  learners: number;
  loading: boolean;
  refresh: () => Promise<void>;
}

export function usePlatformStats(): PlatformStats {
  const [stats, setStats] = useState<{
    articles: number;
    subjects: number;
    topics: number;
    learners: number;
    loading: boolean;
  }>({
    articles: 0,
    subjects: 0,
    topics: 0,
    learners: 0,
    loading: true,
  });

  const fetchStats = useCallback(async (forceRefresh = false) => {
    const CACHE_KEY = 'medcore_platform_stats_cache';
    const TTL_MS = 10 * 60 * 1000;

    if (!forceRefresh && typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Date.now() - parsed.timestamp < TTL_MS) {
            setStats({
              topics: parsed.topics ?? 0,
              subjects: parsed.subjects ?? 0,
              articles: parsed.articles ?? 0,
              learners: parsed.learners ?? 0,
              loading: false,
            });
            return;
          }
        }
      } catch {
        // Ignore storage read errors
      }
    }

    try {
      const [topicsRes, subjectsRes, articlesRes, profilesRes] = await Promise.allSettled([
        supabase.from('topics').select('id', { count: 'exact', head: true }),
        supabase.from('subjects').select('id', { count: 'exact', head: true }),
        supabase.from('articles').select('id', { count: 'exact', head: true }).eq('status', 'PUBLISHED'),
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
      ]);

      const topics = topicsRes.status === 'fulfilled' && topicsRes.value.count !== null ? topicsRes.value.count : 0;
      const subjects = subjectsRes.status === 'fulfilled' && subjectsRes.value.count !== null ? subjectsRes.value.count : 0;
      const articles = articlesRes.status === 'fulfilled' && articlesRes.value.count !== null ? articlesRes.value.count : 0;
      const learners = profilesRes.status === 'fulfilled' && profilesRes.value.count !== null ? profilesRes.value.count : 0;

      setStats({
        topics,
        subjects,
        articles,
        learners,
        loading: false,
      });

      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            CACHE_KEY,
            JSON.stringify({ topics, subjects, articles, learners, timestamp: Date.now() }),
          );
        } catch {
          // Ignore quota errors
        }
      }
    } catch (err) {
      console.warn('Failed to load platform stats from Supabase:', err);
      setStats((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    fetchStats(false);

    const handleRefresh = () => fetchStats(true);
    window.addEventListener('medcore:articles-updated', handleRefresh);
    window.addEventListener('medcore:subjects-updated', handleRefresh);
    window.addEventListener('medcore:topics-updated', handleRefresh);

    return () => {
      window.removeEventListener('medcore:articles-updated', handleRefresh);
      window.removeEventListener('medcore:subjects-updated', handleRefresh);
      window.removeEventListener('medcore:topics-updated', handleRefresh);
    };
  }, [fetchStats]);

  return {
    ...stats,
    refresh: fetchStats,
  };
}
