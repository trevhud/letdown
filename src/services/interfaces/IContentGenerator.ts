export interface IContentGenerator {
  generateContent(
    topic: string,
    sentiment: 'left' | 'right' | 'neutral'
  ): Promise<{
    headline: string;
    slug: string;
    explainer_text: string;
    manipulation_tactics: string[];
    sources: Array<{
      title: string;
      url: string;
      credibility: 'high' | 'medium' | 'low';
    }>;
    image_strategy: 'wikimedia' | 'ai-generated';
    person_mentioned: string | null;
    image_prompt: string;
  }>;
  generateHeadline(topic: string, sentiment: 'left' | 'right'): Promise<string>;
  generateExplainer(topic: string): Promise<string>;
}
