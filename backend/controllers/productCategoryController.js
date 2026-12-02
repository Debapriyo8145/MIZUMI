import ProductCategoryConfig from "../models/ProductCategoryConfig.js";

const CONFIG_ID = "product-category-config";
const FIELD_TYPES = new Set(["text", "textarea", "number", "select", "checkbox", "date"]);
const RESERVED_FIELD_KEYS = new Set([
    "name", "sku", "category", "subcategory", "price", "stock", "tag",
    "description", "image", "gallery", "shipping", "isactive"
]);

const makeField = (key, label, type = "text", options = []) => ({
    key, label, type, visible: true, required: false,
    placeholder: "", helpText: "", unit: "", options, sortOrder: 0
});

const animalFields = () => [
    makeField("scientificName", "Scientific name"),
    makeField("origin", "Origin"),
    makeField("size", "Size", "text", []),
    makeField("temperament", "Temperament"),
    makeField("diet", "Diet"),
    makeField("waterTemperature", "Water temperature", "text", []),
    makeField("phRange", "pH range"),
    makeField("minimumTankSize", "Minimum tank size"),
    makeField("careLevel", "Care level", "select", ["Beginner", "Intermediate", "Advanced"])
];

const defaultCategories = [
    {
        slug: "fish", parentSlug: null, name: "Fish",
        description: "Freshwater ornamental fish.", skuCode: "FSH", icon: "🐠", sortOrder: 10,
        fields: animalFields()
    },
    {
        slug: "cichlid", parentSlug: "fish", name: "Cichlids",
        description: "Cichlid varieties and related freshwater fish.", skuCode: "CIC", icon: "🐟", sortOrder: 20,
        fields: animalFields()
    },
    {
        slug: "oscars", parentSlug: "cichlid", name: "Oscars",
        description: "Oscar cichlids. Enter the individual Oscar variety as the product name.", skuCode: "OSC", icon: "🐠", sortOrder: 10,
        fields: animalFields()
    },
    {
        slug: "goldfish", parentSlug: "fish", name: "Goldfish",
        description: "Goldfish varieties and care information.", skuCode: "GLD", icon: "🐠", sortOrder: 30,
        fields: animalFields()
    },
    {
        slug: "shrimp", parentSlug: "invertebrates", name: "Shrimp",
        description: "Freshwater ornamental shrimp.", skuCode: "SHP", icon: "🦐", sortOrder: 40,
        fields: animalFields()
    },
    {
        slug: "snail", parentSlug: "invertebrates", name: "Snails",
        description: "Freshwater aquarium snails.", skuCode: "SNL", icon: "🐚", sortOrder: 50,
        fields: animalFields()
    },
    {
        slug: "invertebrates", parentSlug: null, name: "Invertebrates",
        description: "Freshwater ornamental invertebrates.", skuCode: "INV", icon: "🪸", sortOrder: 60,
        fields: animalFields()
    },
    {
        slug: "other-invertebrates", parentSlug: "invertebrates", name: "Other invertebrates",
        description: "Other freshwater aquarium invertebrates.", skuCode: "OIN", icon: "🪸", sortOrder: 30,
        fields: animalFields()
    },
    {
        slug: "plants", parentSlug: null, name: "Aquatic plants",
        description: "Live aquatic plants and plant bundles.", skuCode: "PLT", icon: "🌿", sortOrder: 70,
        fields: [
            makeField("scientificName", "Scientific name"),
            makeField("origin", "Origin"),
            makeField("growthRate", "Growth rate"),
            makeField("lightRequirement", "Light requirement"),
            makeField("co2Requirement", "CO₂ requirement"),
            makeField("placement", "Placement"),
            makeField("temperature", "Temperature"),
            makeField("phRange", "pH range")
        ]
    },
    {
        slug: "equipment", parentSlug: null, name: "Equipment",
        description: "Aquariums, filters, pumps, lighting and accessories.", skuCode: "EQP", icon: "🫧", sortOrder: 80,
        fields: [
            makeField("brand", "Brand"),
            makeField("modelName", "Model name"),
            makeField("equipmentType", "Equipment type"),
            makeField("powerConsumption", "Power consumption"),
            makeField("voltage", "Voltage"),
            makeField("dimensions", "Dimensions"),
            makeField("compatibility", "Compatibility")
        ]
    },
    {
        slug: "food", parentSlug: null, name: "Fish food",
        description: "Food, supplements and feeding products.", skuCode: "FOD", icon: "🥣", sortOrder: 90,
        fields: [
            makeField("brand", "Brand"),
            makeField("foodType", "Food type"),
            makeField("suitableSpecies", "Suitable species"),
            makeField("pelletSize", "Pellet size"),
            makeField("feedingInstructions", "Feeding instructions"),
            makeField("netWeight", "Net weight"),
            makeField("expiryInformation", "Expiry information")
        ]
    },
    {
        slug: "hardscape", parentSlug: null, name: "Hardscape",
        description: "Aquascaping rocks, wood and decorative materials.", skuCode: "HDS", icon: "🪨", sortOrder: 100,
        fields: [
            makeField("material", "Material"),
            makeField("typeName", "Type name"),
            makeField("weight", "Weight"),
            makeField("colour", "Colour"),
            makeField("suitableAquariumType", "Suitable aquarium type")
        ]
    }
].map(category => ({
    ...category,
    isActive: true
}));

