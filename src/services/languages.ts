export interface WorldLanguage {
  code: string;
  iso3: string;
  name: string;
  koName: string;
  aliases: string[];
}

export const WORLD_LANGUAGES: WorldLanguage[] = [
  { code: "en", iso3: "eng", name: "English", koName: "영어", aliases: ["en", "eng", "english"] },
  { code: "ko", iso3: "kor", name: "Korean", koName: "한국어", aliases: ["ko", "kor", "korean", "south korea", "korea"] },
  { code: "ja", iso3: "jpn", name: "Japanese", koName: "일본어", aliases: ["ja", "jpn", "japanese", "japan"] },
  { code: "zh", iso3: "chi", name: "Chinese", koName: "중국어", aliases: ["zh", "chi", "zho", "chinese", "china", "chs", "cht", "zht", "zhe", "zhc", "mandarin", "cantonese"] },
  { code: "es", iso3: "spa", name: "Spanish", koName: "스페인어", aliases: ["es", "spa", "spl", "spanish", "spain", "mexico"] },
  { code: "fr", iso3: "fre", name: "French", koName: "프랑스어", aliases: ["fr", "fre", "fra", "french", "france"] },
  { code: "de", iso3: "ger", name: "German", koName: "독일어", aliases: ["de", "ger", "deu", "german", "germany"] },
  { code: "it", iso3: "ita", name: "Italian", koName: "이탈리아어", aliases: ["it", "ita", "italian", "italy"] },
  { code: "pt-br", iso3: "pob", name: "Portuguese (BR)", koName: "포르투갈어(브라질)", aliases: ["pt-br", "pob", "pb", "brazil"] },
  { code: "pt", iso3: "por", name: "Portuguese", koName: "포르투갈어", aliases: ["pt", "por", "portuguese", "portugal"] },
  { code: "ru", iso3: "rus", name: "Russian", koName: "러시아어", aliases: ["ru", "rus", "russian", "russia"] },
  { code: "ar", iso3: "ara", name: "Arabic", koName: "아랍어", aliases: ["ar", "ara", "arabic"] },
  { code: "hi", iso3: "hin", name: "Hindi", koName: "힌디어", aliases: ["hi", "hin", "hindi", "india"] },
  { code: "af", iso3: "afr", name: "Afrikaans", koName: "아프리칸스어", aliases: ["af", "afr", "afrikaans"] },
  { code: "sq", iso3: "alb", name: "Albanian", koName: "알바니아어", aliases: ["sq", "alb", "sqi", "albanian"] },
  { code: "hy", iso3: "arm", name: "Armenian", koName: "아르메니아어", aliases: ["hy", "arm", "hye", "armenian"] },
  { code: "az", iso3: "aze", name: "Azerbaijani", koName: "아제르바이잔어", aliases: ["az", "aze", "azerbaijani"] },
  { code: "eu", iso3: "baq", name: "Basque", koName: "바스크어", aliases: ["eu", "baq", "eus", "basque"] },
  { code: "bn", iso3: "ben", name: "Bengali", koName: "벵골어", aliases: ["bn", "ben", "bengali"] },
  { code: "bs", iso3: "bos", name: "Bosnian", koName: "보스니아어", aliases: ["bs", "bos", "bosnian"] },
  { code: "bg", iso3: "bul", name: "Bulgarian", koName: "불가리아어", aliases: ["bg", "bul", "bulgarian"] },
  { code: "ca", iso3: "cat", name: "Catalan", koName: "카탈루냐어", aliases: ["ca", "cat", "catalan"] },
  { code: "hr", iso3: "hrv", name: "Croatian", koName: "크로아티아어", aliases: ["hr", "hrv", "croatian"] },
  { code: "cs", iso3: "cze", name: "Czech", koName: "체코어", aliases: ["cs", "cze", "ces", "czech"] },
  { code: "da", iso3: "dan", name: "Danish", koName: "덴마크어", aliases: ["da", "dan", "danish", "denmark"] },
  { code: "nl", iso3: "dut", name: "Dutch", koName: "네덜란드어", aliases: ["nl", "dut", "nld", "dutch", "netherlands"] },
  { code: "et", iso3: "est", name: "Estonian", koName: "에스토니아어", aliases: ["et", "est", "estonian"] },
  { code: "fi", iso3: "fin", name: "Finnish", koName: "핀란드어", aliases: ["fi", "fin", "finnish", "finland"] },
  { code: "gl", iso3: "glg", name: "Galician", koName: "갈리시아어", aliases: ["gl", "glg", "galician"] },
  { code: "ka", iso3: "geo", name: "Georgian", koName: "조지아어", aliases: ["ka", "geo", "kat", "georgian"] },
  { code: "el", iso3: "gre", name: "Greek", koName: "그리스어", aliases: ["el", "gre", "ell", "greek", "greece"] },
  { code: "he", iso3: "heb", name: "Hebrew", koName: "히브리어", aliases: ["he", "heb", "hebrew", "israel"] },
  { code: "hu", iso3: "hun", name: "Hungarian", koName: "헝가리어", aliases: ["hu", "hun", "hungarian", "hungary"] },
  { code: "is", iso3: "ice", name: "Icelandic", koName: "아이슬란드어", aliases: ["is", "ice", "isl", "icelandic"] },
  { code: "id", iso3: "ind", name: "Indonesian", koName: "인도네시아어", aliases: ["id", "ind", "indonesian", "indonesia"] },
  { code: "ga", iso3: "gle", name: "Irish", koName: "아일랜드어", aliases: ["ga", "gle", "irish"] },
  { code: "kn", iso3: "kan", name: "Kannada", koName: "칸나다어", aliases: ["kn", "kan", "kannada"] },
  { code: "kk", iso3: "kaz", name: "Kazakh", koName: "카자흐어", aliases: ["kk", "kaz", "kazakh"] },
  { code: "lv", iso3: "lav", name: "Latvian", koName: "라트비아어", aliases: ["lv", "lav", "latvian"] },
  { code: "lt", iso3: "lit", name: "Lithuanian", koName: "리투아니아어", aliases: ["lt", "lit", "lithuanian"] },
  { code: "mk", iso3: "mac", name: "Macedonian", koName: "마케도니아어", aliases: ["mk", "mac", "mkd", "macedonian"] },
  { code: "ms", iso3: "may", name: "Malay", koName: "말레이어", aliases: ["ms", "may", "msa", "malay"] },
  { code: "ml", iso3: "mal", name: "Malayalam", koName: "말라얄람어", aliases: ["ml", "mal", "malayalam"] },
  { code: "mr", iso3: "mar", name: "Marathi", koName: "마라티어", aliases: ["mr", "mar", "marathi"] },
  { code: "mn", iso3: "mon", name: "Mongolian", koName: "몽골어", aliases: ["mn", "mon", "mongolian"] },
  { code: "no", iso3: "nor", name: "Norwegian", koName: "노르웨이어", aliases: ["no", "nor", "nob", "nno", "norwegian", "norway"] },
  { code: "fa", iso3: "per", name: "Persian", koName: "페르시아어", aliases: ["fa", "per", "fas", "persian", "iran"] },
  { code: "pl", iso3: "pol", name: "Polish", koName: "폴란드어", aliases: ["pl", "pol", "polish", "poland"] },
  { code: "pa", iso3: "pan", name: "Punjabi", koName: "펀자브어", aliases: ["pa", "pan", "punjabi"] },
  { code: "ro", iso3: "rum", name: "Romanian", koName: "루마니아어", aliases: ["ro", "rum", "ron", "romanian", "romania"] },
  { code: "sr", iso3: "srp", name: "Serbian", koName: "세르비아어", aliases: ["sr", "srp", "serbian"] },
  { code: "sk", iso3: "slo", name: "Slovak", koName: "슬로바키아어", aliases: ["sk", "slo", "slk", "slovak"] },
  { code: "sl", iso3: "slv", name: "Slovenian", koName: "슬로베니아어", aliases: ["sl", "slv", "slovenian"] },
  { code: "sw", iso3: "swa", name: "Swahili", koName: "스와힐리어", aliases: ["sw", "swa", "swahili"] },
  { code: "sv", iso3: "swe", name: "Swedish", koName: "스웨덴어", aliases: ["sv", "swe", "swedish", "sweden"] },
  { code: "tl", iso3: "tgl", name: "Tagalog", koName: "타갈로그어", aliases: ["tl", "tgl", "tagalog", "fil", "filipino"] },
  { code: "ta", iso3: "tam", name: "Tamil", koName: "타밀어", aliases: ["ta", "tam", "tamil"] },
  { code: "te", iso3: "tel", name: "Telugu", koName: "텔루구어", aliases: ["te", "tel", "telugu"] },
  { code: "th", iso3: "tha", name: "Thai", koName: "태국어", aliases: ["th", "tha", "thai", "thailand"] },
  { code: "tr", iso3: "tur", name: "Turkish", koName: "터키어", aliases: ["tr", "tur", "turkish", "turkey"] },
  { code: "uk", iso3: "ukr", name: "Ukrainian", koName: "우크라이나어", aliases: ["uk", "ukr", "ukrainian", "ukraine"] },
  { code: "ur", iso3: "urd", name: "Urdu", koName: "우르두어", aliases: ["ur", "urd", "urdu"] },
  { code: "vi", iso3: "vie", name: "Vietnamese", koName: "베트남어", aliases: ["vi", "vie", "vietnamese", "vietnam"] },
];

