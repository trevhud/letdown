/**
 * Test script to verify PageBalanceService works correctly
 * Run with: npx tsx scripts/test-page-balance.ts
 */

import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import 'reflect-metadata';
import { container } from '../src/lib/di-container';
import { PageBalanceService } from '../src/services/facebook/PageBalanceService';

async function testPageBalance() {
  console.log('\n🧪 Testing PageBalanceService\n');

  const balanceService =
    container.resolve<PageBalanceService>('PageBalanceService');

  try {
    // Get current balance
    console.log('📊 Fetching current page balance...');
    const balance = await balanceService.getPageBalance();

    console.log('\nCurrent Balance:');
    console.log(`  Left pages:  ${balance.leftCount}`);
    console.log(`  Right pages: ${balance.rightCount}`);
    console.log(`  Total:       ${balance.total}`);
    console.log(`  Imbalance:   ${balance.imbalance}`);
    console.log(
      `  Recommendation: ${balance.shouldCreateSentiment.toUpperCase()}`
    );

    // Get next sentiment to create
    const nextSentiment = await balanceService.getNextSentimentToCreate();
    console.log(`\n✅ Next page should be: ${nextSentiment.toUpperCase()}`);

    // Verify logic
    if (balance.leftCount > balance.rightCount) {
      if (nextSentiment !== 'right') {
        console.error(
          '\n❌ ERROR: Logic error! Should create RIGHT page when left > right'
        );
        process.exit(1);
      }
    } else if (balance.rightCount > balance.leftCount) {
      if (nextSentiment !== 'left') {
        console.error(
          '\n❌ ERROR: Logic error! Should create LEFT page when right > left'
        );
        process.exit(1);
      }
    }

    console.log('\n✅ Balance logic working correctly!');
    console.log(
      `\n💡 With current balance (${balance.leftCount} left, ${balance.rightCount} right):`
    );
    console.log(
      `   The next ${balance.imbalance} pages should all be ${nextSentiment.toUpperCase()} to reach balance.`
    );
  } catch (error) {
    console.error('\n❌ Test failed:', error);
    process.exit(1);
  }
}

testPageBalance();
