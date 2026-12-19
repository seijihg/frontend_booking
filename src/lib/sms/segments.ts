const GSM_BASIC = new Set(
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
);
// Each costs two characters (escape + code).
const GSM_EXTENSION = new Set("^{}\\[~]|€");

export function countSmsSegments(text: string): {
  encoding: "GSM-7" | "UCS-2";
  length: number;
  segments: number;
} {
  let gsmLength = 0;
  let isGsm = true;
  for (const ch of text) {
    if (GSM_BASIC.has(ch)) gsmLength += 1;
    else if (GSM_EXTENSION.has(ch)) gsmLength += 2;
    else {
      isGsm = false;
      break;
    }
  }

  if (isGsm) {
    return {
      encoding: "GSM-7",
      length: gsmLength,
      segments: gsmLength === 0 ? 0 : gsmLength <= 160 ? 1 : Math.ceil(gsmLength / 153),
    };
  }
  const length = text.length; // UTF-16 code units
  return {
    encoding: "UCS-2",
    length,
    segments: length <= 70 ? 1 : Math.ceil(length / 67),
  };
}
