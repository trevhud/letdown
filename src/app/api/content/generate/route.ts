import { container } from '@/lib/di-container';
import { VercelAIContentGenerator } from '@/services/content/VercelAIContentGenerator';
import { ReplicateImageGenerator } from '@/services/images/ReplicateImageGenerator';
import { WikimediaImageService } from '@/services/images/WikimediaImageService';
import { ImageStorageService } from '@/services/storage/ImageStorageService';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { topic, sentiment = 'neutral' } = await request.json();

    if (!topic) {
      return NextResponse.json({ error: 'Topic is required' }, { status: 400 });
    }

    // Get services from DI container
    const contentGen =
      container.resolve<VercelAIContentGenerator>('ContentGenerator');
    const imageGen =
      container.resolve<ReplicateImageGenerator>('ImageGenerator');
    const wikimediaService = container.resolve<WikimediaImageService>(
      'WikimediaImageService'
    );
    const storageService = container.resolve<ImageStorageService>(
      'ImageStorageService'
    );

    // Create or get trending topic
    const { data: existingTopic } = await supabaseAdmin
      .from('trending_topics')
      .select('id, source_url')
      .eq('topic', topic)
      .single();

    let topicId = existingTopic?.id;
    let sourceUrl = existingTopic?.source_url || null;

    if (!topicId) {
      const { data: newTopic } = await supabaseAdmin
        .from('trending_topics')
        .insert({
          topic,
          source: 'manual',
          sentiment_bias: sentiment,
        })
        .select('id, source_url')
        .single();

      topicId = newTopic?.id;
      sourceUrl = newTopic?.source_url || null;
    }

    // Generate ALL content in one AI call (structured output with web search)
    console.log(`Generating content for topic: ${topic} (${sentiment})...`);
    const content = await contentGen.generateContent(topic, sentiment);
    console.log('Content generated:', content.headline);

    // Generate image and store permanently with intelligent sourcing
    let permanentImageUrl: string | null = null;
    let imageSource: 'wikimedia' | 'replicate' | null = null;
    let imageLicense: string | null = null;
    let imageAttribution: string | null = null;
    let imageLicenseUrl: string | null = null;

    try {
      // Determine image strategy based on AI decision
      if (content.image_strategy === 'wikimedia' && content.person_mentioned) {
        console.log(
          `[Image Strategy] Wikimedia - searching for: ${content.person_mentioned}`
        );

        // Try to get image from Wikimedia Commons
        const wikimediaImage = await wikimediaService.searchPersonImage(
          content.person_mentioned
        );

        if (wikimediaImage) {
          // Success! Use Wikimedia image
          console.log('✓ Found Wikimedia image, downloading and storing...');
          permanentImageUrl = await storageService.downloadAndStore(
            wikimediaImage.url,
            content.slug
          );
          imageSource = 'wikimedia';
          imageLicense = wikimediaImage.license;
          imageAttribution = wikimediaImage.attribution;
          imageLicenseUrl = wikimediaImage.licenseUrl;
          console.log('✓ Wikimedia image stored:', permanentImageUrl);
        } else {
          // Fallback to AI generation
          console.log(
            '✗ No Wikimedia image found, falling back to Replicate AI...'
          );
          const imagePrompt = await contentGen.generateImagePrompt(
            content.headline,
            sentiment,
            content.manipulation_tactics
          );
          const replicateUrl = await imageGen.generateImage(imagePrompt);
          permanentImageUrl = await storageService.downloadAndStore(
            replicateUrl,
            content.slug
          );
          imageSource = 'replicate';
          imageLicense = 'AI-Generated';
          imageAttribution = null;
          imageLicenseUrl = null;
          console.log('✓ Replicate fallback image stored:', permanentImageUrl);
        }
      } else {
        // AI-generated image for abstract/thematic content
        console.log(
          '[Image Strategy] AI-Generated - creating dramatic image...'
        );
        const imagePrompt = await contentGen.generateImagePrompt(
          content.headline,
          sentiment,
          content.manipulation_tactics
        );
        console.log(`Image prompt: ${imagePrompt.substring(0, 100)}...`);

        const replicateUrl = await imageGen.generateImage(imagePrompt);
        permanentImageUrl = await storageService.downloadAndStore(
          replicateUrl,
          content.slug
        );
        imageSource = 'replicate';
        imageLicense = 'AI-Generated';
        imageAttribution = null;
        imageLicenseUrl = null;
        console.log('✓ Replicate image stored:', permanentImageUrl);
      }
    } catch (imageError: unknown) {
      const errorMessage =
        imageError instanceof Error ? imageError.message : 'Unknown error';
      console.error('✗ Image generation/storage failed:', errorMessage);
      // Continue without image - human can regenerate later if needed
      permanentImageUrl = null;
      imageSource = null;
      imageLicense = null;
      imageAttribution = null;
      imageLicenseUrl = null;
    }

    // Check autonomous mode setting
    const { data: autonomousConfig } = await supabaseAdmin
      .from('automation_config')
      .select('value')
      .eq('key', 'autonomous_mode')
      .single();

    const isAutonomous = autonomousConfig?.value === 'true';
    const contentStatus = isAutonomous ? 'approved' : 'pending';

    console.log(
      `[ContentGeneration] Autonomous mode: ${isAutonomous ? 'ON' : 'OFF'}, Status: ${contentStatus}`
    );

    // Store in database with status based on autonomous mode
    const { data: savedContent, error } = await supabaseAdmin
      .from('generated_content')
      .insert({
        topic_id: topicId,
        headline: content.headline,
        slug: content.slug,
        source_url: sourceUrl, // Preserve original story URL from trending_topics
        image_url: permanentImageUrl, // Permanent Supabase Storage URL or null
        image_source: imageSource,
        image_license: imageLicense,
        image_attribution: imageAttribution,
        image_license_url: imageLicenseUrl,
        person_mentioned: content.person_mentioned,
        sentiment,
        explainer_text: content.explainer_text,
        manipulation_tactics: content.manipulation_tactics,
        sources: content.sources,
        status: contentStatus, // 'approved' if autonomous, 'pending' if review required
        ai_model: 'claude-sonnet-4-5-20250929',
        ai_provider: 'anthropic',
        ai_temperature: 0.8,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      content: savedContent,
      message: 'Content generated and queued for review',
    });
  } catch (error) {
    const err = error as Error;
    console.error('Content generation error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
