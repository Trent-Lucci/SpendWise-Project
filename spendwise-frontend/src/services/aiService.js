export const generateFinancialAdvice = async (transactions) => {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error('Gemini API key is missing. Please define VITE_GEMINI_API_KEY in your .env file.');
  }

  // Format up to 30 recent transactions into a structured string
  const summaryList = transactions.slice(0, 30).map((t) => (
    `- ${t.transaction_date}: ${t.title} (${t.category_name}) -> ${t.type.toUpperCase()} KSh ${t.amount}`
  )).join('\n');

  const promptText = `
You are SpendWise AI, an expert personal financial advisor. 
Analyze the following user transactions (in KES / Kenyan Shillings) and provide 3 clear, actionable savings recommendations.

Transaction Data:
${summaryList}

Formatting Instructions:
- Format response with 3 concise bullet points.
- Highlight specific spending patterns or categories (e.g. food delivery, ride-hailing, subscriptions).
- Keep the tone encouraging, professional, and directly actionable.
`;

  // Updated model to gemini-3.8-flash in the endpoint URL
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: promptText }],
          },
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error?.message || `API error (${response.status})`);
    }

    const outputText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!outputText) {
      throw new Error('No advice received from the AI service.');
    }

    return outputText;
  } catch (err) {
    console.error('Gemini API Error:', err);
    throw err;
  }
};