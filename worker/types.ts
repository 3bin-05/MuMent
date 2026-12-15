export interface Env {
  ASSETS?: { fetch(request: Request): Promise<Response> };
  FIREBASE_PROJECT_ID?: string;
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  CLOUDINARY_UPLOAD_PRESET?: string;
  ENVIRONMENT?: string;
  APP_ORIGIN?: string;
}

export interface RequestContext {
  requestId: string;
  env: Env;
  nowMs: number;
}