export function findWorldLang(token: string): WorldLanguage | undefined {
  const clean = token.trim().toLowerCase();
  if (!clean) return undefined;
  return (
    WORLD_LANGUAGES.find((l) => l.code === clean || l.iso3 === clean || l.aliases.includes(clean)) ??
    WORLD_LANGUAGES.find((l) => l.aliases.includes(clean.split(/[-_]/)[0]))
  );
}

export function getLanguageDisplayName(lang: WorldLanguage, appLang: "en" | "ko"): string {
  return appLang === "ko" ? lang.koName : lang.name;
}

export function parseLangPrefs(csv: string): string[] {
  const out: string[] = [];
  for (const part of (csv || "").split(",")) {
    const found = findWorldLang(part);
    if (found && !out.includes(found.code)) {
      out.push(found.code);
    }
  }
  return out.length > 0 ? out : ["en"];
}

export function serializeLangPrefs(codes: string[]): string {
  const tokens: string[] = [];
  for (const code of codes) {
    const found = findWorldLang(code);
    if (found) {
      if (!tokens.includes(found.iso3)) tokens.push(found.iso3);
      if (!tokens.includes(found.code)) tokens.push(found.code);
    }
  }
  return tokens.length > 0 ? tokens.join(",") : "eng,en";
}

export function formatLangPrefsLabel(csv: string, appLang: "en" | "ko" = "en"): string {
  const codes = parseLangPrefs(csv);
  return codes
    .map((c) => {
      const lang = WORLD_LANGUAGES.find((l) => l.code === c);
      return lang ? getLanguageDisplayName(lang, appLang) : c.toUpperCase();
    })
    .join(", ");
}

