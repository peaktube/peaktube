import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Taxon } from "./types";
import type { YouTubeVideo } from "./youtube";

export type Suggestion = { topic: string | null; format: string | null };

// One call per submission. Returns nulls (submitter picks manually) if the key
// is missing or the call fails, so submitting never depends on it.
export async function suggestCategory(video: YouTubeVideo, topics: Taxon[], formats: Taxon[]): Promise<Suggestion> {
  if (!process.env.ANTHROPIC_API_KEY) return { topic: null, format: null };

  const schema = z.object({
    topic: z.enum(topics.map((t) => t.slug) as [string, ...string[]]),
    format: z.enum(formats.map((f) => f.slug) as [string, ...string[]]),
  });

  try {
    const client = new Anthropic();
    const response = await client.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 1024,
      output_config: { effort: "low", format: zodOutputFormat(schema) },
      system:
        "You categorize YouTube videos for a curated video site. Pick the single best topic and format. " +
        `Topics: ${topics.map((t) => `${t.slug} (${t.name})`).join(", ")}. ` +
        `Formats: ${formats.map((f) => `${f.slug} (${f.name})`).join(", ")}.`,
      messages: [
        {
          role: "user",
          content:
            `Title: ${video.title}\nChannel: ${video.channelTitle}\nTags: ${video.tags.join(", ")}\n\n` +
            `Description:\n${video.description}`,
        },
      ],
    });
    const out = response.parsed_output;
    return out ? { topic: out.topic, format: out.format } : { topic: null, format: null };
  } catch (error) {
    console.error("suggestCategory failed", error);
    return { topic: null, format: null };
  }
}
