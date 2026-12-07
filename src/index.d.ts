export type HappyWanRatio = 'adaptive' | '21:9' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16';
export type HappyWanResolution = '480P' | '720P' | '1080P' | '480p' | '720p' | '1080p';
export type HappyWanTaskType = 'auto' | 'reference' | 'edit' | 'extend';

export interface HappyWanInput {
  model?: 'happywan' | 'happywan-preview';
  prompt: string;
  resolution?: HappyWanResolution;
  ratio?: HappyWanRatio;
  duration?: number;
  audio?: boolean;
  first_frame_url?: string;
  image_url?: string;
  last_frame_url?: string;
  reference_image_urls?: string[];
  reference_video_urls?: string[];
  reference_audio_urls?: string[];
  reference_task_type?: HappyWanTaskType;
  output_format?: 'mp4' | 'mov';
  return_last_frame?: boolean;
}

export interface HappyWanClientOptions {
  apiKey?: string;
  baseUrl?: string;
  pollIntervalMs?: number;
  timeoutMs?: number;
  onProgress?: (event: { taskId: string; state: string; raw: unknown }) => void;
}

export declare const HAPPYWAN_RATIOS: readonly HappyWanRatio[];
export declare const HAPPYWAN_RESOLUTIONS: readonly ['480P', '720P', '1080P'];
export declare const HAPPYWAN_TASK_TYPES: readonly HappyWanTaskType[];
export declare const DEFAULT_BASE_URL: string;

export declare class HappyWanValidationError extends Error {}

export declare function validateHappyWanPayload(input: HappyWanInput): Record<string, unknown>;
export declare function createHappyWanTask(
  input: HappyWanInput,
  options?: HappyWanClientOptions,
): Promise<{ taskId: string; raw: unknown }>;
export declare function getHappyWanTask(
  taskId: string,
  options?: HappyWanClientOptions,
): Promise<Record<string, unknown>>;
export declare function generateHappyWanVideo(
  input: HappyWanInput,
  options?: HappyWanClientOptions,
): Promise<{ taskId: string; state: string; videoUrl?: string; raw: unknown }>;
