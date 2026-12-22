/** Every failed API call answers with this body. */
export interface ApiErrorBody {
  error: { code: string; message: string };
}

/** Every successful API call wraps its result in `data`. */
export interface ApiDataBody<T> {
  data: T;
}