export function inferOriginalLanguage(
  meta?: { language?: string; country?: string } | null
): string | null {
  if (!meta) return null;
  const candidates = [meta.language, meta.country]
    .filter(Boolean)
    .flatMap((v) => String(v).split(/[,/]+/))
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  for (const c of candidates) {
    const found = findWorldLang(c);
    if (found) {
      return `${found.iso3},${found.code}`;
    }
  }
  return null;
}

export interface MetadataLanguage {
  tag: string;
  name: string;
  koName: string;
  aliases: string[];
}

export const METADATA_LANGUAGES: MetadataLanguage[] = [
  { tag: "en-US", name: "English (US)", koName: "영어 (미국)", aliases: ["en", "eng", "english", "us", "usa"] },
  { tag: "en-GB", name: "English (UK)", koName: "영어 (영국)", aliases: ["en-gb", "uk", "british", "english"] },
  { tag: "ko-KR", name: "Korean", koName: "한국어", aliases: ["ko", "kor", "korean", "korea"] },
  { tag: "ja-JP", name: "Japanese", koName: "일본어", aliases: ["ja", "jpn", "japanese", "japan"] },
  { tag: "zh-CN", name: "Chinese (Simplified)", koName: "중국어 (간체)", aliases: ["zh", "chi", "zho", "chinese", "chs", "simplified", "china"] },
  { tag: "zh-TW", name: "Chinese (Traditional)", koName: "중국어 (번체)", aliases: ["zh-tw", "cht", "zht", "traditional", "taiwan", "hk"] },
  { tag: "es-ES", name: "Spanish (Spain)", koName: "스페인어 (스페인)", aliases: ["es", "spa", "spanish", "spain"] },
  { tag: "es-MX", name: "Spanish (Latin America)", koName: "스페인어 (중남미)", aliases: ["es-mx", "es-419", "spanish", "mexico", "latam"] },
  { tag: "fr-FR", name: "French", koName: "프랑스어", aliases: ["fr", "fre", "fra", "french", "france"] },
  { tag: "de-DE", name: "German", koName: "독일어", aliases: ["de", "ger", "deu", "german", "germany"] },
  { tag: "it-IT", name: "Italian", koName: "이탈리아어", aliases: ["it", "ita", "italian", "italy"] },
  { tag: "pt-BR", name: "Portuguese (BR)", koName: "포르투갈어 (브라질)", aliases: ["pt-br", "pob", "portuguese", "brazil"] },
  { tag: "pt-PT", name: "Portuguese (PT)", koName: "포르투갈어 (포르투갈)", aliases: ["pt", "por", "portuguese", "portugal"] },
  { tag: "ru-RU", name: "Russian", koName: "러시아어", aliases: ["ru", "rus", "russian", "russia"] },
  { tag: "ar-SA", name: "Arabic", koName: "아랍어", aliases: ["ar", "ara", "arabic"] },
  { tag: "hi-IN", name: "Hindi", koName: "힌디어", aliases: ["hi", "hin", "hindi", "india"] },
  { tag: "nl-NL", name: "Dutch", koName: "네덜란드어", aliases: ["nl", "dut", "nld", "dutch", "netherlands"] },
  { tag: "sv-SE", name: "Swedish", koName: "스웨덴어", aliases: ["sv", "swe", "swedish", "sweden"] },
  { tag: "no-NO", name: "Norwegian", koName: "노르웨이어", aliases: ["no", "nor", "nob", "norwegian", "norway"] },
  { tag: "da-DK", name: "Danish", koName: "덴마크어", aliases: ["da", "dan", "danish", "denmark"] },
  { tag: "fi-FI", name: "Finnish", koName: "핀란드어", aliases: ["fi", "fin", "finnish", "finland"] },
  { tag: "pl-PL", name: "Polish", koName: "폴란드어", aliases: ["pl", "pol", "polish", "poland"] },
  { tag: "tr-TR", name: "Turkish", koName: "터키어", aliases: ["tr", "tur", "turkish", "turkey"] },
  { tag: "vi-VN", name: "Vietnamese", koName: "베트남어", aliases: ["vi", "vie", "vietnamese", "vietnam"] },
  { tag: "th-TH", name: "Thai", koName: "태국어", aliases: ["th", "tha", "thai", "thailand"] },
  { tag: "id-ID", name: "Indonesian", koName: "인도네시아어", aliases: ["id", "ind", "indonesian", "indonesia"] },
  { tag: "uk-UA", name: "Ukrainian", koName: "우크라이나어", aliases: ["uk", "ukr", "ukrainian", "ukraine"] },
  { tag: "he-IL", name: "Hebrew", koName: "히브리어", aliases: ["he", "heb", "hebrew", "israel"] },
  { tag: "el-GR", name: "Greek", koName: "그리스어", aliases: ["el", "gre", "ell", "greek", "greece"] },
  { tag: "cs-CZ", name: "Czech", koName: "체코어", aliases: ["cs", "cze", "ces", "czech"] },
  { tag: "hu-HU", name: "Hungarian", koName: "헝가리어", aliases: ["hu", "hun", "hungarian", "hungary"] },
  { tag: "ro-RO", name: "Romanian", koName: "루마니아어", aliases: ["ro", "rum", "ron", "romanian", "romania"] },
  { tag: "sk-SK", name: "Slovak", koName: "슬로바키아어", aliases: ["sk", "slo", "slk", "slovak"] },
  { tag: "hr-HR", name: "Croatian", koName: "크로아티아어", aliases: ["hr", "hrv", "croatian"] },
  { tag: "sr-RS", name: "Serbian", koName: "세르비아어", aliases: ["sr", "srp", "serbian"] },
  { tag: "bg-BG", name: "Bulgarian", koName: "불가리아어", aliases: ["bg", "bul", "bulgarian"] },
  { tag: "ca-ES", name: "Catalan", koName: "카탈루냐어", aliases: ["ca", "cat", "catalan"] },
  { tag: "eu-ES", name: "Basque", koName: "바스크어", aliases: ["eu", "baq", "eus", "basque"] },
  { tag: "gl-ES", name: "Galician", koName: "갈리시아어", aliases: ["gl", "glg", "galician"] },
  { tag: "ms-MY", name: "Malay", koName: "말레이어", aliases: ["ms", "may", "msa", "malay"] },
  { tag: "tl-PH", name: "Tagalog", koName: "타갈로그어", aliases: ["tl", "tgl", "fil", "tagalog", "filipino"] },
  { tag: "fa-IR", name: "Persian", koName: "페르시아어", aliases: ["fa", "per", "fas", "persian", "iran"] },
  { tag: "bn-BD", name: "Bengali", koName: "벵골어", aliases: ["bn", "ben", "bengali"] },
  { tag: "ta-IN", name: "Tamil", koName: "타밀어", aliases: ["ta", "tam", "tamil"] },
  { tag: "te-IN", name: "Telugu", koName: "텔루구어", aliases: ["te", "tel", "telugu"] },
  { tag: "ur-PK", name: "Urdu", koName: "우르두어", aliases: ["ur", "urd", "urdu"] },
];

export function findMetadataLanguage(tag: string): MetadataLanguage | undefined {
  const clean = (tag || "").trim().toLowerCase().replace("_", "-");
  if (!clean) return METADATA_LANGUAGES[0];
  return (
    METADATA_LANGUAGES.find((l) => l.tag.toLowerCase() === clean) ??
    METADATA_LANGUAGES.find((l) => l.aliases.includes(clean)) ??
    METADATA_LANGUAGES.find((l) => l.tag.toLowerCase().split("-")[0] === clean.split("-")[0])
  );
}

export function formatMetadataLanguageLabel(tag: string, appLang: "en" | "ko" = "en"): string {
  const found = findMetadataLanguage(tag);
  if (!found) return tag || (appLang === "ko" ? "영어 (미국) (en-US)" : "English (US) (en-US)");
  return `${appLang === "ko" ? found.koName : found.name} (${found.tag})`;
}
