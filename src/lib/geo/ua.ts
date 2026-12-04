export type DeviceType = "desktop" | "mobile" | "tablet" | "bot" | "unknown";

export interface ParsedUserAgent {
  browser: string | null;
  os: string | null;
  device: DeviceType;
  isBot: boolean;
}

const BOT_PATTERN =
  /(bot|crawler|spider|slurp|bingpreview|facebookexternalhit|headlesschrome|phantomjs|lighthouse|pagespeed|pingdom|uptime-robot|gtmetrix|curl\/|wget\/|python-requests|aiohttp|go-http-client|axios\/|node-fetch|undici|java\/)/i;

function matchBrowser(ua: string): string | null {
  if (/EdgA?\//.test(ua)) return "Edge";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/SamsungBrowser\//.test(ua)) return "Samsung Internet";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Chrome\/|CriOS\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return null;
}

function matchOs(ua: string): string | null {
  if (/Windows NT/.test(ua)) return "Windows";
  if (/Android/.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/.test(ua)) return "iOS";
  if (/Mac OS X/.test(ua)) return "macOS";
  if (/CrOS/.test(ua)) return "ChromeOS";
  if (/Linux/.test(ua)) return "Linux";
  return null;
}

function matchDevice(ua: string, isBot: boolean): DeviceType {
  if (isBot) return "bot";
  if (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua)) return "tablet";
  if (/Mobile|iPhone|iPod|Android|Windows Phone/i.test(ua)) return "mobile";
  return ua ? "desktop" : "unknown";
}

export function parseUserAgent(raw: string | null | undefined): ParsedUserAgent {
  const ua = (raw ?? "").trim();
  const isBot = !ua || BOT_PATTERN.test(ua);
  return {
    browser: matchBrowser(ua),
    os: matchOs(ua),
    device: matchDevice(ua, isBot),
    isBot,
  };
}
