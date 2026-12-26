import { ValidationResponseType, ValidationRule } from "@/types";
import {
  isEmpty,
  isString,
  respond,
  VALID,
  wrongKind,
} from "./validationStrategies";

const patterns = {
  ip: /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/,
  ipPort:
    /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?):(\d{1,5})$/,
  // Scheme + host (localhost, IPv4, [IPv6], a dotted name with a TLD, or a
  // single-label name such as a LAN/docker service that isn't all digits),
  // then optional port and path/query/fragment.
  absolute:
    /^https?:\/\/(?:[^\s/?#@]+@)?(?:localhost|\[[\da-f:.]+\]|(?:\d{1,3}\.){3}\d{1,3}|(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:\p{L}{2,}|xn--[a-z\d-]+)|(?!\d+(?![\p{L}\p{N}-]))[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?)(?::\d{1,5})?(?:[/?#]\S*)?$/iu,
  relative: /^[\/\w.-]+(\/)?(\?[\w.%-=&]*)?(#[\w-]*)?$/,
  protocolRelative: /^\/\/[\w.-]+\.[a-z]{2,}(\/.*)?$/,
  localhost: /^(https?:\/\/)?localhost(:\d+)?[\/\w.-]*\/?$/,
  ipUrl: /^(https?:\/\/)?(\d{1,3}\.){3}\d{1,3}(:\d+)?[\/\w.-]*\/?$/,
};

const isAbsoluteUrl = (value: string): boolean => {
  if (!patterns.absolute.test(value)) return false;
  try {
    new URL(value); // rejects out-of-range IPv4 octets and ports
    return true;
  } catch {
    return false;
  }
};

export const validate = (
  value: any,
  rule: ValidationRule
): ValidationResponseType => {
  if (isEmpty(value)) return VALID;
  if (!isString(value)) return wrongKind(rule, "a string");

  const trimmedValue = value.trim();

  // Handle IP validation
  if (
    rule.validateAs === "ip" ||
    (!rule.validateAs && patterns.ip.test(trimmedValue))
  ) {
    return respond(
      patterns.ip.test(trimmedValue),
      rule,
      "Invalid IP address format (e.g., 192.168.1.1)"
    );
  }

  // Handle IP:Port validation
  if (rule.validateAs === "ipPort" || patterns.ipPort.test(trimmedValue)) {
    if (!patterns.ipPort.test(trimmedValue)) {
      return respond(
        false,
        rule,
        "Invalid IP:Port format (e.g., 192.168.1.1:8080)"
      );
    }

    const port = parseInt(trimmedValue.split(":")[1]);
    if (port < 1 || port > 65535) {
      return respond(false, rule, "Port must be between 1 and 65535");
    }
    return VALID;
  }

  // Handle URL validation
  const isAbsolute = isAbsoluteUrl(trimmedValue);
  const isRelative = patterns.relative.test(trimmedValue);
  const isHttps = trimmedValue.startsWith("https://");
  const hasProtocol = /^https?:\/\//i.test(trimmedValue);

  if (rule.requireAbsolute && !isAbsolute) {
    return respond(
      false,
      rule,
      "Absolute URL with http:// or https:// is required."
    );
  }

  if (rule.requireHttps && (!isHttps || !hasProtocol)) {
    return respond(false, rule, "HTTPS URL is required.");
  }

  if (rule.allowRelative === false && isRelative) {
    return respond(false, rule, "Relative paths are not allowed.");
  }

  const isValid =
    isAbsolute ||
    isRelative ||
    patterns.protocolRelative.test(trimmedValue) ||
    patterns.localhost.test(trimmedValue) ||
    patterns.ipUrl.test(trimmedValue);

  return respond(isValid, rule, "Invalid URL format");
};