function toSlug(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
}

function toFieldKey(value) {
    const raw = String(value || "").trim();
    if (/^[a-z][A-Za-z0-9_]{0,39}$/.test(raw)) return raw;
    return raw.toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 40);
}

function cleanText(value, label, maxLength, required = false) {
    if (typeof value !== "string") throw new Error(`${label} must be text.`);
    const cleaned = value.trim();
    if ((required && !cleaned) || cleaned.length > maxLength) {
        throw new Error(`Enter a valid ${label} (maximum ${maxLength} characters).`);
    }
    return cleaned;
}

function normalizeFields(input) {
    if (!Array.isArray(input) || input.length > 50) {
        throw new Error("A category can have up to 50 custom fields.");
    }

    const usedKeys = new Set();
    return input.map((field, index) => {
        const label = cleanText(field.label, "field label", 80, true);
        const key = toFieldKey(field.key || label);
        if (!/^[a-z][A-Za-z0-9_]{0,39}$/.test(key) || RESERVED_FIELD_KEYS.has(key.toLowerCase())) {
            throw new Error(`"${label}" has an invalid or reserved field key.`);
        }
        if (usedKeys.has(key)) throw new Error(`Duplicate field key: ${key}.`);
        usedKeys.add(key);

        const type = String(field.type || "text");
        if (!FIELD_TYPES.has(type)) throw new Error(`Invalid field type for "${label}".`);

        const visible = field.visible !== false;
        const required = field.required === true;
        if (required && !visible) {
            throw new Error(`"${label}" cannot be required while hidden.`);
        }

        const options = Array.isArray(field.options)
            ? [...new Set(field.options.map(value => String(value).trim()).filter(Boolean))].slice(0, 40)
            : [];
        if (type === "select" && options.length === 0) {
            throw new Error(`Add at least one option for the "${label}" dropdown.`);
        }

        const minValue = field.minValue === "" || field.minValue === null || field.minValue === undefined
            ? null : Number(field.minValue);
        const maxValue = field.maxValue === "" || field.maxValue === null || field.maxValue === undefined
            ? null : Number(field.maxValue);
        if ((minValue !== null && !Number.isFinite(minValue)) ||
            (maxValue !== null && !Number.isFinite(maxValue)) ||
            (minValue !== null && maxValue !== null && minValue > maxValue)) {
            throw new Error(`Check the minimum and maximum values for "${label}".`);
        }

        return {
            key,
            label,
            type,
            visible,
            required,
            placeholder: field.placeholder ? cleanText(field.placeholder, "placeholder", 120) : "",
            helpText: field.helpText ? cleanText(field.helpText, "help text", 240) : "",
            unit: field.unit ? cleanText(field.unit, "unit", 24) : "",
            options: type === "select" ? options : [],
            minValue,
            maxValue,
            sortOrder: index
        };
    });
}

