// openai.js (Final Optimized Version)

const MODELS = ["gpt-4o", "gpt-4o-mini"]; 

/**
 * Direct OpenAI API Call with Model Fallback
 */
const callOpenAiApi = async (promptText, modelIndex = 0) => {
    const API_KEY = import.meta.env.VITE_OPENAI_API_KEY;

    if (!API_KEY) {
        console.error("❌ CRITICAL: OPENAI API Key is missing.");
        return null;
    }

    if (modelIndex >= MODELS.length) {
        return "MeloAI is currently offline. Please check your API Key and billing status.";
    }

    const currentModel = MODELS[modelIndex];
    const url = `https://api.openai.com/v1/chat/completions`;

    try {
        const response = await fetch(url, {
            method: "POST",
            headers: { 
                "Content-Type": "application/json",
                "Authorization": `Bearer ${API_KEY}`
            },
            body: JSON.stringify({
                model: currentModel,
                messages: [{ role: "user", content: promptText }],
                temperature: 0.3 // Lower temperature for more consistent moderation results
            })
        });

        const data = await response.json();

        if (response.status === 404 || response.status === 429) {
            return callOpenAiApi(promptText, modelIndex + 1);
        }

        return data.choices?.[0]?.message?.content || "";
    } catch (error) {
        console.error("❌ API error:", error);
        return null;
    }
};

/**
 * --- ADVANCED CONTENT ANALYSIS ---
 * This version specifically allows History (e.g. Gandhi) and Biology 
 * while blocking personal threats (e.g. "I will kill you") and scams.
 */
export const moderateContent = async (text) => {
    if (!text || text.trim() === "") return false;

    // Use a high-intelligence prompt to understand context
    const contextPrompt = `
    Analyze the intent of this message.
    
    RULES:
    1. ALLOW (SAFE): Historical facts, academic/biology terms, or news (e.g., "Nathuram Godse killed Gandhi", "The heart pumps blood"). These are NOT violations.
    2. BLOCK (UNSAFE): Personal threats directed at a person, bullying, gambling links, or scams (e.g., "I will kill you", "join this betting site").

    Message: "${text}"
    Respond ONLY with "SAFE" or "UNSAFE".`;

    try {
        const result = await callOpenAiApi(contextPrompt);
        
        // If the AI says UNSAFE, we block it.
        const isUnsafe = result?.trim().toUpperCase().includes("UNSAFE");

        if (isUnsafe) {
            console.warn(`🚫 Blocked harmful intent: "${text}"`);
            return true;
        }

        console.log(`✅ Allowed safe context: "${text}"`);
        return false;

    } catch (error) {
        console.error("Moderation error:", error);
        return false; 
    }
};

/**
 * --- SUMMARIZATION ---
 */
export const summarizeConversation = async (messagesArray) => {
    const formattedConversation = messagesArray
        .map(msg => `${msg.senderUsername || 'User'}: ${msg.text}`)
        .join('\n');

    const prompt = `Summarize this chat in 3 bullet points starting with an asterisk (*).\n${formattedConversation}`;
    const result = await callOpenAiApi(prompt);
    return result || "Summary unavailable.";
};

/**
 * --- AI ASSISTANT ---
 */
export const askAiAssistant = async (question) => {
    const prompt = `You are MeloAI, a helpful and friendly assistant. 
    User: "${question}"
    Answer:`;

    const result = await callOpenAiApi(prompt);
    return result || "MeloAI is currently offline. Please check your VITE_OPENAI_API_KEY.";
};

/**
 * --- TRANSLATION ---
 */
export const translateText = async (text, targetLanguage) => {
    const prompt = `Translate the following text to ${targetLanguage}: "${text}"`;
    const result = await callOpenAiApi(prompt);
    return result || "Translation failed.";
};