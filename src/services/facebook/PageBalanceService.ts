import { injectable } from 'tsyringe';
import { createClient } from '@supabase/supabase-js';

export interface PageBalance {
  leftCount: number;
  rightCount: number;
  total: number;
  shouldCreateSentiment: 'left' | 'right' | 'balanced';
  imbalance: number;
}

/**
 * Service to check and maintain balance between left/right Facebook pages
 */
@injectable()
export class PageBalanceService {
  private supabase;

  constructor() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Missing Supabase environment variables');
    }

    this.supabase = createClient(supabaseUrl, supabaseKey);
  }

  /**
   * Get current balance of left vs right pages
   * @returns PageBalance object with counts and recommendation
   */
  async getPageBalance(): Promise<PageBalance> {
    const { data, error } = await this.supabase
      .from('facebook_pages')
      .select('sentiment_bias')
      .eq('status', 'active')
      .not('sentiment_bias', 'is', null);

    if (error) {
      throw new Error(`Failed to fetch page balance: ${error.message}`);
    }

    const leftCount = data.filter(p => p.sentiment_bias === 'left').length;
    const rightCount = data.filter(p => p.sentiment_bias === 'right').length;
    const total = data.length;
    const imbalance = Math.abs(leftCount - rightCount);

    let shouldCreateSentiment: 'left' | 'right' | 'balanced';

    if (leftCount === rightCount) {
      // Perfectly balanced - create left (we'll alternate by creating right next time)
      shouldCreateSentiment = 'balanced';
    } else if (leftCount > rightCount) {
      // Too many left pages - create right
      shouldCreateSentiment = 'right';
    } else {
      // Too many right pages - create left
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

  /**
   * Determine which sentiment to create next based on current balance
   * @returns 'left' or 'right'
   */
  async getNextSentimentToCreate(): Promise<'left' | 'right'> {
    const balance = await this.getPageBalance();

    if (balance.shouldCreateSentiment === 'balanced') {
      // When balanced, alternate based on total count
      // Odd total = create right, Even total = create left
      return balance.total % 2 === 0 ? 'left' : 'right';
    }

    return balance.shouldCreateSentiment;
  }
}
