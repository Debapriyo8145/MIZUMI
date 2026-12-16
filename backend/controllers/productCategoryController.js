// MIZUMI AQUATICS — STATIC, READ-ONLY PRODUCT CATEGORIES
const makeField = (key, label, type = "text", options = []) => ({
    key, label, type, visible: true, required: false,
    placeholder: "", helpText: "", unit: "", options, sortOrder: 0
});
const animalFields = () => [
    makeField("scientificName", "Scientific name"),
    makeField("origin", "Origin"),
    makeField("size", "Size"),
    makeField("temperament", "Temperament"),
    makeField("diet", "Diet"),
    makeField("waterTemperature", "Water temperature"),
    makeField("phRange", "pH range"),
    makeField("minimumTankSize", "Minimum tank size"),
    makeField("careLevel", "Care level", "select", ["Beginner", "Intermediate", "Advanced"])
];

const equipmentFields = () => [
    makeField("brand","Brand"), makeField("modelName","Model name"), makeField("equipmentType","Equipment type"),
    makeField("powerConsumption","Power consumption"), makeField("voltage","Voltage"), makeField("dimensions","Dimensions"),
    makeField("compatibility","Compatibility")
];
const hardscapeFields = () => [
    makeField("material","Material"), makeField("typeName","Type name"), makeField("weight","Weight"),
    makeField("colour","Colour"), makeField("suitableAquariumType","Suitable aquarium type")
];
const plantFields = () => [
    makeField("scientificName", "Scientific name"),
    makeField("origin", "Origin"),
    makeField("growthRate", "Growth rate"),
    makeField("lightRequirement", "Light requirement"),
    makeField("co2Requirement", "CO₂ requirement"),
    makeField("placement", "Placement"),
    makeField("temperature", "Temperature"),
    makeField("phRange", "pH range")
];

