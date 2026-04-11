import { injectable } from 'tsyringe';
import {
  ITrendingService,
  SourceCategory,
} from '@/services/interfaces/ITrendingService';
import { BaseRSSFetcher } from './BaseRSSFetcher';

@injectable()
export class GatewayPunditRSSFetcher
  extends BaseRSSFetcher
  implements ITrendingService
{
  protected rssUrl = 'https://www.thegatewaypundit.com/feed';
  protected sourceName = 'gateway-pundit';
  protected sourceCategory: SourceCategory = 'partisan-right';
}
