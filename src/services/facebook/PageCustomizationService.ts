import { injectable } from 'tsyringe';

const GRAPH_API_VERSION = 'v23.0';

export interface PhotoUploadResult {
  id: string;
  url?: string;
}

export interface PageMetadataUpdate {
  about?: string;
  description?: string;
  phone?: string;
  emails?: string[];
  website?: string;
  hours?: Record<string, string>;
}

export interface PostCreateResult {
  id: string;
  post_id?: string;
}

@injectable()
export class PageCustomizationService {
  /**
   * Upload a photo to a Facebook page
   * @param pageId - The Facebook page ID
   * @param imageUrl - URL of the image to upload
   * @param accessToken - Page access token
   * @param caption - Optional caption for the photo
   * @param published - Whether to publish the photo (default: true)
   * @returns Photo ID from Facebook
   */
  async uploadPhoto(
    pageId: string,
    imageUrl: string,
    accessToken: string,
    caption?: string,
    published: boolean = true
  ): Promise<PhotoUploadResult> {
    try {
      console.log(`  → Uploading photo to page ${pageId}...`);

      const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${pageId}/photos`;
      const params = new URLSearchParams({
        url: imageUrl,
        published: published.toString(),
        access_token: accessToken,
      });

      if (caption) {
        params.append('caption', caption);
      }

      const response = await fetch(url, {
        method: 'POST',
        body: params,
      });

      const data = await response.json();

      if (data.error) {
        throw new Error(`Graph API error: ${data.error.message}`);
      }

      console.log(`  ✅ Photo uploaded successfully (ID: ${data.id})`);
      return data;
    } catch (error) {
      console.error(`  ❌ Error uploading photo:`, error);
      throw error;
    }
  }

  /**
   * Set a photo as the page's cover photo
   * @param pageId - The Facebook page ID
   * @param photoId - ID of the previously uploaded photo
   * @param accessToken - Page access token
   */
  async setCoverPhoto(
    pageId: string,
    photoId: string,
    accessToken: string
  ): Promise<void> {
    try {
      console.log(`  → Setting cover photo for page ${pageId}...`);

      const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${pageId}`;
      const params = new URLSearchParams({
        cover: photoId,
        access_token: accessToken,
      });

      const response = await fetch(url, {
        method: 'POST',
        body: params,
      });

      const data = await response.json();

      if (data.error) {
        throw new Error(`Graph API error: ${data.error.message}`);
      }

      console.log(`  ✅ Cover photo set successfully`);
    } catch (error) {
      console.error(`  ❌ Error setting cover photo:`, error);
      throw error;
    }
  }

  /**
   * Set a photo as the page's profile picture
   * Note: Facebook Graph API doesn't have a direct endpoint for this.
   * This method uploads the photo and attempts to use it as profile picture.
   * May require manual intervention or alternative approach.
   *
   * @param pageId - The Facebook page ID
   * @param imageUrl - URL of the image to use as profile picture
   * @param accessToken - Page access token
   */
  async setProfilePicture(
    pageId: string,
    imageUrl: string,
    accessToken: string
  ): Promise<void> {
    try {
      console.log(`  → Setting profile picture for page ${pageId}...`);

      // Upload the photo first
      const uploadResult = await this.uploadPhoto(
        pageId,
        imageUrl,
        accessToken,
        'Profile Picture',
        false // Don't publish to timeline
      );

      // Try the documented approach using the picture endpoint
      const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${pageId}/picture`;
      const params = new URLSearchParams({
        picture: imageUrl,
        access_token: accessToken,
      });

      const response = await fetch(url, {
        method: 'POST',
        body: params,
      });

      const data = await response.json();

      if (data.error) {
        console.warn(
          `  ⚠️  Profile picture API returned error: ${data.error.message}`
        );
        console.warn(
          `  ⚠️  Photo uploaded (ID: ${uploadResult.id}) but not set as profile`
        );
        console.warn(
          `  ⚠️  You may need to manually set it in Facebook Business Manager`
        );
        return;
      }

      console.log(`  ✅ Profile picture set successfully`);
    } catch (error) {
      console.error(`  ❌ Error setting profile picture:`, error);
      throw error;
    }
  }

  /**
   * Update page metadata (about, description, contact info, etc.)
   * @param pageId - The Facebook page ID
   * @param metadata - Metadata fields to update
   * @param accessToken - Page access token
   */
  async updatePageMetadata(
    pageId: string,
    metadata: PageMetadataUpdate,
    accessToken: string
  ): Promise<void> {
    try {
      console.log(`  → Updating page metadata for ${pageId}...`);

      const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${pageId}`;
      const params = new URLSearchParams({
        access_token: accessToken,
      });

      // Add metadata fields
      if (metadata.about) {
        params.append('about', metadata.about);
      }
      if (metadata.description) {
        params.append('description', metadata.description);
      }
      if (metadata.phone) {
        params.append('phone', metadata.phone);
      }
      if (metadata.emails && metadata.emails.length > 0) {
        params.append('emails', JSON.stringify(metadata.emails));
      }
      if (metadata.website) {
        params.append('website', metadata.website);
      }
      if (metadata.hours) {
        params.append('hours', JSON.stringify(metadata.hours));
      }

      const response = await fetch(url, {
        method: 'POST',
        body: params,
      });

      const data = await response.json();

      if (data.error) {
        console.error(
          `  ❌ Graph API error details:`,
          JSON.stringify(data.error, null, 2)
        );
        throw new Error(
          `Graph API error: ${data.error.message} (code: ${data.error.code}, type: ${data.error.type})`
        );
      }

      console.log(`  ✅ Page metadata updated successfully`);
    } catch (error) {
      console.error(`  ❌ Error updating page metadata:`, error);
      throw error;
    }
  }