export const PRODUCT_CATEGORIES = [
    { slug:"fish", parentSlug:null, name:"Live Fish", description:"Freshwater ornamental live fish.", skuCode:"FSH", icon:"🐠", sortOrder:10, fields:animalFields() },
    { slug:"betta", parentSlug:"fish", name:"Betta", description:"Betta fish.", skuCode:"BET", icon:"🐟", sortOrder:10, fields:animalFields() },
    { slug:"goldfish", parentSlug:"fish", name:"Goldfish", description:"Goldfish varieties.", skuCode:"GLD", icon:"🐠", sortOrder:20, fields:animalFields() },
    { slug:"arowana", parentSlug:"fish", name:"Arowana", description:"Arowana varieties.", skuCode:"ARO", icon:"🐟", sortOrder:30, fields:animalFields() },
    { slug:"discus", parentSlug:"fish", name:"Discus", description:"Discus varieties.", skuCode:"DSC", icon:"🐠", sortOrder:40, fields:animalFields() },
    { slug:"cichlids", parentSlug:"fish", name:"Cichlids", description:"Cichlid varieties.", skuCode:"CIC", icon:"🐟", sortOrder:50, fields:animalFields() },
    { slug:"tetra", parentSlug:"fish", name:"Tetra", description:"Tetra varieties.", skuCode:"TET", icon:"🐟", sortOrder:60, fields:animalFields() },
    { slug:"angel", parentSlug:"fish", name:"Angel", description:"Freshwater angelfish varieties.", skuCode:"ANG", icon:"🐠", sortOrder:70, fields:animalFields() },
    { slug:"barbs", parentSlug:"fish", name:"Barbs", description:"Barb varieties.", skuCode:"BRB", icon:"🐟", sortOrder:80, fields:animalFields() },
    { slug:"monster", parentSlug:"fish", name:"Monster", description:"Monster fish varieties.", skuCode:"MON", icon:"🐊", sortOrder:90, fields:animalFields() },
    { slug:"other-fish", parentSlug:"fish", name:"Others", description:"Other freshwater ornamental fish.", skuCode:"OTH", icon:"🐠", sortOrder:100, fields:animalFields() },
    { slug:"invertebrates", parentSlug:null, name:"Invertebrates", description:"Freshwater ornamental invertebrates.", skuCode:"INV", icon:"🪸", sortOrder:60, fields:animalFields() },
    { slug:"shrimp", parentSlug:"invertebrates", name:"Shrimp", description:"Freshwater ornamental shrimp.", skuCode:"SHP", icon:"🦐", sortOrder:40, fields:animalFields() },
    { slug:"snail", parentSlug:"invertebrates", name:"Snails", description:"Freshwater aquarium snails.", skuCode:"SNL", icon:"🐚", sortOrder:50, fields:animalFields() },
    { slug:"other-invertebrates", parentSlug:"invertebrates", name:"Other invertebrates", description:"Other freshwater aquarium invertebrates.", skuCode:"OIN", icon:"🪸", sortOrder:30, fields:animalFields() },
    { slug:"plants", parentSlug:null, name:"Aquatic plants", description:"Live aquatic plants and plant bundles.", skuCode:"PLT", icon:"🌿", sortOrder:70, fields:plantFields() },
    { slug:"carpet-plants", parentSlug:"plants", name:"Carpet Plants", description:"Foreground carpeting aquatic plants.", skuCode:"CRP", icon:"🌱", sortOrder:10, fields:plantFields() },
    { slug:"midground-plants", parentSlug:"plants", name:"Midground Plants", description:"Aquatic plants suited to the middle area of an aquascape.", skuCode:"MDG", icon:"🌿", sortOrder:20, fields:plantFields() },
    { slug:"background-plants", parentSlug:"plants", name:"Background Plants", description:"Tall aquatic plants suited to the rear of an aquarium.", skuCode:"BKG", icon:"🌾", sortOrder:30, fields:plantFields() },
    { slug:"floating-plants", parentSlug:"plants", name:"Floating Plants", description:"Aquatic plants that float at the water surface.", skuCode:"FLT", icon:"🍃", sortOrder:40, fields:plantFields() },
    { slug:"rhizome-plants", parentSlug:"plants", name:"Rhizome Plants", description:"Rhizome plants such as Anubias, Java Fern and Bucephalandra.", skuCode:"RHZ", icon:"🌿", sortOrder:50, fields:plantFields() },
    { slug:"aquatic-mosses", parentSlug:"plants", name:"Aquatic Mosses", description:"Aquarium moss varieties.", skuCode:"MOS", icon:"🍀", sortOrder:60, fields:plantFields() },
    { slug:"stem-plants", parentSlug:"plants", name:"Stem Plants", description:"Stem-growing aquatic plants.", skuCode:"STM", icon:"🌱", sortOrder:70, fields:plantFields() },
    { slug:"tissue-culture", parentSlug:"plants", name:"Tissue Culture", description:"Sterile in-vitro aquatic plant cups.", skuCode:"TCU", icon:"🧪", sortOrder:80, fields:plantFields() },
    { slug:"equipment", parentSlug:null, name:"Equipment", description:"Aquariums, filters, pumps, lighting and accessories.", skuCode:"EQP", icon:"🫧", sortOrder:80, fields:[
        makeField("brand","Brand"), makeField("modelName","Model name"), makeField("equipmentType","Equipment type"),
        makeField("powerConsumption","Power consumption"), makeField("voltage","Voltage"), makeField("dimensions","Dimensions"),
        makeField("compatibility","Compatibility")
    ]},
    { slug:"filters-filtration", parentSlug:"equipment", name:"Filters & Filtration", description:"Sponge, internal, hang-on-back and canister filters.", skuCode:"FIL", icon:"", sortOrder:10, fields:equipmentFields() },
    { slug:"air-pumps-accessories", parentSlug:"equipment", name:"Air Pumps & Accessories", description:"Air pumps, air stones, tubing and valves.", skuCode:"AIR", icon:"", sortOrder:20, fields:equipmentFields() },
    { slug:"aquarium-lighting", parentSlug:"equipment", name:"Aquarium Lighting", description:"Aquarium LEDs and planted tank lights.", skuCode:"LGT", icon:"", sortOrder:30, fields:equipmentFields() },
    { slug:"heaters-temperature", parentSlug:"equipment", name:"Heaters & Temperature", description:"Heaters, thermometers and chillers.", skuCode:"HTR", icon:"", sortOrder:40, fields:equipmentFields() },
    { slug:"aquarium-tanks", parentSlug:"equipment", name:"Aquarium Tanks", description:"Glass tanks, nano tanks and custom tanks.", skuCode:"TNK", icon:"", sortOrder:50, fields:equipmentFields() },
    { slug:"co2-systems", parentSlug:"equipment", name:"CO₂ Systems", description:"CO₂ regulators, diffusers and cylinders.", skuCode:"CO2", icon:"", sortOrder:60, fields:equipmentFields() },
    { slug:"water-pumps", parentSlug:"equipment", name:"Water Pumps", description:"Submersible and circulation pumps.", skuCode:"PMP", icon:"", sortOrder:70, fields:equipmentFields() },
    { slug:"cleaning-maintenance", parentSlug:"equipment", name:"Cleaning & Maintenance", description:"Siphons, algae scrapers and cleaning tools.", skuCode:"CLN", icon:"", sortOrder:80, fields:equipmentFields() },
    { slug:"water-testing", parentSlug:"equipment", name:"Water Testing", description:"Aquarium water test kits and meters.", skuCode:"TST", icon:"", sortOrder:90, fields:equipmentFields() },
    { slug:"other-equipment", parentSlug:"equipment", name:"Other Equipment", description:"Other aquarium equipment and accessories.", skuCode:"OEQ", icon:"", sortOrder:100, fields:equipmentFields() },
    { slug:"food", parentSlug:null, name:"Fish food", description:"Food, supplements and feeding products.", skuCode:"FOD", icon:"🥣", sortOrder:90, fields:[
        makeField("brand","Brand"), makeField("foodType","Food type"), makeField("suitableSpecies","Suitable species"),
        makeField("pelletSize","Pellet size"), makeField("feedingInstructions","Feeding instructions"),
        makeField("netWeight","Net weight"), makeField("expiryInformation","Expiry information")
    ]},
    { slug:"hardscape", parentSlug:null, name:"Hardscape", description:"Aquascaping rocks, wood and decorative materials.", skuCode:"HDS", icon:"🪨", sortOrder:100, fields:[
        makeField("material","Material"), makeField("typeName","Type name"), makeField("weight","Weight"),
        makeField("colour","Colour"), makeField("suitableAquariumType","Suitable aquarium type")
    ]},
    { slug:"driftwood-roots", parentSlug:"hardscape", name:"Driftwood & Roots", description:"Spider wood, Malaysian driftwood and aquarium roots.", skuCode:"DWD", icon:"", sortOrder:10, fields:hardscapeFields() },
    { slug:"aquarium-rocks", parentSlug:"hardscape", name:"Aquarium Rocks", description:"Dragon stone, Seiryu stone and lava rock.", skuCode:"RCK", icon:"", sortOrder:20, fields:hardscapeFields() },
    { slug:"aquasoil", parentSlug:"hardscape", name:"Aquasoil", description:"Substrates for planted aquariums.", skuCode:"SOI", icon:"", sortOrder:30, fields:hardscapeFields() },
    { slug:"aquarium-sand", parentSlug:"hardscape", name:"Aquarium Sand", description:"Natural and decorative aquarium sand.", skuCode:"SND", icon:"", sortOrder:40, fields:hardscapeFields() },
    { slug:"gravel-pebbles", parentSlug:"hardscape", name:"Gravel & Pebbles", description:"Natural gravel and decorative pebbles.", skuCode:"GRV", icon:"", sortOrder:50, fields:hardscapeFields() },
    { slug:"caves-hides", parentSlug:"hardscape", name:"Caves & Hides", description:"Ceramic caves, shrimp hides and shelters.", skuCode:"CAV", icon:"", sortOrder:60, fields:hardscapeFields() },
    { slug:"aquarium-decorations", parentSlug:"hardscape", name:"Aquarium Decorations", description:"Artificial rocks, ornaments and decor.", skuCode:"DEC", icon:"", sortOrder:70, fields:hardscapeFields() },
    { slug:"backgrounds", parentSlug:"hardscape", name:"Backgrounds", description:"3D and decorative aquarium backgrounds.", skuCode:"BGD", icon:"", sortOrder:80, fields:hardscapeFields() },
    { slug:"other-hardscape", parentSlug:"hardscape", name:"Other Hardscape", description:"Other aquascaping materials.", skuCode:"OHS", icon:"", sortOrder:90, fields:hardscapeFields() }
].map(category => ({ ...category, isActive:true }));

