"use strict";
(() => {
    const templates = [
        {
            id: "template-01",
            number: "01",
            name: "The Specimen Atelier",
            description: "An editorial specimen detail page with a photo gallery, specimen profile, care details and related fish.",
            available: true,
            rendererKey: "template-01",
            preview: "Live specimen preview"
        },
        {
            id: "template-02",
            number: "02",
            name: "Template 02",
            description: "A distinct premium presentation design.",
            available: false,
            rendererKey: "template-02",
            preview: "Coming soon"
        },
        {
            id: "template-03",
            number: "03",
            name: "Template 03",
            description: "A distinct premium presentation design.",
            available: false,
            rendererKey: "template-03",
            preview: "Coming soon"
        },
        {
            id: "template-04",
            number: "04",
            name: "Template 04",
            description: "A distinct premium presentation design.",
            available: false,
            rendererKey: "template-04",
            preview: "Coming soon"
        },
        {
            id: "template-05",
            number: "05",
            name: "Template 05",
            description: "A distinct premium presentation design.",
            available: false,
            rendererKey: "template-05",
            preview: "Coming soon"
        }
    ];
    const renderers = new Map();
    const defaultId = "template-01";

    function resolveId(id) {
        const template = templates.find(item => item.id === id);
        return template?.available && renderers.has(template.rendererKey) ? template.id : defaultId;
    }

    window.MIZUMI_SPECIMEN_TEMPLATES = Object.freeze({
        list: () => templates.map(template => ({ ...template })),
        get: id => templates.find(template => template.id === id) || templates[0],
        resolveId,
        register(rendererKey, renderer) {
            if (typeof renderer !== "function") throw new TypeError("Template renderer must be a function.");
            renderers.set(rendererKey, renderer);
        },
        render(id, specimen, context = {}) {
            const resolvedId = resolveId(id);
            const template = templates.find(item => item.id === resolvedId);
            return renderers.get(template.rendererKey)(specimen, context);
        }
    });
})();
