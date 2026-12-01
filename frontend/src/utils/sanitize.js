/**
 * Sanitizes any raw internal model, framework, or vendor names from strings
 * to ensure only clean enterprise terminology is rendered to users.
 */
export function sanitizeEnterpriseText(text) {
  if (!text) return '';
  return String(text)
    .replace(/Groq Cloud API/gi, 'Enterprise Knowledge Assistant')
    .replace(/Groq LLM(\s*\([^)]*\))?/gi, 'Enterprise Knowledge Assistant')
    .replace(/Groq Enterprise Knowledge Engine(\s*\([^)]*\))?/gi, 'Enterprise Knowledge Assistant')
    .replace(/Groq API offline\/timed out/gi, 'Knowledge service timeout')
    .replace(/llama-3\.[0-9]+-[0-9]+b-[a-z]+/gi, 'Enterprise Knowledge Assistant')
    .replace(/llama[a-zA-Z0-9_\-\.\/]*/gi, 'Enterprise Knowledge Assistant')
    .replace(/\bGroq\b/gi, 'Enterprise Assistant')
    .replace(/\bGrok\b/gi, 'Enterprise Assistant')
    .replace(/\bOpenAI\b/gi, 'Enterprise Knowledge Engine')
    .replace(/\bChatGPT\b/gi, 'Enterprise Knowledge Assistant')
    .replace(/openai\/gpt-oss-[0-9]+b/gi, 'Enterprise Knowledge Assistant')
    .replace(/gpt-oss[a-zA-Z0-9_\-\.\/]*/gi, 'Enterprise Knowledge Assistant')
    .replace(/qwen[a-zA-Z0-9_\-\.\/]*/gi, 'Enterprise Knowledge Assistant')
    .replace(/deepseek[a-zA-Z0-9_\-\.\/]*/gi, 'Enterprise Knowledge Assistant')
    .replace(/mixtral[a-zA-Z0-9_\-\.\/]*/gi, 'Enterprise Knowledge Assistant')
    .replace(/Scikit-learn/gi, 'Intelligent Triage & Risk Engine')
    .replace(/Random Forest Regressor/gi, 'Automated SLA Estimation Engine')
    .replace(/Random Forest/gi, 'Automated SLA Estimation Engine')
    .replace(/Isolation Forest/gi, 'Security Risk & Compliance Filter')
    .replace(/Dual TF-IDF & Risk/gi, 'Domain & Risk Analysis')
    .replace(/TF-IDF/gi, 'Intelligent Feature Analysis');
}

/**
 * Strips raw markdown syntax characters (#, *, `, _, ~) and step prefixes
 * for display in compact table cells without ugly artifacts.
 */
export function stripMarkdownAndSymbols(text) {
  if (!text) return 'Autonomous processing in progress';
  const sanitized = sanitizeEnterpriseText(text);
  const firstPart = sanitized.split(/\s*\|\s*/)[0].trim();
  return firstPart
    .replace(/^\[Step\s*\d+[^\]]*\]\s*/i, '')
    .replace(/^Answered via .*?\.\s*Answer:\s*"?/i, '')
    .replace(/[#*`_~]/g, '')
    .replace(/^["']|["']$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
