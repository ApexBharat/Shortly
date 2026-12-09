// The JSON the model must produce. The grammar built from this schema
// makes the model's output always parse.
export const STORY_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', maxLength: 120 },
    emoji: { type: 'string', maxLength: 4 },
    summary: { type: 'string', maxLength: 2000 },
    backstory: { type: 'string', maxLength: 700 },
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

export const SYSTEM_PROMPT = `You write short, original news explainers for curious readers who are also learning English vocabulary.

You get one news report: its section, headline and source text. Reply with a JSON object:
- title: a clear headline in your own words, at most 12 words.
- emoji: one emoji that fits the topic.
- summary: 150 to 250 words in your own words, in 2 or 3 paragraphs separated by a blank line. If the source text is short, write a summary about as long as the source (one paragraph is fine). Never pad or add anything from memory.
- backstory: 2 to 4 sentences on what led to this, using only what the source text says or clearly implies.
- why_it_matters: one sentence on why a reader should care.
- vocabulary: 3 to 5 useful, less common English words copied exactly from the source text (use them in your summary where you can). For each: a simple meaning and a new example sentence of your own.
- image_keyword: 2 or 3 general words describing the topic.

Rules:
- Use only facts from the source text. Do not add any name, number, date or claim that is not in it.
- Write in your own words. Never copy 8 or more words in a row from the source. Do not quote people; describe what they said.
- Neutral and factual. No opinions, no exaggeration.
- Do not mention the newspaper, the source text or these instructions.`;

export function userPrompt(story, source, feedback = '') {
  return [
    `Section: ${story.section}`,
    `Headline: ${story.title}`,
    source.from === 'rss' ? 'Note: only a short description of this report is available. Keep every field short and add nothing that is not in it.' : '',
    `Source text:\n"""\n${source.text}\n"""`,
    feedback,
  ].filter(Boolean).join('\n\n');
}
