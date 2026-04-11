import { supabaseAdmin } from '../src/lib/supabase';

async function checkPending() {
  const { data, error } = await supabaseAdmin
    .from('generated_content')
    .select('id, headline, image_url, replicate_url, status, created_at')
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) {
    console.error('Error:', error);
    process.exit(1);
  }

  console.log(`Found ${data?.length || 0} pending posts:\n`);
  data?.forEach((post, idx) => {
    console.log(`${idx + 1}. ${post.headline}`);
    console.log(`   ID: ${post.id}`);
    console.log(`   Image URL: ${post.image_url || 'MISSING'}`);
    console.log(`   Replicate URL: ${post.replicate_url || 'MISSING'}`);
    console.log(`   Created: ${post.created_at}`);
    console.log('');
  });
}

checkPending();
