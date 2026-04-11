import { supabaseAdmin } from '../src/lib/supabase';

async function checkProblematic() {
  const problematicIds = [
    '9925ccbf-3ff5-466d-a1c9-d74aa7743336',
    '2f57e5cc-60bb-4fbe-80c2-7fd1f77f0f83',
  ];

  for (const id of problematicIds) {
    const { data, error } = await supabaseAdmin
      .from('generated_content')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      console.error(`Error fetching ${id}:`, error);
    } else {
      console.log(`\n=== Post ${id} ===`);
      console.log(`Headline: ${data.headline}`);
      console.log(`Image URL type: ${typeof data.image_url}`);
      console.log(`Image URL value:`, data.image_url);
      console.log(`Replicate URL type: ${typeof data.replicate_url}`);
      console.log(`Replicate URL value:`, data.replicate_url);
      console.log(
        `Image URL is object?`,
        data.image_url && typeof data.image_url === 'object'
      );
      console.log(`Full record:`, JSON.stringify(data, null, 2));
    }
  }
}

checkProblematic();
