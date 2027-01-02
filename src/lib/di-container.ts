import 'reflect-metadata';
import { container } from 'tsyringe';
import { VercelAIContentGenerator } from '@/services/content/VercelAIContentGenerator';
import { ReplicateImageGenerator } from '@/services/images/ReplicateImageGenerator';
import { WikimediaImageService } from '@/services/images/WikimediaImageService';
import { ImageStorageService } from '@/services/storage/ImageStorageService';
import { FacebookPoster } from '@/services/social/FacebookPoster';
import { FacebookCarouselPoster } from '@/services/social/FacebookCarouselPoster';
import { BlueskyPoster } from '@/services/social/BlueskyPoster';
import { ThreadsPoster } from '@/services/social/ThreadsPoster';
import { InstagramPoster } from '@/services/social/InstagramPoster';
import { WarmupPostService } from '@/services/facebook/WarmupPostService';
import { RedditRSSFetcher } from '@/services/trending/RedditRSSFetcher';
import { NewsAPIFetcher } from '@/services/trending/NewsAPIFetcher';
import { TopicScoringService } from '@/services/trending/TopicScoringService';
import { ContentionFilter } from '@/services/trending/ContentionFilter';
import { SnopesRSSFetcher } from '@/services/trending/SnopesRSSFetcher';
import { PolitiFactRSSFetcher } from '@/services/trending/PolitiFactRSSFetcher';
import { FactCheckOrgRSSFetcher } from '@/services/trending/FactCheckOrgRSSFetcher';
import { BreitbartRSSFetcher } from '@/services/trending/BreitbartRSSFetcher';
import { GatewayPunditRSSFetcher } from '@/services/trending/GatewayPunditRSSFetcher';
import { DailyWireRSSFetcher } from '@/services/trending/DailyWireRSSFetcher';
import { InfoWarsRSSFetcher } from '@/services/trending/InfoWarsRSSFetcher';
import { ZeroHedgeRSSFetcher } from '@/services/trending/ZeroHedgeRSSFetcher';
import { PageMetadataService } from '@/services/facebook/PageMetadataService';
import { PageCustomizationService } from '@/services/facebook/PageCustomizationService';
import { WelcomePostService } from '@/services/facebook/WelcomePostService';
import { PageCreationOrchestrator } from '@/services/facebook/PageCreationOrchestrator';
import { PageIdeaGenerator } from '@/services/facebook/PageIdeaGenerator';
import { PageBalanceService } from '@/services/facebook/PageBalanceService';
import { FacebookPageSyncService } from '@/services/facebook/FacebookPageSyncService';
import { StripeDonationService } from '@/services/donations/StripeDonationService';
import { TavilyWebSearchProvider } from '@/services/search/TavilyWebSearchProvider';
import { ClickTrackingService } from '@/services/analytics/ClickTrackingService';
import { CONFIG } from '@/config/constants';

// Explicit instance/factory registrations (avoids reflect-metadata issues in bundled Workers)
const tavilyProvider = new TavilyWebSearchProvider(CONFIG.AI.webSearch);
const imageGenerator = new ReplicateImageGenerator();
const wikimediaService = new WikimediaImageService();
const imageStorageService = new ImageStorageService();
const pageMetadataService = new PageMetadataService();
const pageCustomizationService = new PageCustomizationService();
const welcomePostService = new WelcomePostService();
const facebookPageSyncService = new FacebookPageSyncService();

container.registerInstance('WebSearchProvider', null);
container.registerInstance('TavilyWebSearchProvider', tavilyProvider);

container.registerInstance(
  'ContentGenerator',
  new VercelAIContentGenerator(null, tavilyProvider)
);
container.registerInstance('ImageGenerator', imageGenerator);
container.registerInstance('WikimediaImageService', wikimediaService);
container.registerInstance('ImageStorageService', imageStorageService);

container.registerInstance(
  'FacebookPoster',
  new FacebookPoster(facebookPageSyncService)
);
container.registerInstance(
  'FacebookCarouselPoster',
  new FacebookCarouselPoster()
);
container.registerInstance('BlueskyPoster', new BlueskyPoster());
container.registerInstance('ThreadsPoster', new ThreadsPoster());
container.registerInstance('InstagramPoster', new InstagramPoster());
container.registerInstance('WarmupPostService', new WarmupPostService());

container.registerInstance('RedditRSSFetcher', new RedditRSSFetcher());
container.registerInstance('NewsAPIFetcher', new NewsAPIFetcher());
container.registerInstance('TopicScoringService', new TopicScoringService());
container.registerInstance('ContentionFilter', new ContentionFilter());

container.registerInstance('SnopesRSSFetcher', new SnopesRSSFetcher());
container.registerInstance('PolitiFactRSSFetcher', new PolitiFactRSSFetcher());
container.registerInstance(
  'FactCheckOrgRSSFetcher',
  new FactCheckOrgRSSFetcher()
);

container.registerInstance('BreitbartRSSFetcher', new BreitbartRSSFetcher());
container.registerInstance(
  'GatewayPunditRSSFetcher',
  new GatewayPunditRSSFetcher()
);
container.registerInstance('DailyWireRSSFetcher', new DailyWireRSSFetcher());
container.registerInstance('InfoWarsRSSFetcher', new InfoWarsRSSFetcher());
container.registerInstance('ZeroHedgeRSSFetcher', new ZeroHedgeRSSFetcher());

container.registerInstance('PageIdeaGenerator', new PageIdeaGenerator());
container.registerInstance('PageBalanceService', new PageBalanceService());
container.registerInstance('PageMetadataService', pageMetadataService);
container.registerInstance(
  'PageCustomizationService',
  pageCustomizationService
);
container.registerInstance('WelcomePostService', welcomePostService);
container.registerInstance(
  'PageCreationOrchestrator',
  new PageCreationOrchestrator(
    pageMetadataService,
    imageGenerator,
    pageCustomizationService,
    welcomePostService
  )
);
container.registerInstance('FacebookPageSyncService', facebookPageSyncService);

container.registerInstance('DonationService', new StripeDonationService());
container.registerInstance('AnalyticsService', new ClickTrackingService());

export { container };