async function getOrCreateCategoryConfig() {
    let config = await ProductCategoryConfig.findById(CONFIG_ID);

    if (!config) {
        try {
            return await ProductCategoryConfig.create({
                _id: CONFIG_ID,
                hierarchyVersion: 4,
                categories: defaultCategories
            });
        } catch (error) {
            if (error.code !== 11000) throw error;
            config = await ProductCategoryConfig.findById(CONFIG_ID);
            if (!config) throw error;
        }
    }

    // One-time migration: retain the existing slugs so current products stay linked.
    if (Number(config.hierarchyVersion || 1) < 4) {
        const parentBySlug = {
            cichlid: "fish",
            goldfish: "fish",
            shrimp: "invertebrates",
            snail: "invertebrates",
            invertebrates: null,
            "other-invertebrates": "invertebrates",
            oscars: "cichlid"
        };

        for (const category of config.categories) {
            if (Object.prototype.hasOwnProperty.call(parentBySlug, category.slug)) {
                category.parentSlug = parentBySlug[category.slug];
            } else if (category.parentSlug === undefined) {
                category.parentSlug = null;
            }
        }

        const invertebratesCategory = config.categories.find(category => category.slug === "invertebrates");
        if (invertebratesCategory && invertebratesCategory.name === "Other invertebrates") {
            invertebratesCategory.name = "Invertebrates";
            invertebratesCategory.description = "Freshwater ornamental invertebrates.";
        }

        const hasOtherInvertebrates = config.categories.some(category => category.slug === "other-invertebrates");
        if (!hasOtherInvertebrates && invertebratesCategory) {
            const usedCodes = new Set(config.categories.map(category => String(category.skuCode || "").toUpperCase()));
            let skuCode = "OIN";
            let suffix = 1;
            while (usedCodes.has(skuCode)) skuCode = `OI${suffix++}`;
            config.categories.push({
                slug: "other-invertebrates",
                parentSlug: "invertebrates",
                name: "Other invertebrates",
                description: "Other freshwater aquarium invertebrates.",
                skuCode,
                icon: "🪸",
                isActive: true,
                sortOrder: 30,
                fields: animalFields()
            });
        }

        // Add the predefined Oscars branch without overwriting any custom category.
        const hasOscars = config.categories.some(category => category.slug === "oscars");
        const hasCichlids = config.categories.some(category => category.slug === "cichlid");
        if (!hasOscars && hasCichlids) {
            const usedCodes = new Set(config.categories.map(category => String(category.skuCode || "").toUpperCase()));
            let skuCode = "OSC";
            let suffix = 1;
            while (usedCodes.has(skuCode)) {
                skuCode = `OS${suffix++}`;
            }
            config.categories.push({
                slug: "oscars",
                parentSlug: "cichlid",
                name: "Oscars",
                description: "Oscar cichlids. Enter the individual Oscar variety as the product name.",
                skuCode,
                icon: "🐠",
                isActive: true,
                sortOrder: 10,
                fields: animalFields()
            });
        }

        config.hierarchyVersion = 4;
        await config.save();
    }

    return config;
}

function isCategoryPathActive(category, categories) {
    const bySlug = new Map(categories.map(item => [item.slug, item]));
    const visited = new Set();
    let current = category;

    while (current) {
        if (visited.has(current.slug) || current.isActive === false) return false;
        visited.add(current.slug);
        if (!current.parentSlug) return true;
        current = bySlug.get(current.parentSlug);
    }

    return false;
}

export async function findActiveProductCategory(slug) {
    const config = await getOrCreateCategoryConfig();
    const category = config.categories.find(item =>
        item.slug === String(slug || "").trim().toLowerCase()
    );
    if (!category || !isCategoryPathActive(category, config.categories)) return null;
    return category;
}

export async function findActiveLeafProductCategory(slug) {
    const config = await getOrCreateCategoryConfig();
    const category = config.categories.find(item =>
        item.slug === String(slug || "").trim().toLowerCase()
    );
    if (!category || !isCategoryPathActive(category, config.categories)) return null;
    const hasChildren = config.categories.some(item => item.parentSlug === category.slug);
    return hasChildren ? null : category;
}

export async function getProductCategoryBranchSlugs(slug) {
    const rootSlug = String(slug || "").trim().toLowerCase();
    if (!rootSlug) return [];
    const config = await getOrCreateCategoryConfig();
    const root = config.categories.find(item => item.slug === rootSlug);
    if (!root) return [rootSlug];
    if (!isCategoryPathActive(root, config.categories)) return [];

    const result = [];
    const queue = [rootSlug];
    const visited = new Set();
    while (queue.length) {
        const currentSlug = queue.shift();
        if (visited.has(currentSlug)) continue;
        visited.add(currentSlug);
        const current = config.categories.find(item => item.slug === currentSlug);
        if (!current || !isCategoryPathActive(current, config.categories)) continue;
        result.push(currentSlug);
        config.categories
            .filter(item => item.parentSlug === currentSlug && isCategoryPathActive(item, config.categories))
            .forEach(child => queue.push(child.slug));
    }
    return result;
}

export async function isLiveAquaticProductCategory(slug) {
    const categorySlug = String(slug || "").trim().toLowerCase();
    const config = await getOrCreateCategoryConfig();
    const bySlug = new Map(config.categories.map(item => [item.slug, item]));
    const visited = new Set();
    let current = bySlug.get(categorySlug);
    while (current && !visited.has(current.slug)) {
        visited.add(current.slug);
        if (["fish", "invertebrates", "plants"].includes(current.slug)) return true;
        current = current.parentSlug ? bySlug.get(current.parentSlug) : null;
    }
    return ["fish", "cichlid", "goldfish", "shrimp", "snail", "invertebrates", "other-invertebrates", "plants", "oscars"].includes(categorySlug);
}