const bySlug = new Map(PRODUCT_CATEGORIES.map(category => [category.slug, category]));
function isPathActive(category) {
    const visited = new Set();
    let current = category;
    while (current) {
        if (visited.has(current.slug) || current.isActive === false) return false;
        visited.add(current.slug);
        current = current.parentSlug ? bySlug.get(current.parentSlug) : null;
    }
    return true;
}
function enrichCategory(category) {
    const path = [], pathSlugs = [], visited = new Set();
    let current = category;
    while (current && !visited.has(current.slug)) {
        visited.add(current.slug);
        path.unshift(current.name);
        pathSlugs.unshift(current.slug);
        current = current.parentSlug ? bySlug.get(current.parentSlug) : null;
    }
    const hasChildren = PRODUCT_CATEGORIES.some(item => item.parentSlug === category.slug);
    return {
        ...category,
        fields: category.fields.map(field => ({ ...field, options:[...(field.options || [])] })),
        path, pathSlugs, depth:Math.max(0,path.length-1), hasChildren,
        isLeaf:!hasChildren, isAvailable:isPathActive(category)
    };
}
export async function findActiveProductCategory(slug) {
    const category = bySlug.get(String(slug || "").trim().toLowerCase());
    return category && isPathActive(category) ? category : null;
}
export async function findActiveLeafProductCategory(slug) {
    const category = await findActiveProductCategory(slug);
    if (!category || PRODUCT_CATEGORIES.some(item => item.parentSlug === category.slug)) return null;
    return category;
}
export async function getProductCategoryBranchSlugs(slug) {
    const root = String(slug || "").trim().toLowerCase();
    const category = bySlug.get(root);
    if (!category) return root ? [root] : [];
    if (!isPathActive(category)) return [];
    const result = [], queue = [root];
    while (queue.length) {
        const currentSlug = queue.shift();
        if (result.includes(currentSlug)) continue;
        const current = bySlug.get(currentSlug);
        if (!current || !isPathActive(current)) continue;
        result.push(currentSlug);
        PRODUCT_CATEGORIES.filter(item => item.parentSlug === currentSlug && isPathActive(item))
            .forEach(item => queue.push(item.slug));
    }
    return result;
}
export async function isLiveAquaticProductCategory(slug) {
    const category = bySlug.get(String(slug || "").trim().toLowerCase());
    if (!category) return false;
    let current = category;
    const visited = new Set();
    while (current && !visited.has(current.slug)) {
        visited.add(current.slug);
        if (["fish", "invertebrates", "plants"].includes(current.slug)) return true;
        current = current.parentSlug ? bySlug.get(current.parentSlug) : null;
    }
    return false;
}
export async function normalizeCategorySpecifications(slug, input = {}) {
    const category = await findActiveLeafProductCategory(slug);
    if (!category) throw new Error("This product category does not exist or is not a final-level category.");
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Product specifications must be an object.");
    const visibleFields = category.fields.filter(field => field.visible !== false);
    const allowedKeys = new Set(visibleFields.map(field => field.key));
    const unsupportedKey = Object.keys(input).find(key => !allowedKeys.has(key));
    if (unsupportedKey) throw new Error(`Unsupported product specification field: ${unsupportedKey}.`);
    const normalized = {};
    for (const field of visibleFields) {
        const value = input[field.key];
        const hasValue = value !== undefined && value !== null && !(typeof value === "string" && value.trim() === "");
        if (!hasValue) {
            if (field.required) throw new Error(`${field.label} is required for ${category.name}.`);
            delete normalized[field.key];
            continue;
        }
        switch (field.type) {
            case "text":
            case "textarea":
                if (typeof value !== "string" || value.trim().length > 2000) throw new Error(`${field.label} must be text (maximum 2000 characters).`);
                normalized[field.key] = value.trim();
                break;
            case "number": {
                const number = Number(value);
                if (!Number.isFinite(number)) throw new Error(`${field.label} must be a valid number.`);
                normalized[field.key] = number;
                break;
            }
            case "select": {
                const selected = String(value);
                if (!field.options.includes(selected)) throw new Error(`Choose a valid option for ${field.label}.`);
                normalized[field.key] = selected;
                break;
            }
            case "checkbox":
                if (typeof value !== "boolean") throw new Error(`${field.label} must be checked or unchecked.`);
                if (field.required && value !== true) throw new Error(`${field.label} must be checked.`);
                normalized[field.key] = value;
                break;
            case "date": {
                const date = String(value);
                const parsed = new Date(date + "T00:00:00.000Z");
                if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0,10) !== date) {
                    throw new Error(`${field.label} must be a valid date.`);
                }
                normalized[field.key] = date;
                break;
            }
            default: throw new Error(`Unsupported field type for ${field.label}.`);
        }
    }
    return normalized;
}
export async function getProductCategories(req, res) {
    const categories = [...PRODUCT_CATEGORIES]
        .sort((a,b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
        .map(enrichCategory);
    return res.json({ success:true, categories });
}
