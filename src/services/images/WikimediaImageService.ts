import { injectable } from 'tsyringe';

export interface WikimediaImage {
  url: string;
  license: string;
  licenseUrl: string;
  attribution: string;
  artist: string;
  title: string;
}

@injectable()
export class WikimediaImageService {
  private readonly baseUrl = 'https://commons.wikimedia.org/w/api.php';

  /**
   * Search for an image of a specific person on Wikimedia Commons
   * @param personName - Name of the public figure to search for
   * @returns WikimediaImage object or null if not found
   */
  async searchPersonImage(personName: string): Promise<WikimediaImage | null> {
    try {
      console.log(`[Wikimedia] Searching for image of: ${personName}`);

      // Search for images by category (most politicians have dedicated categories)
      const searchTerms = [
        `${personName}`,
        `${personName} politician`,
        `${personName} official`,
      ];

      // Collect ALL valid images from all search terms
      const allImages: WikimediaImage[] = [];

      for (const term of searchTerms) {
        const images = await this.searchMultipleByTerm(term);
        allImages.push(...images);
      }

      if (allImages.length === 0) {
        console.log(`[Wikimedia] ✗ No suitable images found for ${personName}`);
        return null;
      }

      // Return a random image from all found images
      const randomIndex = Math.floor(Math.random() * allImages.length);
      const selectedImage = allImages[randomIndex];
      console.log(
        `[Wikimedia] ✓ Found ${allImages.length} images for ${personName}, selected #${randomIndex + 1}`
      );
      return selectedImage;
    } catch (error) {
      const err = error as Error;
      console.error('[Wikimedia] Search error:', err.message);
      return null;
    }
  }

  /**
   * Search Wikimedia Commons by search term and return ALL valid images
   */
  private async searchMultipleByTerm(
    searchTerm: string
  ): Promise<WikimediaImage[]> {
    try {
      // Step 1: Search for images using opensearch
      const searchUrl = new URL(this.baseUrl);
      searchUrl.searchParams.append('action', 'opensearch');
      searchUrl.searchParams.append('search', searchTerm);
      searchUrl.searchParams.append('limit', '10'); // Get more results for variety
      searchUrl.searchParams.append('namespace', '6'); // File namespace
      searchUrl.searchParams.append('format', 'json');

      const searchResponse = await fetch(searchUrl.toString());
      const searchData = await searchResponse.json();

      // searchData format: [searchTerm, [titles], [descriptions], [urls]]
      const titles = searchData[1] as string[];

      if (!titles || titles.length === 0) {
        return [];
      }

      // Step 2: Get image info for ALL suitable results
      const images: WikimediaImage[] = [];
      for (const title of titles) {
        // Skip non-image files
        if (!title.startsWith('File:')) continue;

        const imageInfo = await this.getImageInfo(title);
        if (imageInfo) {
          images.push(imageInfo);
        }
      }

      return images;
    } catch (error) {
      const err = error as Error;
      console.error('[Wikimedia] Term search error:', err.message);
      return [];
    }
  }

  /**
   * Search Wikimedia Commons by search term (legacy method - returns first result)
   */
  private async searchByTerm(
    searchTerm: string
  ): Promise<WikimediaImage | null> {
    const images = await this.searchMultipleByTerm(searchTerm);
    return images.length > 0 ? images[0] : null;
  }

  /**
   * Get detailed image information including license and attribution
   */
  private async getImageInfo(
    imageTitle: string
  ): Promise<WikimediaImage | null> {
    try {
      const url = new URL(this.baseUrl);
      url.searchParams.append('action', 'query');
      url.searchParams.append('titles', imageTitle);
      url.searchParams.append('prop', 'imageinfo');
      url.searchParams.append('iiprop', 'url|extmetadata');
      url.searchParams.append('format', 'json');

      const response = await fetch(url.toString());
      const data = await response.json();

      const pages = data.query?.pages;
      if (!pages) return null;

      const pageId = Object.keys(pages)[0];
      const page = pages[pageId];

      if (!page.imageinfo || page.imageinfo.length === 0) {
        return null;
      }

      const imageInfo = page.imageinfo[0];
      const metadata = imageInfo.extmetadata;

      // Extract license information
      const license =
        metadata?.LicenseShortName?.value ||
        metadata?.License?.value ||
        'Unknown';
      const licenseUrl = metadata?.LicenseUrl?.value || '';
      const artist = this.cleanHtml(metadata?.Artist?.value || 'Unknown');
      const credit = this.cleanHtml(metadata?.Credit?.value || '');
      const attributionRequired =
        metadata?.AttributionRequired?.value === 'true';

      // Build attribution string
      const attribution = this.buildAttribution(
        artist,
        credit,
        imageTitle,
        attributionRequired
      );

      // Verify this is a usable license (allow commercial use)
      if (!this.isCommerciallyUsable(license)) {
        console.log(
          `[Wikimedia] Skipping ${imageTitle} - non-commercial license: ${license}`
        );
        return null;
      }

      return {
        url: imageInfo.url,
        license,
        licenseUrl,
        attribution,
        artist,
        title: imageTitle,
      };
    } catch (error) {
      const err = error as Error;
      console.error('[Wikimedia] Image info error:', err.message);
      return null;
    }
  }

  /**
   * Check if a license allows commercial use
   */
  private isCommerciallyUsable(license: string): boolean {
    const commercialLicenses = [
      'CC0',
      'CC-BY',
      'CC-BY-SA',
      'CC BY',
      'CC BY-SA',
      'Public domain',
      'PD',
    ];

    return commercialLicenses.some(cl =>
      license.toUpperCase().includes(cl.toUpperCase())
    );
  }

  /**
   * Build proper attribution string
   */
  private buildAttribution(
    artist: string,
    credit: string,
    title: string,
    attributionRequired: boolean
  ): string {
    if (!attributionRequired) {
      return 'Public domain image via Wikimedia Commons';
    }

    if (credit) {
      return `${credit} via Wikimedia Commons`;
    }

    if (artist && artist !== 'Unknown') {
      return `Photo by ${artist} via Wikimedia Commons`;
    }

    return `Image from Wikimedia Commons`;
  }

  /**
   * Clean HTML tags from Wikimedia metadata
   */
  private cleanHtml(html: string): string {
    return html
      .replace(/<[^>]*>/g, '') // Remove HTML tags
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .trim();
  }
}
