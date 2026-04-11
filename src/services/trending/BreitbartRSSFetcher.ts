import { injectable } from 'tsyringe';
import {
  ITrendingService,
  SourceCategory,
} from '@/services/interfaces/ITrendingService';
import { BaseRSSFetcher } from './BaseRSSFetcher';

@injectable()
export class BreitbartRSSFetcher
  extends BaseRSSFetcher
  implements ITrendingService
{
  protected rssUrl = 'https://feeds.feedburner.com/breitbart';
  protected sourceName = 'breitbart';
  protected sourceCategory: SourceCategory = 'partisan-right';
}
