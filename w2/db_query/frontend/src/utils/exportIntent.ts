/** Parse natural-language export / query-export intents. */

import type { ExportFormat } from "./export";

export type NlIntent =
  | { kind: "export_only"; format: ExportFormat }
  | { kind: "query_and_export"; format: ExportFormat; queryText: string }
  | { kind: "query_only"; queryText: string };

const EXPORT_ONLY =
  /^(?:请?)?(?:把|将)?(?:这次|当前|刚才)?(?:的)?(?:查询)?(?:结果)?(?:导出|下载|保存)(?:为|成|成)?\s*(csv|json|CSV|JSON)?\s*(?:文件)?[.!。！]?$/i;

const EXPORT_AS =
  /(?:导出|下载|保存)(?:为|成|成)?\s*(csv|json)/i;

const EXPORT_EN =
  /export\s+(?:as\s+|to\s+)?(csv|json)/i;

function detectFormat(text: string): ExportFormat | null {
  const m = text.match(EXPORT_AS) || text.match(EXPORT_EN);
  if (m?.[1]) {
    return m[1].toLowerCase() as ExportFormat;
  }
  if (/csv/i.test(text) && !/json/i.test(text)) return "csv";
  if (/json/i.test(text) && !/csv/i.test(text)) return "json";
  // bare “导出” defaults to csv
  if (/(?:导出|下载|保存|export)/i.test(text)) return "csv";
  return null;
}

/**
 * Classify a natural-language utterance for query / export flows.
 */
export function parseNlIntent(raw: string): NlIntent {
  const text = raw.trim();
  if (!text) {
    return { kind: "query_only", queryText: text };
  }

  const exportOnly = text.match(EXPORT_ONLY);
  if (exportOnly) {
    const format = (exportOnly[1]?.toLowerCase() as ExportFormat) || "csv";
    return { kind: "export_only", format };
  }

  // Short export phrases without a real query
  if (
    /^(?:导出|下载|保存|export)\b/i.test(text) &&
    text.length < 40 &&
    !/(查询|统计|列出|显示|show|select|where|from)/i.test(text)
  ) {
    return { kind: "export_only", format: detectFormat(text) || "csv" };
  }

  const format = detectFormat(text);
  if (format && /(?:导出|下载|保存|export)/i.test(text)) {
    const queryText = text
      .replace(EXPORT_AS, "")
      .replace(EXPORT_EN, "")
      .replace(/[，,]\s*(?:并|然后|再)?\s*(?:导出|下载|保存).*$/i, "")
      .replace(/(?:并|然后|再)?\s*(?:导出|下载|保存).*$/i, "")
      .replace(/[.!。！]+$/g, "")
      .trim();
    if (queryText.length >= 5) {
      return { kind: "query_and_export", format, queryText };
    }
    return { kind: "export_only", format };
  }

  return { kind: "query_only", queryText: text };
}
