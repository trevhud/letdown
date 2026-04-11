import { injectable, inject } from 'tsyringe';
import { Page, Locator } from 'playwright';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { PageMetadataService } from './PageMetadataService';
import { ReplicateImageGenerator } from '../images/ReplicateImageGenerator';
import { PageCustomizationService } from './PageCustomizationService';
import { WelcomePostService } from './WelcomePostService';

const GRAPH_API_VERSION = 'v23.0';

export interface PageCreationConfig {
  name: string;
  category: string;
  description: string;
}

export interface PageCreationResult {
  success: boolean;
  pageId?: string;
  pageName?: string;
  accessToken?: string;
  error?: string;
  step?: string;
}

/**
 * Orchestrates the complete Facebook page creation and customization flow.
 * Can be called from scripts or API routes.
 */
@injectable()
export class PageCreationOrchestrator {
  private supabase: SupabaseClient;
  private systemUserToken: string;
  private appScopedUserId: string;
  private businessId: string;

  constructor(
    @inject(PageMetadataService) private metadataService: PageMetadataService,
    @inject(ReplicateImageGenerator)
    private imageGenerator: ReplicateImageGenerator,
    @inject(PageCustomizationService)
    private customizationService: PageCustomizationService,
    @inject(WelcomePostService) private welcomePostService: WelcomePostService
  ) {
    // Initialize Supabase client
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Missing Supabase environment variables');
    }

    this.supabase = createClient(supabaseUrl, supabaseKey);

    // Get Facebook credentials
    const businessId = process.env.FACEBOOK_BUSINESS_ID;
    const systemUserToken = process.env.FACEBOOK_SYSTEM_USER_TOKEN;
    const appScopedUserId = process.env.FACEBOOK_APP_SCOPED_ID;

    if (!businessId || !systemUserToken || !appScopedUserId) {
      throw new Error('Missing Facebook environment variables');
    }

