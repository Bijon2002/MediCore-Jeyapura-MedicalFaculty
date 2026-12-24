export type ArticleStatus = 'DRAFT' | 'PUBLISHED';
export type ArticleType = 'ARTICLE' | 'NOTE';
export type UserRole = 'STUDENT' | 'MEDICAL_REVIEWER' | 'ADMIN';

export interface AuthorSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
}

export interface ArticleSubjectSummary {
  id: string;
  title: string;
  slug: string;
}

export interface ArticleTopicSummary {
  id: string;
  subjectId?: string;
  title: string;
  slug: string;
}

export interface Article {
  id: string;
  title: string;
  slug: string;
  content: string;
  summary?: string | null;
  featuredImageUrl?: string | null;
  isFeatured?: boolean;
  status: ArticleStatus;
  type?: ArticleType;
  publishedAt?: string | Date | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  authorId: string;
  author?: AuthorSummary;
  subjectId?: string | null;
  topicId?: string | null;
  subject?: ArticleSubjectSummary | null;
  topic?: ArticleTopicSummary | null;
}

export interface CreateArticleInput {
  title: string;
  content: string;
  summary?: string;
  featuredImageUrl?: string | null;
  isFeatured?: boolean;
  status?: ArticleStatus;
  type?: ArticleType;
  slug?: string;
  subjectId?: string | null;
  topicId?: string | null;
}

export interface UpdateArticleInput {
  title?: string;
  content?: string;
  summary?: string;
  featuredImageUrl?: string | null;
  isFeatured?: boolean;
  status?: ArticleStatus;
  type?: ArticleType;
  slug?: string;
  subjectId?: string | null;
  topicId?: string | null;
}

export interface QueryArticleParams {
  status?: ArticleStatus;
  type?: ArticleType;
  search?: string;
  page?: number;
  limit?: number;
  subjectId?: string;
  topicId?: string;
}

export interface ArticleListMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ArticleListResponse {
  data: Article[];
  meta: ArticleListMeta;
}

export interface ApiErrorDetail {
  message: string | string[];
  error?: string;
  statusCode?: number;
}

export interface ApiErrorResponse {
  statusCode: number;
  timestamp: string;
  path: string;
  error: ApiErrorDetail | string;
}
