import { supabaseAdmin } from '../src/lib/supabase';

async function deleteBrokenPosts() {
  const brokenIds = [
    '9925ccbf-3ff5-466d-a1c9-d74aa7743336', // Peter Thiel post
    '2f57e5cc-60bb-4fbe-80c2-7fd1f77f0f83', // Gender surgery post
  ];

  console.log('Deleting 2 posts with broken images...\n');

  for (const id of brokenIds) {
    const { data, error } = await supabaseAdmin
      .from('generated_content')
      .delete()
      .eq('id', id)
      .select('headline')
      .single();

    if (error) {
      console.error(`✗ Failed to delete ${id}:`, error.message);
    } else {
      console.log(`✓ Deleted: ${data.headline}`);
    }
  }

  console.log('\nDone!');
}

deleteBrokenPosts();
