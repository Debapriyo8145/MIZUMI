const SECTION_FIELDS = ["eyebrow", "heading", "description", "buttonText", "buttonUrl"];
const ITEM_FIELDS = ["title", "description", "imageUrl", "imageAlt", "url", "buttonText", "buttonUrl", "tag", "kicker"];
const URL_FIELDS = new Set(["buttonUrl", "imageUrl", "url"]);
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function validContentUrl(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  const url = value.trim();
  if (url.length > 1000 || /[\\\\\\u0000-\\u001f\\u007f]/.test(url) || url.startsWith("//") || url.includes("\\\\")) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    try { return new URL(url).protocol === "https:"; } catch { return false; }
  }
  return !url.startsWith("/") || url.startsWith("/"); // relative paths and root-relative paths are allowed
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
    if (URL_FIELDS.has(field) && trimmed && !validContentUrl(trimmed)) {
      errors.push(`${path}.${field} must be an HTTPS URL or a relative path.`);
      continue;
    }
    target[field] = trimmed;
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

    const allowed = new Set(["key", "isActive", ...SECTION_FIELDS, ...(Array.isArray(base.items) ? ["items"] : [])]);
    if (Object.keys(incoming).some(key => !allowed.has(key))) errors.push(`Section ${base.key} contains unsupported fields.`);
    if (incoming.isActive !== undefined && typeof incoming.isActive !== "boolean") {
      errors.push(`Section ${base.key}.isActive must be a boolean.`);
    }

    const result = { ...base, isActive: incoming.isActive === undefined ? base.isActive : incoming.isActive };
    validateStringFields(incoming, result, SECTION_FIELDS.filter(field => Object.hasOwn(base, field)), `Section ${base.key}`, errors);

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
    if (!errors.includes("Homepage sections do not match the configured sections.")) errors.push("Homepage sections do not match the configured sections.");
  }
  return errors.length ? { valid: false, errors } : { valid: true, sections: clean };
}