export async function normalizeCategorySpecifications(slug, input = {}) {
    const category = await findActiveProductCategory(slug);
    if (!category) throw new Error("This product category is inactive or does not exist.");

    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new Error("Product specifications must be an object.");
    }

    const normalized = { ...input };
    const fields = Array.isArray(category.fields) ? category.fields : [];

    for (const field of fields) {
        if (field.visible === false) continue;

        const value = input[field.key];
        const hasValue = value !== undefined && value !== null &&
            !(typeof value === "string" && value.trim() === "");

        if (!hasValue) {
            if (field.required === true) {
                throw new Error(`${field.label} is required for ${category.name}.`);
            }
            delete normalized[field.key];
            continue;
        }

        switch (field.type) {
            case "text":
            case "textarea": {
                if (typeof value !== "string" || value.trim().length > 2000) {
                    throw new Error(`${field.label} must be text (maximum 2000 characters).`);
                }
                normalized[field.key] = value.trim();
                break;
            }
            case "number": {
                const number = Number(value);
                if (!Number.isFinite(number)) {
                    throw new Error(`${field.label} must be a valid number.`);
                }
                if (field.minValue !== null && field.minValue !== undefined && number < field.minValue) {
                    throw new Error(`${field.label} must be at least ${field.minValue}.`);
                }
                if (field.maxValue !== null && field.maxValue !== undefined && number > field.maxValue) {
                    throw new Error(`${field.label} must be no more than ${field.maxValue}.`);
                }
                normalized[field.key] = number;
                break;
            }
            case "select": {
                const selected = String(value);
                if (!Array.isArray(field.options) || !field.options.includes(selected)) {
                    throw new Error(`Choose a valid option for ${field.label}.`);
                }
                normalized[field.key] = selected;
                break;
            }
            case "checkbox": {
                if (typeof value !== "boolean") {
                    throw new Error(`${field.label} must be checked or unchecked.`);
                }
                if (field.required === true && value !== true) {
                    throw new Error(`${field.label} must be checked.`);
                }
                normalized[field.key] = value;
                break;
            }
            case "date": {
                const date = String(value);
                const parsedDate = new Date(date + "T00:00:00.000Z");
                if (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
                    Number.isNaN(parsedDate.getTime()) ||
                    parsedDate.toISOString().slice(0, 10) !== date) {
                    throw new Error(`${field.label} must be a valid date.`);
                }
                normalized[field.key] = date;
                break;
            }
            default:
                throw new Error(`Unsupported field type for ${field.label}.`);
        }
    }

    return normalized;
}

export async function getProductCategories(req, res) {
    try {
        const config = await getOrCreateCategoryConfig();
        const categories = config.categories
            .map(category => category.toObject())
            .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
        const bySlug = new Map(categories.map(category => [category.slug, category]));
        const childCounts = new Map();

        categories.forEach(category => {
            const key = category.parentSlug || "";
            childCounts.set(key, (childCounts.get(key) || 0) + 1);
        });

        const enrichedCategories = categories.map(category => {
            const path = [];
            const pathSlugs = [];
            const visited = new Set();
            let current = category;
            let ancestorsActive = true;

            while (current && !visited.has(current.slug)) {
                visited.add(current.slug);
                path.unshift(current.name);
                pathSlugs.unshift(current.slug);
                if (current.slug !== category.slug && current.isActive === false) ancestorsActive = false;
                current = current.parentSlug ? bySlug.get(current.parentSlug) : null;
            }

            const hasChildren = (childCounts.get(category.slug) || 0) > 0;
            return {
                ...category,
                path,
                pathSlugs,
                depth: Math.max(0, path.length - 1),
                hasChildren,
                isLeaf: !hasChildren,
                isAvailable: category.isActive !== false && ancestorsActive
            };
        });

        return res.json({ success: true, categories: enrichedCategories });
    } catch (error) {
        console.error("Get product categories error:", error);
        return res.status(500).json({ success: false, message: "Unable to load product categories." });
    }
}

