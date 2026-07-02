// Purpose: constant values
// Created: 10.03.2011
// Copyright (c) 2011-2018, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/tools/codepage.py — DXF codepage <-> Python codec-name mapping.
// See CONVENTIONS.md.

// PORT: upstream keeps these module-level dicts lowercase (codepage_to_encoding,
// encoding_to_codepage); we mirror that naming, as const.ts does for its maps.
export const codepage_to_encoding: Record<string, string> = {
  "874": "cp874", // Thai,
  "932": "cp932", // Japanese
  "936": "gbk", // UnifiedChinese
  "949": "cp949", // Korean
  "950": "cp950", // TradChinese
  "1250": "cp1250", // CentralEurope
  "1251": "cp1251", // Cyrillic
  "1252": "cp1252", // WesternEurope
  "1253": "cp1253", // Greek
  "1254": "cp1254", // Turkish
  "1255": "cp1255", // Hebrew
  "1256": "cp1256", // Arabic
  "1257": "cp1257", // Baltic
  "1258": "cp1258", // Vietnam
};

export const encoding_to_codepage: Record<string, string> = Object.fromEntries(
  Object.entries(codepage_to_encoding).map(([ansi, codec]) => [codec, ansi]),
);

export function isSupportedEncoding(encoding = "cp1252"): boolean {
  return encoding in encoding_to_codepage;
}

export function toencoding(dxfcodepage: string): string {
  for (const [codepage, encoding] of Object.entries(codepage_to_encoding)) {
    if (dxfcodepage.endsWith(codepage)) {
      return encoding;
    }
  }
  return "cp1252";
}

export function tocodepage(encoding: string): string {
  return "ANSI_" + (encoding_to_codepage[encoding] ?? "1252");
}
