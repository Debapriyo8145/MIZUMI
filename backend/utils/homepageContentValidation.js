const SECTION_FIELDS = ["eyebrow", "heading", "description", "buttonText", "buttonUrl"];
const ITEM_FIELDS = ["title", "description", "imageUrl", "imageAlt", "url", "buttonText", "buttonUrl", "tag", "kicker"];
const SOCIAL_FIELDS = [
  "instagramActive", "instagramEyebrow", "instagramHeading", "instagramDescription",
  "instagramButtonText", "instagramButtonUrl", "instagramItems",
  "youtubeActive", "youtubeEyebrow", "youtubeHeading", "youtubeDescription",
  "youtubeButtonText", "youtubeButtonUrl", "youtubeItems"
];
const SOCIAL_ITEM_FIELDS = ["title", "description", "imageUrl", "imageAlt", "url", "tag"];
const URL_FIELDS = new Set(["buttonUrl", "imageUrl", "url"]);
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function validContentUrl(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  const url = value.trim();
  if (url.length > 1000 || /[\u0000-\u001F\u007F\\\s]/.test(url) || url.startsWith("//")) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    try { return new URL(url).protocol === "https:"; } catch { return false; }
  }
  return true;
}

function youtubeThumbnail(value) {
  try {
    const url = new URL(String(value || "").trim());
    let id = "";
    if (url.hostname === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] || "";
    else if (/(^|\.)youtube\.com$/i.test(url.hostname)) {
      id = url.searchParams.get("v") || "";
      if (!id) {
        const parts = url.pathname.split("/").filter(Boolean);
        if (["shorts", "embed", "live"].includes(parts[0])) id = parts[1] || "";
      }
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : "";
  } catch {
    return "";
  }
}

function validateStringFields(source, target, fields, path, errors) {
  for (const field of fields) {
    if (source[field] === undefined) continue;
    const value = source[field];
    if (typeof value !== "string") {
      errors.push(`${path}.${field} must be a string.`);
      continue;
    }
    const max = field === "description" ? 1500 : URL_FIELDS.has(field) ? 1000 : 300;
    const trimmed = value.trim();
    if (trimmed.length > max) {
      errors.push(`${path}.${field} exceeds ${max} characters.`);
      continue;
    }
    const normalized = URL_FIELDS.has(field) && !/^[a-z][a-z0-9+.-]*:/i.test(trimmed)
      ? trimmed.replace(/ /g, "%20")
      : trimmed;
    if (URL_FIELDS.has(field) && normalized && !validContentUrl(normalized)) {
      errors.push(`${path}.${field} must be an HTTPS URL or a relative path.`);
      continue;
    }
    target[field] = normalized;
  }
}

export function validateHomepageSections(input, defaults) {
  const errors = [];
  if (!Array.isArray(input) || input.length !== defaults.length) {
    return { valid: false, errors: ["Invalid homepage section data."] };
  }

  const incomingByKey = new Map();
  for (const section of input) {
    if (!isObject(section) || typeof section.key !== "string" || incomingByKey.has(section.key)) {
      errors.push("Each homepage section must be an object with a unique key.");
      continue;
    }
    incomingByKey.set(section.key, section);
  }
  if (errors.length) return { valid: false, errors };

  const clean = defaults.map(base => {
    const incoming = incomingByKey.get(base.key);
    if (!incoming) {
      errors.push(`Missing homepage section: ${base.key}`);
      return null;
    }

    const allowed = new Set([
      "key", "label", "isActive", ...SECTION_FIELDS,
      ...(Array.isArray(base.items) ? ["items"] : []),
      ...(base.key === "socialMedia" ? SOCIAL_FIELDS : [])
    ]);
    if (Object.keys(incoming).some(key => !allowed.has(key))) errors.push(`Section ${base.key} contains unsupported fields.`);
    if (incoming.isActive !== undefined && typeof incoming.isActive !== "boolean") {
      errors.push(`Section ${base.key}.isActive must be a boolean.`);
    }

    const result = { ...base, isActive: incoming.isActive === undefined ? base.isActive : incoming.isActive };
    validateStringFields(incoming, result, SECTION_FIELDS.filter(field => Object.hasOwn(base, field)), `Section ${base.key}`, errors);

    if (base.key === "socialMedia") {
      for (const field of ["instagramActive", "youtubeActive"]) {
        if (incoming[field] !== undefined && typeof incoming[field] !== "boolean") {
          errors.push(`Section socialMedia.${field} must be a boolean.`);
        } else if (incoming[field] !== undefined) {
          result[field] = incoming[field];
        }
      }

      for (const field of SOCIAL_FIELDS.filter(value => !value.endsWith("Items") && !["instagramActive", "youtubeActive"].includes(value))) {
        if (incoming[field] === undefined) continue;
        const value = incoming[field];
        if (typeof value !== "string") {
          errors.push(`Section socialMedia.${field} must be a string.`);
          continue;
        }
        const trimmed = value.trim();
        const max = field.toLowerCase().includes("description") ? 600 : field.toLowerCase().includes("url") ? 1000 : 180;
        if (trimmed.length > max) {
          errors.push(`Section socialMedia.${field} exceeds ${max} characters.`);
          continue;
        }
        if (field.toLowerCase().includes("url") && trimmed && !validContentUrl(trimmed)) {
          errors.push(`Section socialMedia.${field} must be an HTTPS URL or a relative path.`);
          continue;
        }
        result[field] = trimmed;
      }

      for (const collection of ["instagramItems", "youtubeItems"]) {
        const items = incoming[collection] === undefined ? (base[collection] || []) : incoming[collection];
        if (!Array.isArray(items) || items.length > 12) {
          errors.push(`Section socialMedia.${collection} must contain at most 12 items.`);
          continue;
        }
        result[collection] = items.map((item, index) => {
          if (!isObject(item)) {
            errors.push(`Section socialMedia.${collection} item ${index + 1} must be an object.`);
            return {};
          }
          if (Object.keys(item).some(key => !SOCIAL_ITEM_FIELDS.includes(key))) {
            errors.push(`Section socialMedia.${collection} item ${index + 1} contains unsupported fields.`);
          }
          const next = {};
          for (const field of SOCIAL_ITEM_FIELDS) {
            if (item[field] === undefined) continue;
            if (typeof item[field] !== "string") {
              errors.push(`Section socialMedia.${collection} item ${index + 1} ${field} must be a string.`);
              continue;
            }
            const value = item[field].trim();
            const max = field === "description" ? 300 : ["imageUrl", "url"].includes(field) ? 1000 : 180;
            if (value.length > max) {
              errors.push(`Section socialMedia.${collection} item ${index + 1} ${field} exceeds ${max} characters.`);
              continue;
            }
            if (["imageUrl", "url"].includes(field) && value && !validContentUrl(value)) {
              errors.push(`Section socialMedia.${collection} item ${index + 1} ${field} must be an HTTPS URL or relative path.`);
              continue;
            }
            next[field] = value;
          }
          // A valid YouTube link is enough to supply its standard thumbnail.
          // This also covers admin saves where a thumbnail upload was skipped.
          if (collection === "youtubeItems" && !next.imageUrl) {
            next.imageUrl = youtubeThumbnail(next.url);
          }
          if (!next.title || !next.imageUrl || !next.url) {
            errors.push(`Section socialMedia.${collection} item ${index + 1} needs a title, thumbnail URL and destination URL.`);
          }
          return next;
        });
      }
    }

    if (Array.isArray(base.items)) {
      if (incoming.items !== undefined && (!Array.isArray(incoming.items) || incoming.items.length !== base.items.length)) {
        errors.push(`Section ${base.key} must contain exactly ${base.items.length} items.`);
      } else if (incoming.items !== undefined) {
        result.items = base.items.map((defaultItem, index) => {
          const item = incoming.items[index];
          if (!isObject(item)) {
            errors.push(`Section ${base.key} item ${index + 1} must be an object.`);
            return defaultItem;
          }
          if (Object.keys(item).some(key => !ITEM_FIELDS.includes(key) || !Object.hasOwn(defaultItem, key))) {
            errors.push(`Section ${base.key} item ${index + 1} contains unsupported fields.`);
          }
          const next = { ...defaultItem };
          validateStringFields(item, next, ITEM_FIELDS.filter(field => Object.hasOwn(defaultItem, field)), `Section ${base.key} item ${index + 1}`, errors);
          return next;
        });
      }
    } else if (incoming.items !== undefined) {
      errors.push(`Section ${base.key} does not support items.`);
    }
    return result;
  });

  if (incomingByKey.size !== defaults.length || defaults.some(section => !incomingByKey.has(section.key))) {
    errors.push("Homepage sections do not match the configured sections.");
  }
  return errors.length ? { valid: false, errors } : { valid: true, sections: clean };
}
