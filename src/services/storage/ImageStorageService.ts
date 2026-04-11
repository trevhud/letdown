import { supabaseAdmin } from '@/lib/supabase';
import { injectable } from 'tsyringe';

@injectable()
export class ImageStorageService {
  private bucketName = 'post-images';

  /**
   * Download image from a temporary URL and upload to Supabase Storage
   * @param imageUrl - Temporary image URL (e.g., from Replicate)
   * @param slug - Post slug for filename
   * @returns Permanent Supabase Storage public URL
   */
  async downloadAndStore(imageUrl: string, slug: string): Promise<string> {
    try {
      // Download image from temporary URL
      console.log(`Downloading image from: ${imageUrl}`);
      const response = await fetch(imageUrl);

      if (!response.ok) {
        throw new Error(
          `Failed to download image: ${response.status} ${response.statusText}`
        );
      }

      const blob = await response.blob();
      console.log(`Downloaded image: ${blob.size} bytes, type: ${blob.type}`);

      // Determine file extension from MIME type
      const extension = this.getExtensionFromMimeType(blob.type);
      const filename = `${slug}-${Date.now()}.${extension}`;

      // Upload to Supabase Storage
      console.log(`Uploading to Supabase Storage: ${filename}`);
      const { data, error } = await supabaseAdmin.storage
        .from(this.bucketName)
        .upload(filename, blob, {
          contentType: blob.type,
          cacheControl: '31536000', // 1 year cache
          upsert: false, // Don't overwrite existing files
        });

      if (error) {
        throw new Error(
          `Failed to upload to Supabase Storage: ${error.message}`
        );
      }

      // Get public URL
      const { data: publicUrlData } = supabaseAdmin.storage
        .from(this.bucketName)
        .getPublicUrl(filename);

      const publicUrl = publicUrlData.publicUrl;
      console.log(`Image stored permanently at: ${publicUrl}`);

      return publicUrl;
    } catch (error) {
      const err = error as Error;
      console.error('Error in downloadAndStore:', err);
      throw new Error(`Failed to download and store image: ${err.message}`);
    }
  }

  /**
   * Get file extension from MIME type
   */
  private getExtensionFromMimeType(mimeType: string): string {
    const mimeToExt: { [key: string]: string } = {
      'image/webp': 'webp',
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
    };

    return mimeToExt[mimeType.toLowerCase()] || 'webp';
  }

  /**
   * Delete an image from Supabase Storage
   * @param publicUrl - The public URL of the image to delete
   */
  async deleteImage(publicUrl: string): Promise<void> {
    try {
      // Extract filename from public URL
      const filename = publicUrl.split('/').pop();
      if (!filename) {
        throw new Error('Invalid public URL');
      }

      const { error } = await supabaseAdmin.storage
        .from(this.bucketName)
        .remove([filename]);

      if (error) {
        throw new Error(`Failed to delete image: ${error.message}`);
      }

      console.log(`Deleted image: ${filename}`);
    } catch (error) {
      console.error('Error deleting image:', error);
      throw error;
    }
  }
}
