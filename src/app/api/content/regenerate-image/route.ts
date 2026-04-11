import { container } from '@/lib/di-container';
import { VercelAIContentGenerator } from '@/services/content/VercelAIContentGenerator';
import { ReplicateImageGenerator } from '@/services/images/ReplicateImageGenerator';
import { ImageStorageService } from '@/services/storage/ImageStorageService';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { contentId } = await request.json();

    if (!contentId) {
      return NextResponse.json(
        { error: 'Content ID is required' },
        { status: 400 }
      );
    }

    // Fetch the content to get the headline, slug, sentiment, and manipulation tactics
    const { data: content, error: fetchError } = await supabaseAdmin
      .from('generated_content')
      .select('headline, slug, sentiment, manipulation_tactics')
      .eq('id', contentId)
      .single();

    if (fetchError || !content || !content.slug) {
      return NextResponse.json(
        { error: 'Content not found or invalid' },
        { status: 404 }
      );
    }

    // Get services from DI container
    const contentGen =
      container.resolve<VercelAIContentGenerator>('ContentGenerator');
    const imageGen =
      container.resolve<ReplicateImageGenerator>('ImageGenerator');
    const storageService = container.resolve<ImageStorageService>(
      'ImageStorageService'
    );

    // Step 1: Generate image prompt based on headline, sentiment, and tactics
    console.log(
      `[Regenerate] Generating image prompt for: ${content.headline}`
    );
    console.log(
      `[Regenerate] Sentiment: ${content.sentiment}, Tactics: ${content.manipulation_tactics?.length || 0}`
    );
    const imagePrompt = await contentGen.generateImagePrompt(
      content.headline,
      content.sentiment as 'left' | 'right' | 'neutral',
      content.manipulation_tactics ? content.manipulation_tactics : undefined
    );
    console.log(
      `[Regenerate] Image prompt: ${imagePrompt.substring(0, 100)}...`
    );

    // Step 2: Generate image with Replicate
    console.log('[Regenerate] Generating image with Replicate...');
    const replicateUrl = await imageGen.generateImage(imagePrompt);
    console.log('[Regenerate] Replicate URL:', replicateUrl);

    // Step 3: Download and store permanently in Supabase Storage
    console.log('[Regenerate] Downloading and storing image permanently...');
    const permanentImageUrl = await storageService.downloadAndStore(
      replicateUrl,
      content.slug
    );
    console.log('[Regenerate] ✓ Permanent URL:', permanentImageUrl);

    // Step 4: Update database with new image URL
    const { error: updateError } = await supabaseAdmin
      .from('generated_content')
      .update({ image_url: permanentImageUrl })
      .eq('id', contentId);

    if (updateError) {
      throw new Error(`Failed to update database: ${updateError.message}`);
    }

    return NextResponse.json({
      success: true,
      imageUrl: permanentImageUrl,
      message: 'Image regenerated successfully',
    });
  } catch (error: unknown) {
    console.error('[Regenerate] Error:', error);
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
