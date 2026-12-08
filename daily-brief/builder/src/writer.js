import { MODEL } from './config.js';
import { STORY_SCHEMA } from './prompt.js';

// Loads the open model once and returns write(system, user) -> JSON text.
// Runs on the CPU of the machine running the job; nothing is sent anywhere.
export async function createWriter(modelPath, options = MODEL) {
  const { getLlama, LlamaChatSession } = await import('node-llama-cpp');
  const llama = await getLlama({ gpu: false, build: 'never' });
  const model = await llama.loadModel({ modelPath });
  const context = await model.createContext({ contextSize: options.contextSize });
  const sequence = context.getSequence();
  const grammar = await llama.createGrammarForJsonSchema(STORY_SCHEMA);
  return {
    async write(system, user) {
      const session = new LlamaChatSession({ contextSequence: sequence, systemPrompt: system });
      try {
        return await session.prompt(user, { grammar, maxTokens: options.maxTokens, temperature: options.temperature });
      } finally {
        session.dispose({ disposeSequence: false });
      }
    },
    async close() {
      await context.dispose();
      await model.dispose();
      await llama.dispose();
    },
  };
}
