import 'reflect-metadata';
import { container } from 'tsyringe';
import { VercelAIContentGenerator } from '@/services/content/VercelAIContentGenerator';
import { ReplicateImageGenerator } from '@/services/images/ReplicateImageGenerator';
import { WikimediaImageService } from '@/services/images/WikimediaImageService';
import { ImageStorageService } from '@/services/storage/ImageStorageService';
import { FacebookPoster } from '@/services/social/FacebookPoster';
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
import { AnthropicWebSearchProvider } from '@/services/search/AnthropicWebSearchProvider';
import { GoogleWebSearchProvider } from '@/services/search/GoogleWebSearchProvider';
import { OpenAIWebSearchProvider } from '@/services/search/OpenAIWebSearchProvider';
import { TavilyWebSearchProvider } from '@/services/search/TavilyWebSearchProvider';
import { ClickTrackingService } from '@/services/analytics/ClickTrackingService';
import { CONFIG } from '@/config/constants';

// Register web search providers - Multi-provider strategy for 100% coverage
const webSearchConfig = CONFIG.AI.webSearch;

// Register primary provider (Anthropic)
switch (
  webSearchConfig.provider as 'anthropic' | 'google' | 'openai' | 'none'
) {
  case 'anthropic':
    container.registerInstance(
      'WebSearchProvider',
      new AnthropicWebSearchProvider(webSearchConfig)
    );
    break;
  case 'google':
    container.registerInstance(
      'WebSearchProvider',
      new GoogleWebSearchProvider(webSearchConfig)
    );
    break;
  case 'openai':
    container.registerInstance(
      'WebSearchProvider',
      new OpenAIWebSearchProvider(webSearchConfig)
    );
    break;
  case 'none':
    container.registerInstance('WebSearchProvider', null);
    break;
}

// Register Tavily as fallback provider for domains Anthropic can't access
container.registerInstance(
  'TavilyWebSearchProvider',
  new TavilyWebSearchProvider(webSearchConfig)
);

// Register AI services
container.registerSingleton('ContentGenerator', VercelAIContentGenerator);
container.registerSingleton('ImageGenerator', ReplicateImageGenerator);
container.registerSingleton('WikimediaImageService', WikimediaImageService);

// Register storage services
container.registerSingleton('ImageStorageService', ImageStorageService);

// Register social media services
container.registerSingleton('FacebookPoster', FacebookPoster);

// Register trending topic services
container.registerSingleton('RedditRSSFetcher', RedditRSSFetcher);
container.registerSingleton('NewsAPIFetcher', NewsAPIFetcher);
container.registerSingleton('TopicScoringService', TopicScoringService);
container.registerSingleton('ContentionFilter', ContentionFilter);

// Register fact-checking services
container.registerSingleton('SnopesRSSFetcher', SnopesRSSFetcher);
container.registerSingleton('PolitiFactRSSFetcher', PolitiFactRSSFetcher);
container.registerSingleton('FactCheckOrgRSSFetcher', FactCheckOrgRSSFetcher);

// Register partisan news services
container.registerSingleton('BreitbartRSSFetcher', BreitbartRSSFetcher);
container.registerSingleton('GatewayPunditRSSFetcher', GatewayPunditRSSFetcher);
container.registerSingleton('DailyWireRSSFetcher', DailyWireRSSFetcher);
container.registerSingleton('InfoWarsRSSFetcher', InfoWarsRSSFetcher);
container.registerSingleton('ZeroHedgeRSSFetcher', ZeroHedgeRSSFetcher);

// Register Facebook page services
container.registerSingleton('PageIdeaGenerator', PageIdeaGenerator);
container.registerSingleton('PageBalanceService', PageBalanceService);
container.registerSingleton('PageMetadataService', PageMetadataService);
container.registerSingleton(
  'PageCustomizationService',
  PageCustomizationService
);
container.registerSingleton('WelcomePostService', WelcomePostService);
container.registerSingleton(
  'PageCreationOrchestrator',
  PageCreationOrchestrator
);
container.registerSingleton('FacebookPageSyncService', FacebookPageSyncService);

// Register payment services
container.registerSingleton('DonationService', StripeDonationService);

// Register analytics services
container.registerSingleton('AnalyticsService', ClickTrackingService);

export { container };
