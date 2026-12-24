import { supabase } from '../../lib/supabase';
import { ApiCache } from '../utils/api-cache';
import type {
  Subject,
  SubjectListResponse,
  CreateSubjectInput,
  UpdateSubjectInput,
  QuerySubjectParams,
} from '../types/subject.types';

export class SubjectsApiClient {
  private static cache = new ApiCache('subjects', 10 * 60 * 1000); // 10 minutes

  private static normalizeSubject(raw: Record<string, unknown>): Subject {
    return {
      ...(raw as unknown as Subject),
      iconUrl: (raw.iconUrl ?? raw.icon_url) as string | null | undefined,
      notes: (raw.notes) as string | null | undefined,
      orderIndex: Number(raw.orderIndex ?? raw.order_index ?? 0),
      createdAt: (raw.createdAt ?? raw.created_at) as string | Date,
      updatedAt: (raw.updatedAt ?? raw.updated_at) as string | Date,
    };
  }

  /**
   * Retrieves a paginated list of subjects sorted by orderIndex.
   */
  static async getSubjects(
    params?: QuerySubjectParams,
    _token?: string,
  ): Promise<SubjectListResponse> {
    const cacheKey = JSON.stringify(params || {});
    const cached = this.cache.get<SubjectListResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const page = params?.page ? Number(params.page) : 1;
    const limit = params?.limit ? Number(params.limit) : 20;
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('subjects')
      .select('id, title, slug, description, notes, icon_url, order_index, created_at, updated_at, topics(id, title, slug, order_index)', { count: 'exact' });

    if (params?.search) {
      query = query.ilike('title', `%${params.search}%`);
    }

    query = query.order('order_index', { ascending: true }).range(from, to);

    const { data, count, error } = await query;
    if (error) {
      throw new Error(error.message);
    }

    const total = count || 0;
    const totalPages = Math.ceil(total / limit);

    const result: SubjectListResponse = {
      data: (data || []).map((subject) => this.normalizeSubject(subject as Record<string, unknown>)),
      meta: {
        total,
        page,
        limit,
        totalPages,
      },
    };

    this.cache.set(cacheKey, result);
    return result;
  }

  static clearCache(): void {
    this.cache.clear();
  }

  private static notifySubjectsUpdated(): void {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('medcore:subjects-updated'));
    }
  }

  /**
   * Retrieves a single subject by its URL slug.
   */
  static async getSubjectBySlug(
    slug: string,
    _token?: string,
  ): Promise<Subject> {
    const cacheKey = `slug_${slug}`;
    const cached = this.cache.get<Subject>(cacheKey);
    if (cached) {
      return cached;
    }

    const { data, error } = await supabase
      .from('subjects')
      .select('id, title, slug, description, notes, icon_url, order_index, created_at, updated_at, topics(id, title, slug, order_index)')
      .eq('slug', slug)
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Subject not found');
    }

    const normalized = this.normalizeSubject(data as Record<string, unknown>);
    this.cache.set(cacheKey, normalized);
    return normalized;
  }

  /**
   * Retrieves a single subject by its UUID ID.
   */
  static async getSubjectById(
    id: string,
    _token?: string,
  ): Promise<Subject> {
    const cacheKey = `id_${id}`;
    const cached = this.cache.get<Subject>(cacheKey);
    if (cached) {
      return cached;
    }

    const { data, error } = await supabase
      .from('subjects')
      .select('id, title, slug, description, notes, icon_url, order_index, created_at, updated_at, topics(id, title, slug, order_index)')
      .eq('id', id)
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Subject not found');
    }

    const normalized = this.normalizeSubject(data as Record<string, unknown>);
    this.cache.set(cacheKey, normalized);
    return normalized;
  }

  /**
   * Creates a new subject.
   */
  static async createSubject(
    data: CreateSubjectInput,
    _token?: string,
  ): Promise<Subject> {
    const { data: inserted, error } = await supabase
      .from('subjects')
      .insert({
        title: data.title,
        slug: data.slug,
        description: data.description || null,
        notes: data.notes || null,
        icon_url: data.iconUrl || null,
        order_index: data.orderIndex ?? 0,
      })
      .select('*, topics(*)')
      .single();

    if (error || !inserted) {
      throw new Error(error?.message || 'Failed to create subject');
    }

    this.clearCache();
    this.notifySubjectsUpdated();
    return this.normalizeSubject(inserted as Record<string, unknown>);
  }

  /**
   * Updates an existing subject.
   */
  static async updateSubject(
    id: string,
    data: UpdateSubjectInput,
    _token?: string,
  ): Promise<Subject> {
    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (data.title !== undefined) updatePayload.title = data.title;
    if (data.slug !== undefined) updatePayload.slug = data.slug;
    if (data.description !== undefined) updatePayload.description = data.description;
    if (data.notes !== undefined) updatePayload.notes = data.notes;
    if (data.iconUrl !== undefined) updatePayload.icon_url = data.iconUrl;
    if (data.orderIndex !== undefined) updatePayload.order_index = data.orderIndex;

    const { data: updated, error } = await supabase
      .from('subjects')
      .update(updatePayload)
      .eq('id', id)
      .select('*, topics(*)')
      .single();

    if (error || !updated) {
      throw new Error(error?.message || 'Failed to update subject');
    }

    this.clearCache();
    this.notifySubjectsUpdated();
    return this.normalizeSubject(updated as Record<string, unknown>);
  }

  /**
   * Deletes a subject by ID.
   */
  static async deleteSubject(
    id: string,
    _token?: string,
  ): Promise<{ message: string }> {
    const { error } = await supabase
      .from('subjects')
      .delete()
      .eq('id', id);

    if (error) {
      throw new Error(error.message);
    }
    this.clearCache();
    this.notifySubjectsUpdated();

    return { message: 'Subject deleted successfully' };
  }
}
