import { injectable } from 'tsyringe';
import {
  buildProfilePicturePrompt,
  buildCoverPhotoPrompt,
  buildFeaturedPhotoPrompt,
} from '@/lib/image-generation-shared';
import { runFluxImage } from '@/lib/ai-gateway';

/**
 * Generates images via Cloudflare Workers AI FLUX.2 Klein 9B (routed through AI Gateway).
 * Kept under the ReplicateImageGenerator class name for DI compatibility.
 */
@injectable()
export class ReplicateImageGenerator {
  async generateImage(prompt: string): Promise<string> {
    return runFluxImage({ prompt, width: 1024, height: 576 });
  }

  async generateProfilePicture(
    pageName: string,
    category: string
  ): Promise<string> {
    const prompt = buildProfilePicturePrompt(pageName, category);
    return runFluxImage({ prompt, width: 768, height: 768 });
  }

  async generateCoverPhoto(
    pageName: string,
    category: string
  ): Promise<string> {
    const prompt = buildCoverPhotoPrompt(pageName, category);
    return runFluxImage({ prompt, width: 1024, height: 512 });
  }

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
    }
    return photos;
  }
}
