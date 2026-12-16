// Link previews for WhatsApp, Instagram, Facebook, Telegram and the like.
// These apps do not run the website's JavaScript. They only read the first HTML they get,
// so vercel.json sends only those apps to this function, and it answers with the right tags.
// Normal visitors never reach this file.

// Use the address your browser ends up on when you open moonstore.ng (with or without www)
const SITE = "https://www.moonstore.ng";
const API_BASE = process.env.API_URL || "https://api.moonstore.ng/api";

const DEFAULT_TITLE = "MoonStore — Buy with Greater Confidence. Sell with Less Stress.";
const DEFAULT_DESCRIPTION =
    "MoonStore helps fashion vendors sell smarter and grow online, and gives buyers a safer, easier way to shop for fashion.";
const DEFAULT_IMAGE = `${SITE}/og-image.png`;

// only plain slugs are allowed, so nothing strange can be added to the API address
const SLUG_OK = /^[a-zA-Z0-9_-]{1,80}$/;

// every seller-written word is made safe before it goes into the HTML
const esc = (value) =>
    String(value === undefined || value === null ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const tidy = (text, max) => String(text || "").replace(/\s+/g, " ").trim().slice(0, max);

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

// asks the MoonStore API. Gives up after 4 seconds, because the apps do not wait long
const getJson = async (path) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    try {
        const res = await fetch(`${API_BASE}${path}`, { signal: controller.signal });
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
};

// Cloudinary can resize a photo for us. WhatsApp ignores very large photos,
// so every preview picture is made exactly 1200 x 630 and small in size
const LOOKS = {
    logo: "c_pad,w_1200,h_630,b_rgb:f1edff,f_jpg,q_auto:eco",
    banner: "c_fill,g_auto,w_1200,h_630,f_jpg,q_auto:eco",
    product: "c_pad,w_1200,h_630,b_rgb:f7f6fb,f_jpg,q_auto:eco",
};

const previewImage = (url, look) => {
    if (typeof url !== "string" || !url.startsWith("https://")) return "";

    try {
        const parsed = new URL(url);
        const marker = "/image/upload/";

        if (parsed.hostname === "res.cloudinary.com" && parsed.pathname.includes(marker)) {
            return url.replace(marker, `${marker}${LOOKS[look]}/`);
        }

        return url;
    } catch {
        return "";
    }
};

const buildHtml = ({ title, description, image, url, type }) => `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${esc(url)}" />
    <meta property="og:site_name" content="MoonStore" />
    <meta property="og:type" content="${esc(type)}" />
    <meta property="og:url" content="${esc(url)}" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:image" content="${esc(image)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${esc(title)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(title)}" />
    <meta name="twitter:description" content="${esc(description)}" />
    <meta name="twitter:image" content="${esc(image)}" />
  </head>
  <body>
    <p><a href="${esc(url)}">${esc(title)}</a></p>
  </body>
</html>`;

const handler = async (req, res) => {
    const slug = String(req.query.slug || "");
    const productSlug = String(req.query.productSlug || "");

    let page = {
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
        image: DEFAULT_IMAGE,
        url: `${SITE}/`,
        type: "website",
    };

    try {
        if (SLUG_OK.test(slug)) {
            let done = false;

            // a product link: the product photo and price
            if (productSlug && SLUG_OK.test(productSlug)) {
                const data = await getJson(`/store/${encodeURIComponent(slug)}/${encodeURIComponent(productSlug)}`);
                const product = data ? data.product || null : null;

                if (product && product.name) {
                    page = {
                        title: `${tidy(product.name, 70)} — ${naira(product.price)}`,
                        description:
                            tidy(product.description, 150) || `Order ${tidy(product.name, 70)} on MoonStore.`,
                        image: previewImage(product.images && product.images[0], "product") || DEFAULT_IMAGE,
                        url: `${SITE}/${slug}/${productSlug}`,
                        type: "product",
                    };
                    done = true;
                }
            }

            // a store link (or a product that was not found): the store logo
            if (!done) {
                const data = await getJson(`/store/${encodeURIComponent(slug)}`);
                const store = data ? data.store || null : null;

                if (store && store.businessName) {
                    const name = tidy(store.businessName, 60);

                    page = {
                        title: `${name} on MoonStore`,
                        description: tidy(store.tagline, 150) || `Shop ${name} on MoonStore.`,
                        image:
                            previewImage(store.logo, "logo") ||
                            previewImage(store.bannerImage, "banner") ||
                            DEFAULT_IMAGE,
                        url: `${SITE}/${slug}`,
                        type: "website",
                    };
                }
            }
        }
    } catch {
        // anything unexpected: the MoonStore preview is shown instead
    }

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.setHeader("Vary", "User-Agent");
    res.status(200).send(buildHtml(page));
};

export default handler;