import { getImagesBucket } from '@/lib/cloudflare';
import { injectable } from 'tsyringe';

@injectable()
export class ImageStorageService {
  /**
   * Store an image (either a data:image/...;base64,... URI from Workers AI FLUX.2
   * or a remote URL from Wikimedia Commons) permanently in Cloudflare R2.
   */
  async downloadAndStore(imageUrl: string, slug: string): Promise<string> {
    try {
      let bytes: ArrayBuffer | Uint8Array;
      let contentType = 'image/webp';

      if (imageUrl.startsWith('data:')) {
        const match = imageUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (!match) {
          throw new Error('Invalid base64 data URI');
        }
        contentType = match[1];
        const binary = atob(match[2]);
        const arr = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          arr[i] = binary.charCodeAt(i);
        }
        bytes = arr;
      } else {
        console.log(`Downloading image from: ${imageUrl}`);
        const response = await fetch(imageUrl);
        if (!response.ok) {
          throw new Error(
            `Failed to download image: ${response.status} ${response.statusText}`
          );
        }
        contentType = response.headers.get('content-type') || 'image/webp';
        bytes = await response.arrayBuffer();
      }

      const extension = this.getExtensionFromMimeType(contentType);
      const filename = `${slug}-${Date.now()}.${extension}`;

      const bucket = await getImagesBucket();
      await bucket.put(filename, bytes, {
        httpMetadata: {
          contentType,
          cacheControl: 'public, max-age=31536000, immutable',
        },
      });

      const publicUrl = `/api/images/${filename}`;
      console.log(`Image stored permanently in R2 at: ${publicUrl}`);
      return publicUrl;
    } catch (error) {
      const err = error as Error;
      console.error('Error in downloadAndStore:', err);
      throw new Error(`Failed to download and store image: ${err.message}`);
    }
  }

  private getExtensionFromMimeType(mimeType: string): string {
    const clean = mimeType.split(';')[0].trim().toLowerCase();
    const mimeToExt: Record<string, string> = {
      'image/webp': 'webp',
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
    };
    return mimeToExt[clean] || 'jpg';
  }

  async deleteImage(publicUrl: string): Promise<void> {
    try {
      const filename = publicUrl.split('/').pop();
      if (!filename) {
        throw new Error('Invalid image URL');
      }
      const bucket = await getImagesBucket();
      await bucket.delete(filename);
    } catch (error) {
      console.error('Error deleting image:', error);
      throw error;
    }
  }
}
