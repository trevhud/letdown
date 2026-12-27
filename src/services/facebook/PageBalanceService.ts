import { injectable } from 'tsyringe';
import { getDB } from '@/lib/db';

export interface PageBalance {
  leftCount: number;
  rightCount: number;
  total: number;
  shouldCreateSentiment: 'left' | 'right' | 'balanced';
  imbalance: number;
}

@injectable()
export class PageBalanceService {
  async getPageBalance(): Promise<PageBalance> {
    const db = await getDB();
    const { results } = await db
      .prepare(
        "SELECT sentiment_bias FROM facebook_pages WHERE status = 'active' AND sentiment_bias IS NOT NULL"
      )
      .all<{ sentiment_bias: string }>();

    const rows = results || [];
    const leftCount = rows.filter(p => p.sentiment_bias === 'left').length;
    const rightCount = rows.filter(p => p.sentiment_bias === 'right').length;
    const total = rows.length;
    const imbalance = Math.abs(leftCount - rightCount);

    let shouldCreateSentiment: 'left' | 'right' | 'balanced';
    if (leftCount === rightCount) {
      shouldCreateSentiment = 'balanced';
    } else if (leftCount > rightCount) {
      shouldCreateSentiment = 'right';
    } else {
      shouldCreateSentiment = 'left';
    }

    return {
      leftCount,
      rightCount,
      total,
      shouldCreateSentiment,
      imbalance,
    };
  }

  async getNextSentimentToCreate(): Promise<'left' | 'right'> {
    const balance = await this.getPageBalance();
    if (balance.shouldCreateSentiment === 'balanced') {
      return balance.total % 2 === 0 ? 'left' : 'right';
    }
    return balance.shouldCreateSentiment;
  }
}