    this.businessId = businessId;
    this.systemUserToken = systemUserToken;
    this.appScopedUserId = appScopedUserId;
  }

  /**
   * Customize an existing Facebook page (skip creation, just do setup)
   * @param pageId - Facebook page ID
   * @param pageName - Page name
   * @param category - Page category
   * @param accessToken - Page access token
   * @returns Result indicating success or error
   */
  async customizeExistingPage(
    pageId: string,
    pageName: string,
    category: string,
    accessToken: string
  ): Promise<PageCreationResult> {
    try {
      console.log(
        `\n🎨 Customizing existing page: "${pageName}" (ID: ${pageId})`
      );

      // Generate page metadata (bio, about)
      console.log('  → Generating page metadata with AI...');
      const pageSlug = this.generateSlug(pageName);
      const metadata = await this.metadataService.generateMetadata(
        pageName,
        category,
        pageSlug
      );

      // Generate and upload all images
      await this.generateAndUploadImages(
        pageId,
        pageName,
        category,
        accessToken
      );

      // Update page metadata with defaults
      await this.updateMetadataWithDefaults(
        pageId,
        pageName,
        metadata,
        accessToken
      );

      // Generate and create welcome post
      console.log('  → Generating welcome post...');
      const welcomePost = await this.welcomePostService.generateWelcomePost(
        pageName,
        category,
        metadata.about
      );

      console.log('  → Creating welcome post...');
      const welcomePostMessage = this.welcomePostService.formatPostWithHashtags(
        welcomePost.message,
        welcomePost.hashtags
      );
      const welcomePostResult = await this.customizationService.createPost(
        pageId,
        welcomePostMessage,
        accessToken
      );

      // Try to pin the post (may not be supported by API)
      try {
        console.log('  → Attempting to pin welcome post...');
        await this.customizationService.pinPost(
          pageId,
          welcomePostResult.id,
          accessToken
        );
      } catch (error) {
        console.warn(
          '  ⚠️  Could not pin post via API (must be done manually in Facebook)'
        );
      }

      // Generate and create initial posts
      console.log('  → Generating initial posts...');
      const initialPosts = await this.welcomePostService.generateInitialPosts(
        pageName,
        category,
        metadata.about
      );

      for (let i = 0; i < initialPosts.posts.length; i++) {
        const post = initialPosts.posts[i];
        console.log(
          `  → Creating initial post ${i + 1}/${initialPosts.posts.length}...`
        );

        const postMessage = this.welcomePostService.formatPostWithHashtags(
          post.message,
          post.hashtags
        );

        await this.customizationService.createPost(
          pageId,
          postMessage,
          accessToken
        );

        // Small delay between posts
        if (i < initialPosts.posts.length - 1) {
          await this.delay(2000);
        }
      }

      // Update posts_count in database
      console.log('  → Updating database...');
      await this.supabase
        .from('facebook_pages')
        .update({ posts_count: 4 }) // 1 welcome + 3 initial
        .eq('page_id', pageId);

      console.log(`\n✅ Page "${pageName}" fully customized!`);

      return {
        success: true,
        pageId,
        pageName,
        accessToken,
      };
    } catch (error) {
      console.error(`  ❌ Error customizing page:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        step: 'customization',
        pageId,
      };
    }
  }

  /**
   * Create and fully customize a Facebook page
   * @param playwrightPage - Playwright page instance (for UI automation)
   * @param config - Page configuration (name, category, description)
   * @returns Result with page ID and access token, or error
   */
  async createAndCustomizePage(
    playwrightPage: Page,
    config: PageCreationConfig
  ): Promise<PageCreationResult> {
    try {
      console.log(`\n📄 Creating page: "${config.name}"`);

      // Step 1: Create the page via Playwright (existing logic)
      const pageId = await this.createPageViaPlaywright(playwrightPage, config);
      if (!pageId) {
        return {
          success: false,
          error: 'Failed to create page via Playwright',
          step: 'page_creation',
        };
      }

      // Step 2: Assign system user to page via Playwright UI
      const assigned = await this.assignSystemUserToPageViaUI(
        playwrightPage,
        pageId,
        config.name
      );
      if (!assigned) {
        return {
          success: false,
          error: 'Failed to assign system user to page',
          step: 'system_user_assignment',
          pageId,
        };
      }

      // Wait for assignment to propagate
      await this.delay(2000);

      // Step 3: Get page access token
      const accessToken = await this.getPageAccessToken(pageId);
      if (!accessToken) {
        return {
          success: false,
          error: 'Failed to retrieve page access token',
          step: 'token_retrieval',
          pageId,
        };
      }

      // Step 4: Generate page metadata (bio, about)
      console.log('  → Generating page metadata with AI...');
      const pageSlug = this.generateSlug(config.name);
      const metadata = await this.metadataService.generateMetadata(
        config.name,
        config.category,
        pageSlug
      );

      // Step 5: Generate and upload all images
      await this.generateAndUploadImages(
        pageId,
        config.name,
        config.category,
        accessToken
      );

      // Step 6: Update page metadata with defaults
      await this.updateMetadataWithDefaults(
        pageId,
        config.name,
        metadata,
        accessToken
      );

      // Step 7: Generate and create welcome post
      console.log('  → Generating welcome post...');
      const welcomePost = await this.welcomePostService.generateWelcomePost(
        config.name,
        config.category,
        metadata.about
      );

      console.log('  → Creating welcome post...');
      const welcomePostMessage = this.welcomePostService.formatPostWithHashtags(
        welcomePost.message,
        welcomePost.hashtags
      );
      const welcomePostResult = await this.customizationService.createPost(
        pageId,
        welcomePostMessage,
        accessToken
      );

      // Try to pin the post (may not be supported by API)
      try {
        console.log('  → Attempting to pin welcome post...');
        await this.customizationService.pinPost(
          pageId,
          welcomePostResult.id,
          accessToken
        );
      } catch (error) {
        console.warn(
          '  ⚠️  Could not pin post via API (must be done manually in Facebook)'
        );
      }

      // Step 8: Generate and create initial posts
      console.log('  → Generating initial posts...');
      const initialPosts = await this.welcomePostService.generateInitialPosts(
        config.name,
        config.category,
        metadata.about
      );

      for (let i = 0; i < initialPosts.posts.length; i++) {
        const post = initialPosts.posts[i];
        console.log(
          `  → Creating initial post ${i + 1}/${initialPosts.posts.length}...`
        );

        const postMessage = this.welcomePostService.formatPostWithHashtags(
          post.message,
          post.hashtags
        );

        await this.customizationService.createPost(
          pageId,
          postMessage,
          accessToken
        );

        // Small delay between posts
        if (i < initialPosts.posts.length - 1) {
          await this.delay(2000);
        }
      }

      // Step 9: Insert into database
      console.log('  → Saving to database...');
      const inserted = await this.insertPageToDatabase({
        pageId,
        pageName: config.name,
        category: config.category,
        accessToken,
      });

      if (!inserted) {
        return {
          success: false,
          error: 'Failed to insert page into database',
          step: 'database_insertion',
          pageId,
          accessToken,
        };
      }

      console.log(`\n✅ Page "${config.name}" fully created and customized!`);

      return {
        success: true,
        pageId,
        pageName: config.name,
        accessToken,
      };
    } catch (error) {
      console.error(`  ❌ Error during page creation:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        step: 'unknown',
      };
    }
  }

  /**
   * Create a Facebook page via Playwright UI automation
   * This is the part that requires browser automation
   */
  private async createPageViaPlaywright(
    page: Page,
    config: PageCreationConfig
  ): Promise<string | null> {
    try {
      const BASE_URL = `https://business.facebook.com/latest/settings/pages?business_id=${this.businessId}`;

      // Navigate to Pages section if not already there
      if (!page.url().includes('/settings/pages')) {
        await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      }

      // Click "Add" button with retry logic
      console.log('  → Clicking Add button...');
      let menuAppeared = false;
      let createMenuItem: Locator | undefined;

      for (let clickAttempt = 0; clickAttempt < 3; clickAttempt++) {
        if (clickAttempt > 0) {
          console.log(
            `  → Retry ${clickAttempt + 1}/3: Clicking Add button again...`
          );
        }

        const addButton = page.getByRole('button', { name: 'Add' });
        await addButton.waitFor({ state: 'visible', timeout: 10000 });
        await addButton.click({ force: true });

        // Wait for menu to appear
        console.log('  → Waiting for menu to appear...');
        await this.delay(3000);

        // Check if any menu items are visible
        const menuItemCount = await page.locator('[role="menuitem"]').count();
        console.log(`  → Found ${menuItemCount} menu items`);

        if (menuItemCount === 0) {
          console.warn('  ⚠️  No menu appeared after clicking Add button');
          if (clickAttempt < 2) {
            // Try clicking away and retrying
            await page.keyboard.press('Escape');
            await this.delay(1000);
            continue;
          }
        }

        // Try multiple selectors for the menu item
        console.log('  → Looking for "Create a new Facebook Page" option...');

        // Attempt 1: Role-based selector
        createMenuItem = page.getByRole('menuitem', {
          name: /Create a new Facebook Page/,
        });

        let isVisible = await createMenuItem
          .isVisible({ timeout: 2000 })
          .catch(() => false);

        // Attempt 2: Text-based selector
        if (!isVisible) {
          console.log('  → Trying alternative selector (text-based)...');
          createMenuItem = page
            .locator('text=Create a new Facebook Page')
            .first();
          isVisible = await createMenuItem
            .isVisible({ timeout: 2000 })
            .catch(() => false);
        }

        // Attempt 3: Partial text match
        if (!isVisible) {
          console.log('  → Trying alternative selector (partial match)...');
          createMenuItem = page
            .locator('[role="menuitem"]')
            .filter({ hasText: /Facebook Page/ })
            .first();
          isVisible = await createMenuItem
            .isVisible({ timeout: 2000 })
            .catch(() => false);
        }

        if (isVisible) {
          menuAppeared = true;
          break;
        }

        // List what menu items we do see
        if (menuItemCount > 0) {
          console.log('  → Available menu items:');
          const allMenuItems = await page.locator('[role="menuitem"]').all();
          for (let i = 0; i < Math.min(allMenuItems.length, 10); i++) {
            const text = await allMenuItems[i].textContent();
            console.log(`     ${i + 1}. "${text}"`);
          }
        }

        if (clickAttempt < 2) {
          console.log('  → Menu item not found, will retry...');
          await page.keyboard.press('Escape');
          await this.delay(1000);
        }
      }

      if (!menuAppeared || !createMenuItem) {
        console.error(
          '  ❌ Could not find "Create a new Facebook Page" menu item after 3 attempts'
        );

        // Take a screenshot for debugging (with shorter timeout)
        try {
          await page.screenshot({
            path: '/tmp/facebook-menu-error.png',
            timeout: 5000,
          });
          console.log('  → Screenshot saved to /tmp/facebook-menu-error.png');
        } catch (screenshotError) {
          console.warn('  ⚠️  Could not take screenshot:', screenshotError);
        }
        return null;
      }

      console.log('  → Found menu item, clicking...');
      await createMenuItem.click();
      await this.delay(2000);

      // Fill page name
      console.log(`  → Filling page name: "${config.name}"`);
      await page.getByRole('textbox', { name: 'Page name' }).fill(config.name);

      // Select category
      console.log(`  → Selecting category: "${config.category}"`);
      const categorySuccess = await this.selectCategory(page, config.category);
      if (!categorySuccess) {
        console.log('  ❌ Failed to select category');
        return null;
      }

      // Fill bio
      console.log(`  → Filling bio...`);
      await page
        .getByRole('textbox', { name: /Bio.*Optional/ })
        .fill(config.description);

      // Click Next
      console.log('  → Clicking Next...');
      const nextButton = page.getByRole('button', { name: 'Next' });
      await nextButton.waitFor({ state: 'visible', timeout: 5000 });
      await this.delay(1000);
      await nextButton.click();
      await this.delay(2000);

      // Accept terms
      console.log('  → Accepting terms...');
      const termsCheckbox = page.locator('input[type="checkbox"]').first();
      await termsCheckbox.waitFor({ state: 'visible', timeout: 5000 });
      await termsCheckbox.click();
      await this.delay(500);

      // Create page
      console.log('  → Creating page...');
      await page.getByRole('button', { name: 'Create Page' }).click();

      // Wait for success
      console.log('  → Waiting for confirmation...');
      await page.waitForSelector('text=Page created successfully', {
        timeout: 30000,
      });

      // Extract page ID
      const pageId = await this.extractPageId(page);
      console.log(`  ✅ Page created! ID: ${pageId}`);

      // Wait a moment before closing dialog
      await this.delay(2000);

      // Close success dialog
      console.log('  → Closing success dialog...');
      const doneButton = page
        .getByRole('button', { name: 'Done', exact: true })
        .first();
      await doneButton.waitFor({ state: 'visible', timeout: 5000 });
      await doneButton.click();
      await this.delay(3000); // Give extra time for dialog to close and page list to update

      return pageId;
    } catch (error) {
      console.error('  ❌ Error creating page via Playwright:', error);
      return null;
    }
  }

  private async selectCategory(page: Page, category: string): Promise<boolean> {
    try {
      const categoryCombobox = page.getByRole('combobox', { name: 'Category' });
      await categoryCombobox.waitFor({ state: 'visible', timeout: 5000 });
      await categoryCombobox.click();
      await this.delay(500);

      await categoryCombobox.fill(category.substring(0, 10));
      await this.delay(1500);

      let categoryOption = page.getByRole('option', {
        name: category,
        exact: true,
      });
      let isVisible = await categoryOption
        .isVisible({ timeout: 1000 })
        .catch(() => false);

      if (!isVisible) {
        categoryOption = page.getByRole('option', {
          name: new RegExp(category, 'i'),
        });
        isVisible = await categoryOption
          .isVisible({ timeout: 1000 })
          .catch(() => false);
      }

      if (!isVisible) {
        const allOptions = await page.getByRole('option').all();
        for (const option of allOptions) {
          const text = await option.textContent();
          if (
            text &&
            text.toLowerCase().includes(category.toLowerCase().substring(0, 10))
          ) {
            console.log(`  → Found matching option: "${text}"`);
            await option.click();
            await this.delay(500);
            return true;
          }
        }
      }

      if (isVisible) {
        await categoryOption.click();
        await this.delay(500);
        return true;
      }

      return false;
    } catch (error) {
      console.error(`  ❌ Error selecting category:`, error);
      return false;
    }
  }

  private async extractPageId(page: Page): Promise<string | null> {
    try {
      console.log('  → Extracting page ID...');
      await this.delay(3000);

      // Method 1: Look for "ID: " text
      const idPattern = /ID:\s*(\d+)/;
      const idElement = page.locator('text=/ID:\\s*\\d+/').first();

      if (await idElement.isVisible({ timeout: 5000 }).catch(() => false)) {
        const text = await idElement.textContent();
        const match = text?.match(idPattern);
        if (match) {
          console.log(`  → Found ID in text: ${match[1]}`);
          return match[1];
        }
      }

      // Method 2: Look for link element with just the ID number
      const idLink = page
        .locator('a')
        .filter({ hasText: /^\d{15}$/ })
        .first();
      if (await idLink.isVisible({ timeout: 3000 }).catch(() => false)) {
        const linkText = await idLink.textContent();
        if (linkText && /^\d{15}$/.test(linkText)) {
          console.log(`  → Found ID in link: ${linkText}`);
          return linkText;
        }
      }

      // Method 3: From URL parameter
      await this.delay(1000);
      const url = page.url();
      const urlMatch = url.match(/selected_asset_id=(\d+)/);
      if (urlMatch) {
        console.log(`  → Found ID in URL: ${urlMatch[1]}`);
        return urlMatch[1];
      }

      console.warn('  ⚠️  Could not extract page ID from any method');
      return null;
    } catch (error) {
      console.error('  ❌ Error extracting page ID:', error);
      return null;
    }
  }

  /**
   * Assign system user to page via Playwright UI automation
   * This replaces the Graph API approach which had chicken-egg problems
   */
  private async assignSystemUserToPageViaUI(
    page: Page,
    pageId: string,
    pageName: string
  ): Promise<boolean> {
    try {
      console.log('  → Assigning system user to page via UI...');

      // We should already be on the pages list after closing the creation dialog
      // Wait for page list to update with the new page
      await this.delay(3000);

      // Find the page row by name
      console.log(`  → Looking for page "${pageName}"...`);
      const pageNameHeading = page.getByRole('heading', {
        name: pageName,
        exact: true,
        level: 4,
      });

      const headingVisible = await pageNameHeading
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      if (!headingVisible) {
        console.error(`  ❌ Could not find page "${pageName}" in list`);
        return false;
      }

      // Find the Details button in the same row as the page name
      // The Details button is in a gridcell in the same row
      console.log('  → Looking for Details button in page row...');

      // Get the row containing the page name, then find the Details button in that row
      const pageRow = page.locator('role=row').filter({ has: pageNameHeading });
      const detailsButton = pageRow.getByRole('button', { name: 'Details' });

      const isVisible = await detailsButton
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      if (!isVisible) {
        console.error('  ❌ Could not find Details button for page');
        return false;
      }

      console.log('  → Clicking Details button...');
      await detailsButton.click();
      await this.delay(2000);

      // Click "Assign people" button
      console.log('  → Clicking "Assign people" button...');
      const assignPeopleButton = page.getByRole('button', {
        name: 'Assign people',
      });
      await assignPeopleButton.waitFor({ state: 'visible', timeout: 10000 });
      await assignPeopleButton.click();
      await this.delay(2000);

      // Wait for dialog to appear
      console.log('  → Waiting for "Add people and set permissions" dialog...');
      await page
        .getByRole('heading', { name: 'Add people and set permissions' })
        .waitFor({ state: 'visible', timeout: 10000 });

      // Find and click the system user checkbox (don't use search - it should be visible)
      console.log('  → Looking for system user in the list...');
      const systemUserCheckbox = page
        .locator('input[type="checkbox"]')
        .filter({ has: page.locator('text=/System user/i') })
        .first();

      const checkboxVisible = await systemUserCheckbox
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      if (!checkboxVisible) {
        console.error('  ❌ System user checkbox not found in list');
        return false;
      }

      console.log('  → Clicking system user checkbox...');
      await systemUserCheckbox.click();
      await this.delay(1000);

      // Select "Full control" by clicking the "Everything" switch
      console.log('  → Selecting "Full control" permissions...');
      const everythingSwitch = page.getByRole('switch', {
        name: /Everything/i,
      });
      await everythingSwitch.waitFor({ state: 'visible', timeout: 5000 });
      await everythingSwitch.click();
      await this.delay(1000);

      // Click "Assign" button
      console.log('  → Clicking "Assign" button...');
      const assignButton = page.getByRole('button', {
        name: 'Assign',
        exact: true,
      });
      await assignButton.waitFor({ state: 'visible', timeout: 5000 });
      await assignButton.click();

      // Wait for success confirmation
      console.log('  → Waiting for assignment confirmation...');
      const successHeading = page.getByRole('heading', {
        name: /people are assigned to this Facebook Page/i,
      });
      await successHeading.waitFor({ state: 'visible', timeout: 15000 });

      console.log('  ✅ System user successfully assigned via UI!');

      // Close success dialog if it appears
      const doneButton = page.getByRole('button', { name: 'Done' });
      if (await doneButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        await doneButton.click();
        await this.delay(1000);
      }

      return true;
    } catch (error) {
      console.error('  ❌ Error assigning system user via UI:', error);
      return false;
    }
  }

  private async getPageAccessToken(pageId: string): Promise<string | null> {
    try {
      console.log('  → Getting page access token via Graph API...');

      const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${this.businessId}/owned_pages?fields=id,name,access_token&access_token=${this.systemUserToken}`;

      const response = await fetch(url);
      const data = await response.json();

      if (data.error) {
        console.error('  ❌ Graph API error:', data.error.message);
        return null;
      }

      interface PageData {
        id: string;
        access_token?: string;
      }

      const page = data.data?.find((p: PageData) => p.id === pageId);

      if (page && page.access_token) {
        console.log('  ✅ Retrieved page access token');
        return page.access_token;
      }

      console.warn('  ⚠️  Page not found in Business Manager owned pages');
      return null;
    } catch (error) {
      console.error('  ❌ Error getting page access token:', error);
      return null;
    }
  }

  private async insertPageToDatabase(data: {
    pageId: string;
    pageName: string;
    category: string;
    accessToken: string;
  }): Promise<boolean> {
    try {
      const { error } = await this.supabase.from('facebook_pages').upsert(
        {
          page_id: data.pageId,
          page_name: data.pageName,
          access_token: data.accessToken,
          category: data.category,
          status: 'active',
          posts_count: 3, // Welcome post + 3 initial posts
          posts_today: 0,
        },
        {
          onConflict: 'page_id',
        }
      );

      if (error) {
        console.error(`  ❌ Database error:`, error.message);
        return false;
      }

      console.log(`  ✅ Inserted into database`);
      return true;
    } catch (error) {
      console.error(`  ❌ Failed to insert:`, error);
      return false;
    }
  }

  /**
   * Generate and upload all images (profile, cover, featured) for a page
   */
  private async generateAndUploadImages(
    pageId: string,
    pageName: string,
    category: string,
    accessToken: string
  ): Promise<void> {
    // Generate images
    console.log('  → Generating profile picture...');
    const profilePictureUrl = await this.imageGenerator.generateProfilePicture(
      pageName,
      category
    );

    console.log('  → Generating cover photo...');
    const coverPhotoUrl = await this.imageGenerator.generateCoverPhoto(
      pageName,
      category
    );

    console.log('  → Generating featured photos (3)...');
    const featuredPhotoUrls = await this.imageGenerator.generateFeaturedPhotos(
      pageName,
      category,
      3
    );

    // Upload profile picture
    console.log('  → Uploading profile picture...');
    await this.customizationService.setProfilePicture(
      pageId,
      profilePictureUrl,
      accessToken
    );

    // Upload and set cover photo
    console.log('  → Uploading and setting cover photo...');
    const coverPhotoResult = await this.customizationService.uploadPhoto(
      pageId,
      coverPhotoUrl,
      accessToken,
      'Cover Photo',
      false
    );
    await this.customizationService.setCoverPhoto(
      pageId,
      coverPhotoResult.id,
      accessToken
    );

    // Upload featured photos
    console.log('  → Uploading featured photos...');
    await this.customizationService.uploadFeaturedPhotos(
      pageId,
      featuredPhotoUrls,
      accessToken
    );
  }

  /**
   * Update page metadata with hardcoded defaults
   */
  private async updateMetadataWithDefaults(
    pageId: string,
    pageName: string,
    metadata: { bio: string; about: string },
    accessToken: string
  ): Promise<void> {
    const pageSlug = this.generateSlug(pageName);
    const businessHours = this.metadataService.generateBusinessHours();

    console.log('  → Updating page metadata...');
    await this.customizationService.updatePageMetadata(
      pageId,
      {
        about: metadata.bio, // Facebook's "about" = short bio (100 chars)
        description: metadata.about, // Facebook's "description" = longer text (300+ chars)
        phone: process.env.BUSINESS_PHONE || '',
        emails: ['contact@letdown.org'],
        website: `https://let-down.org?source=${pageSlug}`,
        hours: businessHours,
      },
      accessToken
    );
  }

  private generateSlug(pageName: string): string {
    return pageName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
