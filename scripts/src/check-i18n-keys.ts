import path from "path";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const localesDir = path.resolve(
  __dirname,
  "../../artifacts/met/lib/i18n/locales"
);

type NestedValue = string | NestedObject;
type NestedObject = { [key: string]: NestedValue };

function collectKeyPaths(obj: NestedObject, prefix = ""): string[] {
  const paths: string[] = [];
  for (const key of Object.keys(obj)) {
    const fullPath = prefix ? `${prefix}.${key}` : key;
    const value = obj[key];
    if (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    ) {
      paths.push(...collectKeyPaths(value as NestedObject, fullPath));
    } else {
      paths.push(fullPath);
    }
  }
  return paths;
}

const LOCALES = ["ar", "es", "fr", "nl", "pt", "ru", "vi", "zh"] as const;
const ALLOWED_NETWORK_COGNATES: Record<string, Set<string>> = {
  // These are common French cognates or a familiar short role label.
  fr: new Set([
    "networks.adminBadge",
    "networks.feedQuestionnaire",
    "networks.feedOptionPlaceholder",
    "networks.feedQuestionPlaceholder",
    "networks.feedVotes_one",
    "networks.feedVotes_other",
  ]),
  // “Feed” is the conventional social-media term in Dutch and Portuguese.
  nl: new Set(["networks.feedTab", "networks.infoTab"]),
  pt: new Set(["networks.feedTab"]),
};

function collectStringValues(
  obj: NestedObject,
  prefix = "",
): Map<string, string> {
  const values = new Map<string, string>();
  for (const key of Object.keys(obj)) {
    const fullPath = prefix ? `${prefix}.${key}` : key;
    const value = obj[key];
    if (typeof value === "string") {
      values.set(fullPath, value);
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const [childPath, childValue] of collectStringValues(
        value as NestedObject,
        fullPath,
      )) {
        values.set(childPath, childValue);
      }
    }
  }
  return values;
}

function placeholders(value: string): string[] {
  return [...(value.match(/\{\{[^{}]+\}\}/g) ?? [])].sort();
}

async function main(): Promise<void> {
  const { en } = (await import(`${localesDir}/en.ts`)) as {
    en: NestedObject;
  };

  const enPaths = new Set(collectKeyPaths(en));
  const enValues = collectStringValues(en);

  let hasErrors = false;

  for (const locale of [...LOCALES, "th"]) {
    const mod = (await import(`${localesDir}/${locale}.ts`)) as Record<
      string,
      NestedObject
    >;
    const localeObj = mod[locale];

    if (!localeObj) {
      console.error(`\n✗ ${locale}: could not load locale object`);
      hasErrors = true;
      continue;
    }

    const localePaths = new Set(collectKeyPaths(localeObj));
    const localeValues = collectStringValues(localeObj);
    const missing = [...enPaths].filter((p) => !localePaths.has(p));
    const placeholderMismatches = [...enPaths].filter((key) => {
      const source = enValues.get(key);
      const translated = localeValues.get(key);
      return (
        source !== undefined &&
        translated !== undefined &&
        JSON.stringify(placeholders(source)) !==
          JSON.stringify(placeholders(translated))
      );
    });
    const untranslatedNetworkLabels = [...enPaths].filter(
      (key) =>
        key.startsWith("networks.") &&
        enValues.get(key) === localeValues.get(key) &&
        !ALLOWED_NETWORK_COGNATES[locale]?.has(key),
    );

    if (
      missing.length > 0 ||
      placeholderMismatches.length > 0 ||
      untranslatedNetworkLabels.length > 0
    ) {
      hasErrors = true;
      console.error(
        `\n✗ ${locale} — ${missing.length} missing key(s), ${placeholderMismatches.length} placeholder mismatch(es), ${untranslatedNetworkLabels.length} untranslated network label(s):`,
      );
      for (const key of missing) {
        console.error(`    • ${key}`);
      }
      for (const key of placeholderMismatches) {
        console.error(`    • ${key} — interpolation placeholders do not match English`);
      }
      for (const key of untranslatedNetworkLabels) {
        console.error(`    • ${key} — still uses English text`);
      }
    } else {
      console.log(`✓ ${locale} — keys and placeholders are complete`);
    }
  }

  if (hasErrors) {
    console.error(
      "\ni18n check failed. Add the missing keys to the locale files listed above."
    );
    process.exit(1);
  } else {
    console.log(`\nAll ${LOCALES.length + 1} locales are complete.`);
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
