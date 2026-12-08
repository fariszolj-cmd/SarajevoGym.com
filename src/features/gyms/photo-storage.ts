import { getSupabaseClient } from '@/lib/supabase';

const bucketName = 'gym-photos';
const maxInputSize = 5 * 1024 * 1024;
const maxOutputSize = 200 * 1024;
const acceptedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const MAX_GYM_PHOTOS = 6;

function encodeWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('This image could not be compressed.'));
      }
    }, 'image/webp', quality);
  });
}

async function compressPhoto(file: File): Promise<Blob> {
  if (!acceptedTypes.has(file.type)) {
    throw new Error(`${file.name}: choose a JPG, PNG, or WebP image.`);
  }
  if (file.size > maxInputSize) {
    throw new Error(`${file.name}: images must be 5 MB or smaller.`);
  }

  const imageBitmap = await createImageBitmap(file);
  try {
    const fitScale = Math.min(1, 1600 / imageBitmap.width, 1600 / imageBitmap.height);
    const canvas = document.createElement('canvas');
    let compressedPhoto: Blob | null = null;

    for (const resizeScale of [1, 0.8]) {
      canvas.width = Math.max(1, Math.round(imageBitmap.width * fitScale * resizeScale));
      canvas.height = Math.max(1, Math.round(imageBitmap.height * fitScale * resizeScale));
      const context = canvas.getContext('2d');
      if (!context) {
        throw new Error('Your browser could not prepare this image for upload.');
      }
      context.drawImage(imageBitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.82, 0.68, 0.54, 0.4]) {
        compressedPhoto = await encodeWebp(canvas, quality);
        if (compressedPhoto.size <= maxOutputSize) {
          return compressedPhoto;
        }
      }
    }

    throw new Error(`${file.name}: this image could not be reduced to 200 KB. Choose a smaller image.`);
  } finally {
    imageBitmap.close();
  }
}

function getStoragePath(photoUrl: string): string | null {
  try {
    const url = new URL(photoUrl);
    const pathPrefix = `/storage/v1/object/public/${bucketName}/`;
    const pathIndex = url.pathname.indexOf(pathPrefix);
    return pathIndex < 0 ? null : decodeURIComponent(url.pathname.slice(pathIndex + pathPrefix.length));
  } catch {
    return null;
  }
}

export async function uploadGymPhotos(files: File[]): Promise<string[]> {
  const client = getSupabaseClient();
  const uploadedUrls: string[] = [];

  try {
    for (const file of files) {
      const compressedPhoto = await compressPhoto(file);
      const path = `${crypto.randomUUID()}.webp`;
      const { error } = await client.storage.from(bucketName).upload(path, compressedPhoto, {
        cacheControl: '31536000',
        contentType: 'image/webp',
        upsert: false,
      });
      if (error) {
        throw new Error(error.message);
      }
      uploadedUrls.push(client.storage.from(bucketName).getPublicUrl(path).data.publicUrl);
    }

    return uploadedUrls;
  } catch (error) {
    await deleteGymPhotos(uploadedUrls).catch(() => undefined);
    throw error;
  }
}

export async function deleteGymPhotos(photoUrls: string[]): Promise<void> {
  const paths = photoUrls.map(getStoragePath).filter((path): path is string => path !== null);
  if (paths.length === 0) {
    return;
  }

  const { error } = await getSupabaseClient().storage.from(bucketName).remove(paths);
  if (error) {
    throw new Error(error.message);
  }
}