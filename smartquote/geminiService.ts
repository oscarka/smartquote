
import { GoogleGenAI } from "@google/genai";

/**
 * Generate smart analysis using Gemini 3 Pro.
 * Follows @google/genai guidelines for initialization and text extraction.
 * Pro model is selected for complex actuarial and product analysis reasoning.
 */
export const getSmartAnalysis = async (quoteData: any) => {
  // Always use process.env.API_KEY directly and initialize inside the call
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
  
  const prompt = `
    作为一名资深精算师和产品经理，请分析以下报价方案：
    报价类型: ${quoteData.type}
    所选项目: ${quoteData.items.join(", ")}
    参数配置: ${JSON.stringify(quoteData.params)}
    计算结果: ${quoteData.total}
    
    请提供：
    1. 方案优势总结
    2. 潜在风险或优化建议
    3. 市场竞争力的简要评估
    请使用中文回复，并保持专业且易懂的语气。
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-pro-preview",
      contents: prompt,
    });
    // response.text is a property, not a method
    return response.text || "暂时无法生成分析结果。";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "暂时无法生成智能分析。";
  }
};
