import { injectable } from 'tsyringe';
import {
  ITrendingService,
  SourceCategory,
} from '@/services/interfaces/ITrendingService';
import { BaseRSSFetcher } from './BaseRSSFetcher';

@injectable()
export class DailyWireRSSFetcher
  extends BaseRSSFetcher
  implements ITrendingService
{
  protected rssUrl = 'https://dailywire.com/feeds/rss.xml';
  protected sourceName = 'daily-wire';
  protected sourceCategory: SourceCategory = 'partisan-right';
}