  /**
   * Create a post on a Facebook page
   * @param pageId - The Facebook page ID
   * @param message - The post message/content
   * @param accessToken - Page access token
   * @param imageUrl - Optional image URL to include in the post
   * @returns Post ID from Facebook
   */
  async createPost(
    pageId: string,
    message: string,
    accessToken: string,
    imageUrl?: string
  ): Promise<PostCreateResult> {
    try {
      console.log(`  → Creating post on page ${pageId}...`);

      const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${pageId}/feed`;
      const params = new URLSearchParams({
        message,
        access_token: accessToken,
      });

      if (imageUrl) {
        params.append('link', imageUrl);
      }

      const response = await fetch(url, {
        method: 'POST',
        body: params,
      });

      const data = await response.json();

      if (data.error) {
        throw new Error(`Graph API error: ${data.error.message}`);
      }

      console.log(`  ✅ Post created successfully (ID: ${data.id})`);
      return data;
    } catch (error) {
      console.error(`  ❌ Error creating post:`, error);
      throw error;
    }
  }

  /**
   * Pin a post to the top of a Facebook page
   * @param pageId - The Facebook page ID
   * @param postId - ID of the post to pin
   * @param accessToken - Page access token
   */
  async pinPost(
    pageId: string,
    postId: string,
    accessToken: string
  ): Promise<void> {
    try {
      console.log(`  → Pinning post ${postId} to page ${pageId}...`);

      const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${pageId}`;
      const params = new URLSearchParams({
        pinned_post: postId,
        access_token: accessToken,
      });

      const response = await fetch(url, {
        method: 'POST',
        body: params,
      });

      const data = await response.json();

      if (data.error) {
        throw new Error(`Graph API error: ${data.error.message}`);
      }

      console.log(`  ✅ Post pinned successfully`);
    } catch (error) {
      console.error(`  ❌ Error pinning post:`, error);
      throw error;
    }
  }

  /**
   * Upload multiple featured photos to a Facebook page
   * @param pageId - The Facebook page ID
   * @param imageUrls - Array of image URLs to upload
   * @param accessToken - Page access token
   * @returns Array of photo IDs
   */
  async uploadFeaturedPhotos(
    pageId: string,
    imageUrls: string[],
    accessToken: string
  ): Promise<string[]> {
    try {
      console.log(
        `  → Uploading ${imageUrls.length} featured photos to page ${pageId}...`
      );

      const photoIds: string[] = [];

      for (let i = 0; i < imageUrls.length; i++) {
        const result = await this.uploadPhoto(
          pageId,
          imageUrls[i],
          accessToken,
          `Featured Photo ${i + 1}`,
          true // Publish to timeline
        );

        photoIds.push(result.id);

        // Rate limiting: delay between uploads
        if (i < imageUrls.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }

      console.log(`  ✅ All featured photos uploaded successfully`);
      return photoIds;
    } catch (error) {
      console.error(`  ❌ Error uploading featured photos:`, error);
      throw error;
    }
  }

  /**
   * Set a call-to-action button on a Facebook page
   * Note: Requires pages_manage_cta permission (requires app review)
   *
   * @param pageId - The Facebook page ID
   * @param type - CTA button type (LEARN_MORE, SIGN_UP, etc.)
   * @param url - URL the button should link to
   * @param accessToken - Page access token
   */
  async setCallToAction(
    pageId: string,
    type: string,
    url: string,
    accessToken: string
  ): Promise<void> {
    try {
      console.log(`  → Setting call-to-action button for page ${pageId}...`);

      const apiUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/${pageId}/call_to_actions`;
      const params = new URLSearchParams({
        type,
        access_token: accessToken,
      });

      // Add the web URL for the CTA
      params.append('web_url', url);

      const response = await fetch(apiUrl, {
        method: 'POST',
        body: params,
      });

      const data = await response.json();

      if (data.error) {
        console.warn(`  ⚠️  CTA button error: ${data.error.message}`);
        console.warn(
          `  ⚠️  This may require Page Public Content Access feature approval`
        );
        return;
      }

      console.log(`  ✅ Call-to-action button set successfully`);
    } catch (error) {
      console.error(`  ❌ Error setting call-to-action:`, error);
      throw error;
    }
  }
}
