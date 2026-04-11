import { injectable } from 'tsyringe';
import {
  ITrendingService,
  SourceCategory,
} from '@/services/interfaces/ITrendingService';
import { BaseRSSFetcher } from './BaseRSSFetcher';

@injectable()
export class ZeroHedgeRSSFetcher
  extends BaseRSSFetcher
  implements ITrendingService
{
  protected rssUrl = 'https://cms.zerohedge.com/fullrss2.xml';
  protected sourceName = 'zerohedge';
  protected sourceCategory: SourceCategory = 'conspiracy-libertarian';

  /**
   * ZeroHedge specializes in doom-and-gloom financial content
   * Higher engagement estimation
   */
  protected estimateEngagement(pubDate: string): number {
    const hoursAgo =
      (Date.now() - new Date(pubDate).getTime()) / (1000 * 60 * 60);

    // Base score: 170 for financial conspiracy content
    const baseScore = 170;
    const recencyBonus = Math.max(0, 110 - hoursAgo * 2);

    return Math.round(baseScore + recencyBonus);
  }
}
