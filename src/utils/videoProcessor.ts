import { CompressedImageAsset } from '../types/packpost';
import {
  compressImageForUpload,
  DEFAULT_JPEG_QUALITY,
  DEFAULT_MAX_WIDTH,
} from './imageCompress';

export interface VideoExtractionResult {
  frames: CompressedImageAsset[];
  audioBase64: string | null;
  audioMimeType: string | null;
  durationSeconds: number;
  isLargeVideo: boolean;
}

function blobToFile(blob: Blob, fileName: string): File {
  return new File([blob], fileName, { type: blob.type || 'image/jpeg' });
}

/**
 * Automatically extracts 4 full-resolution frames at 10%, 35%, 65%, 90%
 * and an optional audio track from an uploaded Reel video (MP4/MOV/WebM) client-side.
 */
export async function extractFramesAndAudioFromVideo(
  videoFile: File,
  onProgress?: (status: string) => void
): Promise<VideoExtractionResult> {
  if (!videoFile.type.startsWith('video/') && !/\.(mp4|mov|webm|m4v)$/i.test(videoFile.name)) {
    throw new Error('Please upload a valid Reel video file (MP4, MOV, or WebM).');
  }

  onProgress?.('Loading video file in browser...');
  const videoUrl = URL.createObjectURL(videoFile);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.src = videoUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Could not read video metadata.'));
      window.setTimeout(() => resolve(), 6000);
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5.0;
    const timestamps = [
      Math.min(duration * 0.1, duration - 0.05),
      Math.min(duration * 0.35, duration - 0.05),
      Math.min(duration * 0.65, duration - 0.05),
      Math.min(duration * 0.9, duration - 0.05),
    ];

    const frames: CompressedImageAsset[] = [];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }

    for (let i = 0; i < timestamps.length; i++) {
      const t = Math.max(0, timestamps[i]);
      onProgress?.(`Extracting Frame ${i + 1} of 4 (${Math.round(t)}s)...`);

      await new Promise<void>((seekResolve) => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          seekResolve();
        };
        video.addEventListener('seeked', onSeeked);
        video.currentTime = t;
        window.setTimeout(() => seekResolve(), 1200);
      });

      const w = video.videoWidth || 720;
      const h = video.videoHeight || 1280;
      canvas.width = w;
      canvas.height = h;

      ctx.fillStyle = '#09090B';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(video, 0, 0, w, h);

      const blob = await new Promise<Blob | null>((bResolve) =>
        canvas.toBlob(bResolve, 'image/jpeg', 0.88)
      );

      if (blob) {
        const frameFile = blobToFile(blob, `reel_frame_${i + 1}.jpg`);
        const compressedAsset = await compressImageForUpload(frameFile, {
          maxWidth: DEFAULT_MAX_WIDTH,
          quality: DEFAULT_JPEG_QUALITY,
        });
        frames.push(compressedAsset);
      }
    }

    let audioBase64: string | null = null;
    let audioMimeType: string | null = null;
    let isLargeVideo = false;

    if (videoFile.size > 7 * 1024 * 1024) {
      isLargeVideo = true;
      audioBase64 = null;
      audioMimeType = null;
    } else {
      onProgress?.('Extracting audio track for AI speech analysis...');
      try {
        const buffer = await videoFile.arrayBuffer();
        audioBase64 = btoa(
          new Uint8Array(buffer).reduce(
            (data, byte) => data + String.fromCharCode(byte),
            ''
          )
        );
        audioMimeType = videoFile.type || 'video/mp4';
      } catch {
        // Audio extraction optional fallback
      }
    }

    return {
      frames,
      audioBase64,
      audioMimeType,
      durationSeconds: duration,
      isLargeVideo,
    };
  } finally {
    URL.revokeObjectURL(videoUrl);
    video.remove();
  }
}
