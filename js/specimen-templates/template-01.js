"use strict";
(() => {
    const registry = window.MIZUMI_SPECIMEN_TEMPLATES;
    if (!registry) throw new Error("Specimen template registry must load before Template 01.");

    const escape = value => String(value ?? "").replace(/[&<>\"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
    const money = value => new Intl.NumberFormat("en-IN", {
        style: "currency", currency: "INR", maximumFractionDigits: 0
    }).format(Number(value) || 0);

    function render(specimen, context = {}) {
        const resolveImage = typeof context.imageUrl === "function" ? context.imageUrl : value => value || "";
        const images = [...new Set((Array.isArray(specimen.images) ? specimen.images : []).map(resolveImage).filter(Boolean))].slice(0, 8);
        const id = String(specimen.specimenId || "");
        const title = String(specimen.title || "Selected specimen");
        const status = ["available", "reserved", "sold"].includes(specimen.status) ? specimen.status : "available";
        const statusLabel = status === "available" ? "Available" : status === "reserved" ? "Reserved" : "Sold";
        const enquiryLabel = status === "available" ? "ENQUIRE NOW" : status === "reserved" ? "ENQUIRE ABOUT RESERVED SPECIMEN" : "ASK ABOUT THIS SOLD SPECIMEN";
        const enquiryTarget = context.preview ? "#template-preview-enquiry" : `contact.html?specimen=${encodeURIComponent(id)}`;
        const rawDescription = String(specimen.description || "").trim();
        const description = /^description$/i.test(rawDescription) ? "" : rawDescription;
        const careNotes = String(specimen.careNotes || "").trim();
        const grade = String(specimen.grade || "").trim();
        const sizeValue = specimen.size?.value;
        const sizeText = sizeValue != null && String(sizeValue).trim() !== "" ? `${sizeValue} ${specimen.size.unit || "cm"}` : "";
        const sex = ["male", "female"].includes(specimen.sex) ? specimen.sex : "";
        const photo = (index, alt, className) => {
            const source = images[index];
            return source ? `<button class="${className}" type="button" data-specimen-lightbox="${escape(source)}" data-photo-index="${index}" aria-label="View ${escape(alt)}"><img src="${escape(source)}" alt="${escape(alt)}" ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}></button>` : "";
        };
        const storyData = [
            { number: "01", heading: String(specimen.species || specimen.variety || title), copy: description || (specimen.variety && specimen.variety !== specimen.species ? specimen.variety : ""), image: 1, layout: "atelier-story-left" },
            { number: "02", heading: "Grade and size", copy: [grade && `Grade: ${grade}.`, sizeText && `Size: ${sizeText}.`].filter(Boolean).join(" "), image: 2, layout: "atelier-story-right" },
            { number: "03", heading: "Individual record", copy: [sex && `Sex: ${sex}.`, careNotes, id && `Specimen ID: ${id}.`].filter(Boolean).join(" "), image: 3, layout: "atelier-story-left" }
        ];
        const stories = storyData.map(story => {
            const copy = story.copy;
            const media = photo(story.image, `${title}, specimen photograph ${story.image + 1}`, "atelier-photo atelier-story-photo");
            const copyMarkup = `<div class="atelier-story-copy"><span class="atelier-number">${story.number}</span><h2>${escape(story.heading)}</h2>${copy ? `<p>${escape(copy)}</p>` : ""}</div>`;
            return `<section class="atelier-story ${story.layout}${media ? "" : " atelier-story-no-photo"}" data-reveal>${story.layout === "atelier-story-right" ? `${copyMarkup}${media}` : `${media}${copyMarkup}`}</section>`;
        }).join("");

        const related = (Array.isArray(context.relatedSpecimens) ? context.relatedSpecimens : []).slice(0, 4);
        const relatedSection = related.length ? `<section class="atelier-related" aria-label="Related specimens" data-reveal><div class="atelier-related-grid">${related.map(item => {
            const relatedTitle = String(item.title || item.species || "Premium specimen");
            const image = resolveImage(item.images?.[0]);
            const relatedId = String(item.specimenId || "");
            return `<a class="atelier-related-card" href="premium-specimen.html?id=${encodeURIComponent(relatedId)}" data-related-specimen="${escape(relatedId)}">${image ? `<img src="${escape(image)}" alt="${escape(relatedTitle)}" loading="lazy">` : ""}<span>${escape(relatedTitle)}</span><strong>${money(item.price)}</strong></a>`;
        }).join("")}</div></section>` : "";
        const extraPhotos = images.slice(4);
        const extraSection = extraPhotos.length ? `<div class="atelier-extra-photos" aria-label="More specimen photographs">${extraPhotos.map((_, index) => photo(index + 4, `${title}, additional photograph ${index + 5}`, "atelier-extra-photo")).join("")}</div>` : "";

        return `<article class="ps-template ps-template-01 mz-specimen-page atelier-page" data-photos="${escape(JSON.stringify(images))}" data-title="${escape(title)}">
            <section class="atelier-hero${images[0] ? "" : " atelier-no-photo"}" aria-labelledby="atelierTitle"><div class="atelier-hero-copy"><span class="atelier-eyebrow">MIZUMI · PREMIUM SPECIMEN</span><h1 id="atelierTitle">${escape(title)}</h1><p class="atelier-description">${escape(description || specimen.variety || specimen.species || "Premium specimen")}</p><div class="atelier-price"><strong>${money(specimen.price)}</strong><span class="atelier-status atelier-status-${status}">${statusLabel}</span></div><a class="atelier-button" href="${enquiryTarget}">${enquiryLabel}<span aria-hidden="true">↗</span></a></div>${images[0] ? `<div class="atelier-hero-media">${photo(0, `${title}, specimen ${id}`, "atelier-photo atelier-main-photo")}</div>` : ""}</section>
            <div class="atelier-stories" aria-label="Specimen story">${stories}</div>${extraSection}${relatedSection}
            <section class="atelier-promo" data-reveal><div><span class="atelier-eyebrow">MIZUMI AQUATICS</span><h2>Explore more individual specimens.</h2></div><a class="atelier-pill" href="premium-specimens.html">Discover more <span aria-hidden="true">↗</span></a></section>
        </article>`;
    }

    registry.register("template-01", render);
    window.MIZUMI_SPECIMEN_TEMPLATE_01 = Object.freeze({ render });
})();
