import { injectable } from 'tsyringe';
import {
  ITrendingService,
  SourceCategory,
} from '@/services/interfaces/ITrendingService';
import { BaseRSSFetcher } from './BaseRSSFetcher';

@injectable()
export class InfoWarsRSSFetcher
  extends BaseRSSFetcher
  implements ITrendingService
{
  // Using Alex Jones Show feed as primary
  protected rssUrl = 'http://rss.infowars.com/Alex.xml';
  protected sourceName = 'infowars';
  protected sourceCategory: SourceCategory = 'conspiracy-right';

  /**
   * InfoWars has higher engagement estimation due to conspiracy angle
   */
  protected estimateEngagement(pubDate: string): number {
    const hoursAgo =
      (Date.now() - new Date(pubDate).getTime()) / (1000 * 60 * 60);

    // Base score: 180 for conspiracy content (highly viral)
    const baseScore = 180;
    const recencyBonus = Math.max(0, 120 - hoursAgo * 2);

    return Math.round(baseScore + recencyBonus);
  }
}
