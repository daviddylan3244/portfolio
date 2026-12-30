// The AIs that say who they are when they open a page: the word in their user agent, whose they
// are and why they come, as the companies themselves say it (December 2026). vercel.json sends
// them to api/ai.mjs.
export const ASKED = 'Somebody asked it';
const SEARCH = 'For its search';
const TRAINING = 'For training';

const AIS = {
    'ChatGPT-User': ['ChatGPT', ASKED],
    'ChatGPT-Agent': ['ChatGPT', ASKED],
    'OAI-SearchBot': ['ChatGPT', SEARCH],
    GPTBot: ['ChatGPT', TRAINING],
    'Claude-User': ['Claude', ASKED],
    'Claude-SearchBot': ['Claude', SEARCH],
    ClaudeBot: ['Claude', TRAINING],
    'Perplexity-User': ['Perplexity', ASKED],
    PerplexityBot: ['Perplexity', SEARCH],
    'Google-Agent': ['Gemini', ASKED],
    'Google-GeminiNotebook': ['Gemini', ASKED],
    'Meta-ExternalFetcher': ['Meta AI', ASKED],
    'Meta-WebIndexer': ['Meta AI', SEARCH],
    'Meta-ExternalAgent': ['Meta AI', TRAINING],
    'Amzn-User': ['Amazon', ASKED],
    'Amzn-SearchBot': ['Amazon', SEARCH],
    Amazonbot: ['Amazon', TRAINING],
    Applebot: ['Apple', SEARCH],
    DuckAssistBot: ['DuckDuckGo', ASKED],
    'MistralAI-User': ['Mistral', ASKED],
    'MistralAI-Index': ['Mistral', SEARCH],
    'MistralAI-Training': ['Mistral', TRAINING],
    Bytespider: ['ByteDance', TRAINING],
};
const WORDS = Object.keys(AIS).map((who) => [who, who.toLowerCase()]);

export const nameOfAi = (who) => AIS[who]?.[0] || who;
export const whyItCame = (who) => AIS[who]?.[1] || 'It didn\'t say';

// The word of the AI that sent these headers, or nothing. ChatGPT's own browser looks like
// anybody's, but it signs what it asks for.
export const aiOf = (headers) => {
    const said = (headers.get('user-agent') || '').toLowerCase();
    const [who] = WORDS.find(([, word]) => said.includes(word)) || [];
    return who || (/chatgpt\.com/.test(headers.get('signature-agent') || '') ? 'ChatGPT-Agent' : '');
};
