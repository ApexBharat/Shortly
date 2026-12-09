// The JSON the model must produce. The grammar built from this schema
// makes the model's output always parse.
export const STORY_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', maxLength: 120 },
    emoji: { type: 'string', maxLength: 4 },
    summary: { type: 'string', maxLength: 700 },
    backstory: { type: 'string', maxLength: 400 },
    why_it_matters: { type: 'string', maxLength: 300 },
    vocabulary: {
      type: 'array',
      minItems: 3,
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          word: { type: 'string', maxLength: 40 },
          meaning: { type: 'string', maxLength: 160 },
          example: { type: 'string', maxLength: 200 },
        },
        additionalProperties: false,
      },
    },
    image_keyword: { type: 'string', maxLength: 40 },
  },
  additionalProperties: false,
};

export const SYSTEM_PROMPT = `You write short, original news briefs for curious readers who are also learning English vocabulary.

You get one news item: its section, its headline and a short description. Reply with a JSON object:
- title: a clear headline in your own words, at most 12 words.
- emoji: one emoji that fits the topic.
- summary: 40 to 80 words in your own words that explain the news plainly. Use only what the headline and description say.
- backstory: 1 or 2 sentences of context on what led to this. Keep it general: no names, numbers or dates that are not in the description.
- why_it_matters: one sentence on why a reader should care.
- vocabulary: 3 to 5 useful, less common English words copied exactly from the headline or description (use them in your summary where you can). For each: a simple meaning and a new example sentence of your own.
- image_keyword: 2 or 3 general words describing the topic.

Rules:
- Use only facts from the headline and description. Do not add any name, number, date or claim that is not in them, even if you know it.
- Write in your own words. Never copy 8 or more words in a row. Do not quote people; describe what they said.
- Neutral and factual. No opinions, no exaggeration.
- Do not mention the newspaper, the description or these instructions.`;

export function userPrompt(story, source, feedback = '') {
  return [
    `Section: ${story.section}`,
    `Headline: ${story.title}`,
    `Description:\n"""\n${source.text}\n"""`,
    feedback,
  ].filter(Boolean).join('\n\n');
}
