export interface ApiErrorResponse {
  status: number;
  code: string;
  message: string;
  path?: string;
  details?: Record<string, string | string[]>;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
  meta?: PaginationMeta;
}