export async function createProductCategory(req, res) {
    try {
        const config = await getOrCreateCategoryConfig();
        const name = cleanText(req.body.name, "category name", 60, true);
        const slug = toSlug(req.body.slug || name);
        const skuCode = String(req.body.skuCode || "").trim().toUpperCase();

        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
            return res.status(400).json({ success: false, message: "Use letters or numbers separated by hyphens for the category URL key." });
        }
        if (!/^[A-Z0-9]{2,5}$/.test(skuCode)) {
            return res.status(400).json({ success: false, message: "SKU code must contain 2–5 letters or numbers." });
        }
        if (config.categories.some(item => item.slug === slug)) {
            return res.status(409).json({ success: false, message: "A category with that URL key already exists." });
        }
        if (config.categories.some(item => item.skuCode === skuCode)) {
            return res.status(409).json({ success: false, message: "That SKU code is already used by another category." });
        }
        if (config.categories.length >= 100) {
            return res.status(400).json({ success: false, message: "You can create up to 100 categories." });
        }

        const parentSlug = req.body.parentSlug ? toSlug(req.body.parentSlug) : null;
        if (parentSlug) {
            const parent = config.categories.find(item => item.slug === parentSlug);
            if (!parent) return res.status(400).json({ success: false, message: "Choose an existing parent category." });
            if (!isCategoryPathActive(parent, config.categories)) return res.status(400).json({ success: false, message: "The parent category or one of its parents is inactive. Activate it first." });
        }

        const category = {
            slug,
            parentSlug,
            name,
            description: req.body.description ? cleanText(req.body.description, "description", 240) : "",
            skuCode,
            icon: req.body.icon ? cleanText(req.body.icon, "category icon", 8) : "▦",
            isActive: true,
            sortOrder: Math.max(0, ...config.categories.map(item => Number(item.sortOrder) || 0)) + 10,
            fields: []
        };
        config.categories.push(category);
        await config.save();

        return res.status(201).json({ success: true, message: "Category created.", category });
    } catch (error) {
        console.error("Create product category error:", error);
        return res.status(400).json({ success: false, message: error.message || "Unable to create category." });
    }
}

export async function updateProductCategory(req, res) {
    try {
        const config = await getOrCreateCategoryConfig();
        const slug = String(req.params.slug || "").trim().toLowerCase();
        const index = config.categories.findIndex(item => item.slug === slug);
        if (index < 0) return res.status(404).json({ success: false, message: "Category not found." });

        const current = config.categories[index].toObject();
        const name = req.body.name === undefined
            ? current.name
            : cleanText(req.body.name, "category name", 60, true);
        const description = req.body.description === undefined
            ? current.description
            : cleanText(req.body.description, "description", 240);
        const skuCode = req.body.skuCode === undefined
            ? current.skuCode
            : String(req.body.skuCode).trim().toUpperCase();
        const icon = req.body.icon === undefined
            ? current.icon
            : cleanText(req.body.icon, "category icon", 8);
        const parentSlug = req.body.parentSlug === undefined
            ? (current.parentSlug || null)
            : (req.body.parentSlug ? toSlug(req.body.parentSlug) : null);

        if (parentSlug === slug) {
            return res.status(400).json({ success: false, message: "A category cannot be its own parent." });
        }
        if (parentSlug) {
            const parent = config.categories.find(item => item.slug === parentSlug);
            if (!parent) return res.status(400).json({ success: false, message: "Choose an existing parent category." });
            if (parentSlug !== (current.parentSlug || null) && !isCategoryPathActive(parent, config.categories)) return res.status(400).json({ success: false, message: "The new parent category or one of its parents is inactive. Activate it first." });

            const visited = new Set();
            let ancestor = parent;
            while (ancestor) {
                if (ancestor.slug === slug) {
                    return res.status(400).json({ success: false, message: "This change would create a category loop." });
                }
                if (visited.has(ancestor.slug)) break;
                visited.add(ancestor.slug);
                ancestor = ancestor.parentSlug
                    ? config.categories.find(item => item.slug === ancestor.parentSlug)
                    : null;
            }
        }

        if (!/^[A-Z0-9]{2,5}$/.test(skuCode)) {
            return res.status(400).json({ success: false, message: "SKU code must contain 2–5 letters or numbers." });
        }
        if (config.categories.some(item => item.slug !== slug && item.skuCode === skuCode)) {
            return res.status(409).json({ success: false, message: "That SKU code is already used by another category." });
        }

        const fields = req.body.fields === undefined ? current.fields : normalizeFields(req.body.fields);
        const updated = {
            ...current,
            name,
            parentSlug,
            description,
            skuCode,
            icon,
            isActive: req.body.isActive === undefined ? current.isActive : req.body.isActive === true,
            fields
        };

        config.categories[index] = updated;
        await config.save();

        return res.json({
            success: true,
            message: "Category settings saved.",
            category: config.categories[index]
        });
    } catch (error) {
        console.error("Update product category error:", error);
        return res.status(400).json({ success: false, message: error.message || "Unable to save category settings." });
    }
}
