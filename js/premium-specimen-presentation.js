"use strict";

/*
 * One fixed MIZUMI Premium Specimen presentation.
 * Image slots are named by their exact storefront destination.
 * The public page and the admin live preview use this same renderer.
 */
(() => {
    const IMAGE_KEYS = [
        "hero", "gallery2", "gallery3", "gallery4",
        "storySpecies", "storyProfile", "storyCare", "extra", "gallery5"
    ];

    const escape = value => String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);

    const money = value => new Intl.NumberFormat("en-IN", {
        style: "currency", currency: "INR", maximumFractionDigits: 0
    }).format(Number(value) || 0);

    const clean = value => String(value ?? "").trim();

    function getAssignedImages(specimen, resolveImage) {
        const stored = specimen.imageSections && typeof specimen.imageSections === "object"
            ? specimen.imageSections
            : {};
        const hasNamedAssignments = IMAGE_KEYS.some(key => clean(stored[key]));
        const legacy = Array.isArray(specimen.images) ? specimen.images : [];
        const raw = hasNamedAssignments
            ? IMAGE_KEYS.map(key => stored[key] || "")
            : IMAGE_KEYS.map((_, index) => legacy[index] || "");

        return raw.map(resolveImage).map(value => value || "");
    }

    function render(specimen = {}, context = {}) {
        const resolveImage = typeof context.imageUrl === "function"
            ? context.imageUrl
            : value => value || "";
        const images = getAssignedImages(specimen, resolveImage);
        const [hero, gallery2, gallery3, gallery4, storySpecies, storyProfile, storyCare, extra, gallery5] = images;
        const lightboxImages = [hero, gallery2, gallery3, gallery4, gallery5, storySpecies, storyProfile, storyCare, extra].filter(Boolean);

        const id = clean(specimen.specimenId);
        const title = clean(specimen.title) || "Selected specimen";
        const species = clean(specimen.species);
        const variety = clean(specimen.variety);
        const grade = clean(specimen.grade);
        const description = clean(specimen.description).replace(/^description$/i, "");
        const careNotes = clean(specimen.careNotes);
        const status = ["available", "reserved", "sold"].includes(specimen.status)
            ? specimen.status
            : "available";
        const statusLabel = status === "available"
            ? "Available"
            : status === "reserved" ? "Reserved" : "Sold";
        const enquiryLabel = status === "available"
            ? "ENQUIRE ABOUT THIS SPECIMEN"
            : status === "reserved" ? "ENQUIRE ABOUT RESERVED SPECIMEN" : "ASK ABOUT THIS SPECIMEN";
        const enquiryTarget = context.preview
            ? "#template-preview-enquiry"
            : `contact.html?specimen=${encodeURIComponent(id)}`;

        const sizeValue = specimen.size?.value;
        const sizeText = sizeValue !== null && sizeValue !== undefined && clean(sizeValue) !== ""
            ? `${sizeValue} ${specimen.size?.unit || "cm"}`
            : "";
        const sex = ["male", "female"].includes(specimen.sex)
            ? specimen.sex.charAt(0).toUpperCase() + specimen.sex.slice(1)
            : "";

        const profile = [
            ["Species", species],
            ["Variety", variety],
            ["Grade", grade],
            ["Size", sizeText],
            ["Sex", sex],
            ["Specimen ID", id]
        ].filter(([, value]) => value);

        const profileRows = profile.map(([label, value]) => `
            <div class="spl-profile-row">
                <dt>${escape(label)}</dt>
                <dd>${escape(value)}</dd>
            </div>
        `).join("");

        const photo = (source, index, alt, className = "spl-gallery-item") => source ? `
            <button
                class="${className}"
                type="button"
                data-specimen-lightbox="${escape(source)}"
                data-photo-index="${index}"
                aria-label="View ${escape(alt)}"
            >
                <img
                    src="${escape(source)}"
                    alt="${escape(alt)}"
                    ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}
                >
                <span class="spl-image-expand" aria-hidden="true">↗</span>
            </button>
        ` : "";

        const videoUrl = clean(specimen.videoUrl);
        const videoMarkup = videoUrl ? renderGalleryVideo(videoUrl, hero, title) : "";
        const galleryItems = [
            videoMarkup || (hero ? photo(hero, 0, `${title}, gallery photograph 1`) : ""),
            ...[gallery2, gallery3, gallery4, gallery5].map((source, index) =>
                source ? photo(source, index + 1, `${title}, gallery photograph ${index + 2}`) : "")
        ].filter(Boolean);
        const galleryCount = galleryItems.length;
        const galleryMarkup = galleryCount
            ? galleryItems.join("")
            : `
                <div class="spl-gallery-placeholder">
                    <i class="fa-solid fa-fish-fins" aria-hidden="true"></i>
                    <span>Specimen photographs coming soon</span>
                </div>
            `;

        const storyData = [
            {
                number: "01",
                title: species || variety || "The individual specimen",
                copy: description || (variety && variety !== species ? variety : "An individually selected specimen from the MIZUMI collection."),
                image: storySpecies,
                imageIndex: 4,
                layout: "spl-story-left"
            },
            {
                number: "02",
                title: "Grade, size & profile",
                copy: [
                    grade && `Grade: ${grade}.`,
                    sizeText && `Measured size: ${sizeText}.`,
                    sex && `Sex: ${sex}.`,
                    variety && `Variety: ${variety}.`
                ].filter(Boolean).join(" "),
                image: storyProfile,
                imageIndex: 5,
                layout: "spl-story-right"
            },
            {
                number: "03",
                title: "Care & handling",
                copy: careNotes || "Contact the MIZUMI team for specimen-specific care and acclimation guidance before bringing this fish home.",
                image: storyCare,
                imageIndex: 6,
                layout: "spl-story-left"
            }
        ];

        const stories = storyData.map(story => {
            const media = photo(
                story.image,
                story.imageIndex,
                `${title}, ${story.title.toLowerCase()} photograph`,
                "spl-story-photo"
            );
            const copyMarkup = `
                <div class="spl-story-copy">
                    <span class="spl-story-number">${story.number}</span>
                    <h2>${escape(story.title)}</h2>
                    <p>${escape(story.copy)}</p>
                </div>
            `;
            return `
                <section class="spl-story ${story.layout}${media ? "" : " spl-story-no-image"}" data-reveal>
                    ${story.layout === "spl-story-right" ? copyMarkup + media : media + copyMarkup}
                </section>
            `;
        }).join("");

        const extraMarkup = extra ? `
            <section class="spl-extra-photos" aria-label="Additional specimen photograph">
                ${photo(extra, 7, `${title}, additional detail photograph`, "spl-extra-photo")}
            </section>
        ` : "";

        const related = (Array.isArray(context.relatedSpecimens) ? context.relatedSpecimens : [])
            .filter(item => item && item.specimenId !== id)
            .slice(0, 4);

        const relatedMarkup = related.length ? `
            <section class="spl-related-section" aria-labelledby="splRelatedTitle" data-reveal>
                <div class="spl-section-heading">
                    <div>
                        <span class="spl-eyebrow">THE MIZUMI COLLECTION</span>
                        <h2 id="splRelatedTitle">You may also like</h2>
                    </div>
                    <a href="premium-specimens.html">View all specimens <span aria-hidden="true">↗</span></a>
                </div>
                <div class="spl-related-grid ps-grid">
                    ${related.map(item => {
                        const relatedTitle = clean(item.title) || clean(item.species) || "Premium specimen";
                        const relatedImage = resolveImage(item.imageSections?.hero || item.images?.[0]);
                        const relatedId = clean(item.specimenId);
                        return `
                            <a class="ps-card" href="premium-specimen-details.html?id=${encodeURIComponent(relatedId)}"
                               data-related-specimen="${escape(relatedId)}"
                               aria-label="View specimen ${escape(relatedId)}: ${escape(relatedTitle)}">
                                ${relatedImage
                                    ? `<img src="${escape(relatedImage)}" alt="${escape(relatedTitle)}" loading="lazy" decoding="async">`
                                    : '<div class="ps-card-image-placeholder" aria-hidden="true"></div>'}
                                <div class="ps-card-body">
                                    <span class="ps-id">SPECIMEN ${escape(relatedId)}</span>
                                    <h3>${escape(relatedTitle)}</h3>
                                    <p>${escape(item.species || "")}${item.variety ? " · " + escape(item.variety) : ""}</p>
                                    <div class="ps-card-bottom">
                                        <span>${money(item.price)}</span>
                                        <span>View specimen ↗</span>
                                    </div>
                                </div>
                            </a>
                        `;
                    }).join("")}
                </div>
            </section>
        ` : "";

        const shippingText = "Please contact MIZUMI to confirm safe delivery availability, transit conditions and handling arrangements for this individual specimen.";

        return `
            <article class="premium-specimen-page mz-specimen-page spl-detail-page"
                     data-photos="${escape(JSON.stringify(lightboxImages))}"
                     data-title="${escape(title)}">
                <div class="spl-breadcrumb">
                    <a href="premium-specimens.html">Premium Specimens</a>
                    <span aria-hidden="true">›</span>
                    <span>${escape(title)}</span>
                </div>

                <section class="spl-product-layout" aria-label="Premium specimen details">
                    <div class="spl-gallery-column">
                        <div class="spl-gallery-heading">
                            <span class="spl-eyebrow">INDIVIDUALLY PHOTOGRAPHED</span>
                            <span>${galleryCount} ${galleryCount === 1 ? "PHOTOGRAPH" : "PHOTOGRAPHS"}</span>
                        </div>
                        <div class="spl-gallery-grid spl-gallery-count-${Math.min(galleryCount, 5)}">
                            ${galleryMarkup}
                        </div>
                        <p class="spl-gallery-caption">
                            <i class="fa-regular fa-images" aria-hidden="true"></i>
                            Every photograph represents this individual specimen.
                        </p>
                    </div>

                    <aside class="spl-product-summary">
                        <div class="spl-product-heading">
                            <span class="spl-eyebrow">${escape(species || "MIZUMI AQUATICS")} · PREMIUM SPECIMEN</span>
                            <h1>${escape(title)}</h1>
                            <p class="spl-product-subtitle">${escape([variety, grade && `Grade ${grade}`].filter(Boolean).join(" · ") || species)}</p>
                            <div class="spl-identity-line">
                                <span>SPECIMEN ID</span>
                                <strong>${escape(id)}</strong>
                            </div>
                        </div>

                        <div class="spl-price-block">
                            <div>
                                <strong>${money(specimen.price)}</strong>
                                <span>Inclusive of applicable taxes</span>
                            </div>
                            <span class="spl-status spl-status-${status}">${statusLabel}</span>
                        </div>

                        <section class="spl-profile-card" aria-label="Specimen profile">
                            <div class="spl-card-heading">
                                <span>SPECIMEN PROFILE</span>
                                <i class="fa-solid fa-fish-fins" aria-hidden="true"></i>
                            </div>
                            <dl class="spl-profile-grid">
                                ${profileRows || `<div class="spl-profile-row"><dt>Specimen ID</dt><dd>${escape(id)}</dd></div>`}
                            </dl>
                        </section>

                        <section class="spl-enquiry-card">
                            <span class="spl-enquiry-label">A ONE-OF-A-KIND AQUATIC LIFE</span>
                            <p>This is an individually identified fish. Contact our team to confirm current availability and delivery suitability.</p>
                            <a class="spl-enquiry-button" href="${enquiryTarget}">
                                ${enquiryLabel}<span aria-hidden="true">↗</span>
                            </a>
                            <a class="spl-return-link" href="premium-specimens.html">Return to Premium Specimens</a>
                        </section>

                        <div class="spl-service-points">
                            <div><i class="fa-solid fa-fish-fins" aria-hidden="true"></i><span>Individual specimen record</span></div>
                            <div><i class="fa-solid fa-shield-heart" aria-hidden="true"></i><span>Care guidance from MIZUMI</span></div>
                            <div><i class="fa-solid fa-truck" aria-hidden="true"></i><span>Delivery confirmed per destination</span></div>
                        </div>

                        <div class="spl-accordions">
                            <details class="spl-accordion" open>
                                <summary>Details <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary>
                                <div class="spl-accordion-content">
                                    <p>${escape(description || "This specimen is individually selected and identified by MIZUMI Aquatics.")}</p>
                                    ${profileRows ? `<dl class="spl-detail-table">${profileRows}</dl>` : ""}
                                </div>
                            </details>
                            ${careNotes ? `
                                <details class="spl-accordion">
                                    <summary>Care & acclimation <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary>
                                    <div class="spl-accordion-content"><p>${escape(careNotes)}</p></div>
                                </details>
                            ` : ""}
                            <details class="spl-accordion">
                                <summary>Shipping & handling <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary>
                                <div class="spl-accordion-content">
                                    <p>${escape(shippingText)}</p>
                                    <a href="shipping-policy.html">Read our shipping policy ↗</a>
                                </div>
                            </details>
                            <details class="spl-accordion">
                                <summary>Specimen disclosure <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary>
                                <div class="spl-accordion-content">
                                    <p>Photographs on this page are associated with specimen ${escape(id)}. Natural fish markings, colour and behaviour can vary. Availability is subject to confirmation by MIZUMI Aquatics.</p>
                                </div>
                            </details>
                        </div>
                    </aside>
                </section>

                <section class="spl-story-section" aria-label="Specimen story">
                    <div class="spl-story-intro" data-reveal>
                        <span class="spl-eyebrow">THE MIZUMI DIFFERENCE</span>
                        <h2>An individual specimen.<br><em>Not just a listing.</em></h2>
                        <p>Each premium specimen has its own identity and photographic record.</p>
                    </div>
                    <div class="spl-stories">${stories}</div>
                </section>

                ${extraMarkup}
                ${relatedMarkup}

                <section class="spl-collection-cta" data-reveal>
                    <div>
                        <span class="spl-eyebrow">MIZUMI AQUATICS</span>
                        <h2>Discover more individual specimens.</h2>
                    </div>
                    <a href="premium-specimens.html">Explore the collection <span aria-hidden="true">↗</span></a>
                </section>
            </article>
        `;
    }

    function renderGalleryVideo(value, poster, title) {
        let url;
        try { url = new URL(value); } catch { return ""; }
        if (url.protocol !== "https:") return "";
        const host = url.hostname.toLowerCase();
        const youtubeHosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "youtube-nocookie.com", "www.youtube-nocookie.com"]);
        if (youtubeHosts.has(host)) {
            const id = host === "youtu.be"
                ? url.pathname.split("/").filter(Boolean)[0]
                : url.searchParams.get("v") || url.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/)?.[1];
            if (!id || !/^[\w-]{6,20}$/.test(id)) return "";
            const embed = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?playsinline=1&rel=0`;
            return `<div class="spl-gallery-item spl-gallery-video" aria-label="${escape(title)} video"><iframe src="${embed}" title="${escape(title)} video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe><span class="spl-video-badge">VIDEO</span></div>`;
        }
        if (!/\.(mp4|webm|mov)$/i.test(url.pathname)) return "";
        return `<div class="spl-gallery-item spl-gallery-video"><video controls playsinline preload="metadata"${poster ? ` poster="${escape(poster)}"` : ""} aria-label="${escape(title)} video"><source src="${escape(url.href)}"></video><span class="spl-video-badge">VIDEO</span></div>`;
    }

    window.MIZUMI_SPECIMEN_PRESENTATION = Object.freeze({
        imageKeys: [...IMAGE_KEYS],
        render
    });
})();
