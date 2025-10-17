// src/lib/ai-service.ts
export interface AIResponse {
  success: boolean;
  data?: string;
  error?: string;
}

class AIService {
  private apiKey: string;
  private endpoint: string;

  constructor() {
    // ⚠️ paste your OpenRouter key directly here
    this.apiKey = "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";
    this.endpoint = "https://openrouter.ai/api/v1/chat/completions";
  }

  private createDataSummary(data: any[], filename: string): string {
    if (!data || data.length === 0) return `No data found in ${filename}`;
    const sample = data.slice(0, 5);
    const cols = Object.keys(sample[0] || {});
    return `File: ${filename}\nRows: ${data.length}\nColumns: ${cols.join(", ")}\n\nSample:\n${JSON.stringify(sample, null, 2)}`;
  }

  async streamChatResponse(
    userMessage: string,
    dataContext: any[],
    filename: string,
    onChunk: (text: string) => void
  ): Promise<AIResponse> {
    try {
      const summary = this.createDataSummary(dataContext, filename);
      const body = {
        model: "meta-llama/llama-3-8b-instruct",
        messages: [
          { role: "system", content: "You are a professional data analyst AI. Use the dataset context to assist the user." },
          { role: "system", content: summary },
          { role: "user", content: userMessage },
        ],
        stream: true,
      };

      const resp = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://yourapp.example", // required by OpenRouter
          "X-Title": "DataMind AI", // optional name
        },
        body: JSON.stringify(body),
      });

      if (!resp.body) throw new Error("No response body (stream) found.");

      const reader = resp.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let partial = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n").filter(line => line.trim().startsWith("data:"));

        for (const line of lines) {
          if (line.includes("[DONE]")) return { success: true, data: partial };

          try {
            const json = JSON.parse(line.replace(/^data:\s*/, ""));
            const delta = json?.choices?.[0]?.delta?.content;
            if (delta) {
              partial += delta;
              onChunk(delta);
            }
          } catch {
            // ignore malformed partial JSON chunks
          }
        }
      }

      return { success: true, data: partial };
    } catch (err: any) {
      console.error("OpenRouter streaming error:", err);
      return { success: false, error: err.message };
    }
  }
}

export const aiService = new AIService();
