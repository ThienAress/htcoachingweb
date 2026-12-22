// Chỉ ghép các nhãn cố định. Trình duyệt dựa trên Chromium cũng có thể
// khai báo Chrome và Safari, còn iPhone/iPad thường có cả "Mac OS X".
const browsers = [
  [/\b(?:Coc_Coc_Browser|CocCoc|CocCocBrowser)\//i, "Cốc Cốc"],
  [/\b(?:Edg|Edge|EdgA|EdgiOS)\//i, "Edge"],
  [/\b(?:Firefox|FxiOS)\//i, "Firefox"],
  [/\b(?:OPR|Opera)\//i, "Opera"],
  [/\bSamsungBrowser\//i, "Samsung Internet"],
  [/\b(?:Chrome|CriOS)\//i, "Chrome"],
  [/\bSafari\//i, "Safari"],
];

const systems = [
  [/\biPhone\b/i, "iPhone"],
  [/\biPad\b/i, "iPad"],
  [/\bAndroid\b/i, "Android"],
  [/\bWindows\b/i, "Windows"],
  [/\b(?:Macintosh|Mac OS X)\b/i, "macOS"],
  [/\bCrOS\b/i, "ChromeOS"],
  [/\bLinux\b/i, "Linux"],
];

export const deviceLabel = (userAgent) => {
  if (typeof userAgent !== "string" || !userAgent || userAgent.length > 2048) return null;
  const browser = browsers.find(([pattern]) => pattern.test(userAgent))?.[1];
  const system = systems.find(([pattern]) => pattern.test(userAgent))?.[1];
  return browser && system ? browser + " · " + system : null;
};
