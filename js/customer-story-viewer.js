(() => {
    "use strict";

    const DURATION = 7000;
    let photos = [];
    let index = 0;
    let timer = null;
    let frame = null;
    let startedAt = 0;
    let returnFocus = null;

    function stopProgress() {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        timer = null;
    }

    function ensureViewer() {
        let viewer = document.getElementById("customerStoryViewer");
        if (viewer) return viewer;
        document.body.insertAdjacentHTML("beforeend", `
            <div class="customer-story-viewer" id="customerStoryViewer" aria-hidden="true">
                <div class="customer-story-backdrop" data-story-close></div>
                <section class="customer-story-dialog" role="dialog" aria-modal="true" aria-label="Customer aquarium photos">
                    <div class="customer-story-progress" id="customerStoryProgress"></div>
                    <button class="customer-story-close" type="button" aria-label="Close stories" data-story-close>&times;</button>
                    <button class="customer-story-nav customer-story-prev" type="button" aria-label="Previous photo">&#8249;</button>
                    <img class="customer-story-image" id="customerStoryImage" alt="Customer aquarium">
                    <button class="customer-story-nav customer-story-next" type="button" aria-label="Next photo">&#8250;</button>
                    <div class="customer-story-counter" id="customerStoryCounter"></div>
                </section>
            </div>`);
        viewer = document.getElementById("customerStoryViewer");
        viewer.addEventListener("click", event => {
            if (event.target.closest("[data-story-close]")) close();
            if (event.target.closest(".customer-story-prev")) show(index - 1);
            if (event.target.closest(".customer-story-next")) show(index + 1);
        });
        document.addEventListener("keydown", event => {
            if (!viewer.classList.contains("is-open")) return;
            if (event.key === "Escape") close();
            else if (event.key === "ArrowRight") show(index + 1);
            else if (event.key === "ArrowLeft") show(index - 1);
            else if (event.key === "Tab") {
                const controls = [...viewer.querySelectorAll("button")];
                const first = controls[0];
                const last = controls[controls.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        });
        return viewer;
    }

    function close() {
        const viewer = document.getElementById("customerStoryViewer");
        if (!viewer) return;
        stopProgress();
        viewer.classList.remove("is-open");
        viewer.setAttribute("aria-hidden", "true");
        document.body.classList.remove("customer-story-open");
        if (returnFocus?.isConnected) returnFocus.focus();
        returnFocus = null;
    }

    function show(nextIndex) {
        if (!photos.length) return;
        if (nextIndex >= photos.length) {
            close();
            return;
        }
        index = Math.max(0, nextIndex);
        stopProgress();
        const image = document.getElementById("customerStoryImage");
        const progress = document.getElementById("customerStoryProgress");
        const counter = document.getElementById("customerStoryCounter");
        image.src = photos[index];
        image.alt = `Customer aquarium photo ${index + 1}`;
        counter.textContent = `${index + 1} / ${photos.length}`;
        progress.replaceChildren(...photos.map((_, photoIndex) => {
            const track = document.createElement("span");
            track.className = "customer-story-progress-track";
            const fill = document.createElement("span");
            fill.className = "customer-story-progress-fill";
            fill.style.width = photoIndex < index ? "100%" : "0%";
            track.append(fill);
            return track;
        }));
        const activeFill = progress.children[index].firstElementChild;
        startedAt = performance.now();
        const animate = now => {
            const elapsed = now - startedAt;
            activeFill.style.width = `${Math.min(100, elapsed / DURATION * 100)}%`;
            if (elapsed < DURATION) frame = requestAnimationFrame(animate);
        };
        frame = requestAnimationFrame(animate);
        timer = setTimeout(() => show(index + 1), DURATION);
    }

    function open(photoUrls, startIndex = 0) {
        photos = Array.isArray(photoUrls) ? photoUrls.filter(url => typeof url === "string" && url) : [];
        if (!photos.length) return;
        const viewer = ensureViewer();
        returnFocus = document.activeElement;
        viewer.classList.add("is-open");
        viewer.setAttribute("aria-hidden", "false");
        document.body.classList.add("customer-story-open");
        show(startIndex);
        viewer.querySelector(".customer-story-close")?.focus();
    }

    window.CustomerStoryViewer = { open };
})();
