import { ValidationResponseType, ValidationRule } from "@/types";
import { respond, VALID } from "./validationStrategies";

type FileInfo = { name?: string; type?: string; size?: number };

const toList = (value: any): any[] => {
  if (value === undefined || value === null || value === "") return [];
  if (Array.isArray(value)) return value;
  if (typeof FileList !== "undefined" && value instanceof FileList)
    return Array.from(value);
  // An empty plain object is the file field's "nothing selected" fallback.
  if (
    typeof value === "object" &&
    !(value instanceof Blob) &&
    !(value instanceof ArrayBuffer) &&
    Object.keys(value).length === 0
  )
    return [];
  return [value];
};

const getInfo = (item: any): FileInfo => {
  if (typeof Blob !== "undefined" && item instanceof Blob)
    return {
      name: (item as File).name,
      type: item.type,
      size: item.size,
    };
  if (item instanceof ArrayBuffer) return { size: item.byteLength };
  if (typeof item === "string") {
    const dataUrl = /^data:([^;,]*)(;[^,]*)?,(.*)$/s.exec(item);
    if (!dataUrl) return {};
    const [, type, params = "", payload] = dataUrl;
    const isBase64 = /;base64/i.test(params);
    const padding = isBase64 ? (payload.match(/=+$/)?.[0].length ?? 0) : 0;
    return {
      type,
      size: isBase64
        ? Math.floor((payload.length * 3) / 4) - padding
        : decodeURIComponent(payload).length,
    };
  }
  if (item && typeof item === "object")
    return { name: item.name, type: item.type, size: item.size };
  return {};
};

const matchesType = (info: FileInfo, accepted: string): boolean => {
  const pattern = accepted.trim().toLowerCase();
  if (!pattern) return false;
  if (pattern.startsWith("."))
    return !!info.name && info.name.toLowerCase().endsWith(pattern);
  const type = (info.type || "").toLowerCase();
  if (pattern.endsWith("/*")) return type.startsWith(pattern.slice(0, -1));
  return type === pattern;
};

export const validateFiles = (
  value: any,
  rule: ValidationRule
): ValidationResponseType => {
  const files = toList(value);
  // Emptiness is the required rule's job.
  if (!files.length) return VALID;

  if (rule.minFiles !== undefined && files.length < rule.minFiles) {
    return respond(
      false,
      rule,
      `Select at least ${rule.minFiles} file${rule.minFiles === 1 ? "" : "s"}.`
    );
  }

  for (const file of files) {
    const info = getInfo(file);
    const label = info.name ? `"${info.name}"` : "A file";

    if (
      rule.maxSizeMB !== undefined &&
      info.size !== undefined &&
      info.size > rule.maxSizeMB * 1024 * 1024
    ) {
      return respond(
        false,
        rule,
        `${label} is larger than the ${rule.maxSizeMB} MB limit.`
      );
    }

    const hasTypeInfo = info.type !== undefined || info.name !== undefined;
    if (
      rule.fileTypes?.length &&
      hasTypeInfo &&
      !rule.fileTypes.some((accepted) => matchesType(info, accepted))
    ) {
      return respond(
        false,
        rule,
        `${label} is not an allowed file type (${rule.fileTypes.join(", ")}).`
      );
    }
  }

  return VALID;
};
