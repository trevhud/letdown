import Replicate from 'replicate';
import { injectable } from 'tsyringe';
import {
  buildProfilePicturePrompt,
  buildCoverPhotoPrompt,
  buildFeaturedPhotoPrompt,
  generateWithReplicateSDK,
} from '@/lib/image-generation-shared';

@injectable()
export class ReplicateImageGenerator {
  private replicate: Replicate;

  constructor() {
    this.replicate = new Replicate({
      auth: process.env.REPLICATE_API_KEY!,
      useFileOutput: false, // Return URLs instead of ReadableStream
    });
  }

  async generateImage(prompt: string): Promise<string> {
    // Use shared utility for consistent image generation logic
    return generateWithReplicateSDK(this.replicate, prompt, {
      outputFormat: 'webp',
    });
  }

  /**
   * Generate a profile picture for a Facebook page (720x720px, square, logo-style)
   * Uses shared prompt builder for consistency
   */
  async generateProfilePicture(
    pageName: string,
    category: string
  ): Promise<string> {
    const prompt = buildProfilePicturePrompt(pageName, category);
    return this.generateImage(prompt);
  }

  /**
   * Generate a cover photo for a Facebook page (820x360px, 16:9 ratio)
   * Uses shared prompt builder for consistency
   */
  async generateCoverPhoto(
    pageName: string,
    category: string
  ): Promise<string> {
    const prompt = buildCoverPhotoPrompt(pageName, category);
    return this.generateImage(prompt);
  }

  /**
   * Generate featured photos for a Facebook page (3-5 additional images)
   * Uses shared prompt builder for consistency
   */
  async generateFeaturedPhotos(
    pageName: string,
    category: string,
    count: number = 3
  ): Promise<string[]> {
    const photos: string[] = [];

    for (let i = 0; i < count; i++) {
      const prompt = buildFeaturedPhotoPrompt(pageName, category, i);
      const url = await this.generateImage(prompt);
      photos.push(url);

      // Rate limiting: small delay between generations
      if (i < count - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    return photos;
  }
}
