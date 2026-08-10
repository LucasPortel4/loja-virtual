"use strict";
/* ==========================================================================
   After Heaven Clothes — main.ts
   Loja Y2K x Gótico. O catálogo e as avaliações vêm de store.ts
   (API MySQL, editável pelo painel admin.html). A estrutura
   de Product já está pensada para bater com uma futura tabela `products`
   no MySQL (ver README.md).
   Este arquivo depende de store.ts — carregue store.js ANTES de main.js.
   ========================================================================== */
/** Catálogo e avaliações carregados do armazenamento compartilhado. */
let PRODUCTS = [];
let REVIEWS = [];
let FEEDBACKS = [];
function findProduct(id) {
    const p = getProductById(PRODUCTS, id);
    if (!p)
        throw new Error(`Produto não encontrado: ${id}`);
    return p;
}
/* ---------------------------------------------------------------------- */
/* Carrinho (persistido em localStorage, ciente de tamanho)                */
/* ---------------------------------------------------------------------- */
const CART_STORAGE_KEY = "afterheaven:cart";
class Cart {
    constructor() {
        this.items = [];
        this.load();
    }
    load() {
        try {
            const raw = localStorage.getItem(CART_STORAGE_KEY);
            this.items = raw ? JSON.parse(raw) : [];
        }
        catch {
            this.items = [];
        }
    }
    save() {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(this.items));
    }
    matches(item, productId, size) {
        return item.productId === productId && (item.size ?? undefined) === (size ?? undefined);
    }
    add(productId, qty = 1, size) {
        const existing = this.items.find((i) => this.matches(i, productId, size));
        if (existing) {
            existing.qty += qty;
        }
        else {
            this.items.push({ productId, size, qty });
        }
        this.save();
    }
    setQty(productId, qty, size) {
        if (qty <= 0) {
            this.remove(productId, size);
            return;
        }
        const existing = this.items.find((i) => this.matches(i, productId, size));
        if (existing)
            existing.qty = qty;
        this.save();
    }
    remove(productId, size) {
        this.items = this.items.filter((i) => !this.matches(i, productId, size));
        this.save();
    }
    clear() {
        this.items = [];
        this.save();
    }
    getItems() {
        return [...this.items];
    }
    totalCount() {
        return this.items.reduce((sum, i) => sum + i.qty, 0);
    }
    totalPrice() {
        return this.items.reduce((sum, i) => {
            const product = PRODUCTS.find((p) => p.id === i.productId);
            return sum + (product ? product.price * i.qty : 0);
        }, 0);
    }
}
const cart = new Cart();
/* ---------------------------------------------------------------------- */
/* Render: grade de produtos                                               */
/* ---------------------------------------------------------------------- */
let activeFilter = "todos";
function renderProducts() {
    const grid = qs("#product-grid");
    const visible = PRODUCTS.filter((p) => activeFilter === "todos" || p.category === activeFilter);
    grid.innerHTML = visible
        .map((p) => {
        const outOfStock = p.stock === 0;
        const needsSizeChoice = !!p.sizes && p.sizes.length > 1;
        const badge = outOfStock
            ? `<span class="badge badge--final">esgotado</span>`
            : p.badge
                ? `<span class="badge badge--${p.badge === "novo" ? "novo" : "final"}">${p.badge}</span>`
                : "";
        const productReviews = getReviewsForProduct(REVIEWS, p.id);
        const { avg, count } = averageRating(productReviews);
        const ratingHtml = count > 0
            ? `<div class="card-rating">${starsHtml(avg)}<span class="card-rating-count">(${count})</span></div>`
            : `<div class="card-rating card-rating--empty">sem avaliações</div>`;
        const btnLabel = outOfStock ? "esgotado" : needsSizeChoice ? "ver opções" : "+ carrinho";
        return `
      <article class="card" data-id="${p.id}">
        ${badge}
        <div class="card-art">${productMedia(p, p.id)}</div>
        <div class="card-body">
          <h3 class="card-title">${p.name}</h3>
          ${ratingHtml}
          <p class="card-tagline">${escapeHtml(p.tagline)}</p>
          <div class="card-footer">
            <span class="card-price">${formatBRL(p.price)}</span>
            <button class="btn-chrome btn-add" data-id="${p.id}" type="button" ${outOfStock ? "disabled" : ""}>
              ${btnLabel}
            </button>
          </div>
        </div>
      </article>`;
    })
        .join("");
    // clicar no card (fora do botão) abre a página de detalhe da peça
    grid.querySelectorAll(".card").forEach((card) => {
        card.addEventListener("click", (ev) => {
            const target = ev.target;
            if (target.closest(".btn-add"))
                return;
            openProductDetail(card.dataset.id);
        });
    });
    grid.querySelectorAll(".btn-add").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const id = btn.dataset.id;
            const product = findProduct(id);
            if (product.stock === 0) {
                toast("essa peça esgotou.");
                return;
            }
            if (product.sizes && product.sizes.length > 1) {
                openProductDetail(id);
                return;
            }
            const size = product.sizes && product.sizes.length === 1 ? product.sizes[0] : undefined;
            cart.add(id, 1, size);
            renderCart();
            openCart();
            toast(`${product.name} entrou pro caixão 🖤`);
        });
    });
}
/* ---------------------------------------------------------------------- */
/* Filtros                                                                  */
/* ---------------------------------------------------------------------- */
function initFilters() {
    const tabs = document.querySelectorAll(".filter-tab");
    tabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            tabs.forEach((t) => t.classList.remove("is-active"));
            tab.classList.add("is-active");
            activeFilter = tab.dataset.filter ?? "todos";
            renderProducts();
        });
    });
}
/* ---------------------------------------------------------------------- */
/* Página de detalhe do produto: galeria + tamanho/qtd + avaliações        */
/* ---------------------------------------------------------------------- */
let pdpQty = 1;
let pdpSelectedSize = null;
function renderReviewsListMarkup(reviews) {
    if (reviews.length === 0) {
        return `<p class="pdp-reviews-empty">essa peça ainda não tem avaliações. seja a primeira pessoa a avaliar.</p>`;
    }
    return reviews
        .map((r) => `
    <div class="review-card">
      <div class="review-card-head">
        ${starsHtml(r.rating)}
        <span class="review-author">${r.author}</span>
        <span class="review-date">${formatReviewDate(r.createdAt)}</span>
      </div>
      ${r.comment ? `<p class="review-comment">${r.comment}</p>` : ""}
    </div>`)
        .join("");
}
function renderRatingSummaryMarkup(reviews) {
    const { avg, count } = averageRating(reviews);
    return count > 0
        ? `${starsHtml(avg)} <span class="pdp-rating-count">${avg.toFixed(1)} · ${count} avaliaç${count === 1 ? "ão" : "ões"}</span>`
        : `<span class="pdp-rating-count">ainda sem avaliações</span>`;
}
function renderProductDetailMarkup(product, reviews) {
    const gallery = productGalleryImages(product);
    const hasPhotos = gallery.length > 0;
    const sizesHtml = product.sizes && product.sizes.length > 0
        ? `<div class="pdp-sizes">
           <p class="field-label">Tamanho</p>
           <div class="size-options">
             ${product.sizes
            .map((s) => `<button type="button" class="size-btn" data-size="${s}">${s}</button>`)
            .join("")}
           </div>
         </div>`
        : "";
    const stockLabel = product.stock === undefined
        ? ""
        : product.stock === 0
            ? `<p class="pdp-stock pdp-stock--out">esgotado</p>`
            : product.stock <= 5
                ? `<p class="pdp-stock pdp-stock--low">últimas ${product.stock} unidades</p>`
                : `<p class="pdp-stock">${product.stock} em estoque</p>`;
    return `
    <button class="modal-close" id="pdp-close" type="button" aria-label="Fechar">✕</button>
    <div class="pdp-body">
      <div class="pdp-gallery">
        <div class="pdp-main-image" id="pdp-main-image">
          ${hasPhotos
        ? `<img src="${gallery[0]}" alt="${product.name}" id="pdp-main-img" />`
        : `<div class="pdp-icon-wrap">${iconSvg(product.icon, `pdp-${product.id}`)}</div>`}
        </div>
        ${hasPhotos && gallery.length > 1
        ? `<div class="pdp-thumbs">
                 ${gallery
            .map((src, i) => `<button type="button" class="pdp-thumb ${i === 0 ? "is-active" : ""}" data-src="${src}"><img src="${src}" alt="" /></button>`)
            .join("")}
               </div>`
        : ""}
      </div>
      <div class="pdp-info">
        <p class="section-eyebrow">${CATEGORY_LABELS[product.category]}</p>
        <h2 class="pdp-title">${product.name}</h2>
        <div class="pdp-rating-summary" id="pdp-rating-summary">${renderRatingSummaryMarkup(reviews)}</div>
        <p class="pdp-price">${formatBRL(product.price)}</p>
        <p class="pdp-tagline">${escapeHtml(product.tagline)}</p>
        ${stockLabel}
        ${sizesHtml}
        <div class="pdp-qty">
          <p class="field-label">Quantidade</p>
          <div class="qty-control">
            <button class="qty-btn" id="pdp-qty-dec" type="button" aria-label="Diminuir">−</button>
            <span class="qty-value" id="pdp-qty-value">1</span>
            <button class="qty-btn" id="pdp-qty-inc" type="button" aria-label="Aumentar">+</button>
          </div>
        </div>
        <button class="btn-chrome pdp-add-btn" id="pdp-add-btn" type="button" ${product.stock === 0 ? "disabled" : ""}>
          ${product.stock === 0 ? "esgotado" : "adicionar ao carrinho"}
        </button>
      </div>
    </div>

    <div class="pdp-reviews">
      <h3 class="pdp-reviews-title">Avaliações</h3>
      <div id="pdp-reviews-list" class="pdp-reviews-list">${renderReviewsListMarkup(reviews)}</div>

      <form class="review-form" id="review-form">
        <p class="field-label">Deixe sua avaliação</p>
        <div class="rating-picker" id="rating-picker">
          ${[1, 2, 3, 4, 5]
        .map((n) => `<button type="button" class="rating-star" data-value="${n}" aria-label="${n} estrela${n > 1 ? "s" : ""}">★</button>`)
        .join("")}
        </div>
        <input type="text" id="review-author" class="field-input" placeholder="Seu nome" required />
        <textarea id="review-comment" class="field-input review-textarea" placeholder="Conte como foi sua experiência com a peça..." rows="3"></textarea>
        <button type="submit" class="btn-ghost">Enviar avaliação</button>
      </form>
    </div>`;
}
function openProductDetail(id) {
    const product = findProduct(id);
    const reviews = getReviewsForProduct(REVIEWS, id);
    pdpQty = 1;
    pdpSelectedSize = product.sizes && product.sizes.length === 1 ? product.sizes[0] : null;
    const modal = qs("#pdp-modal");
    modal.innerHTML = renderProductDetailMarkup(product, reviews);
    qs("#pdp-overlay").classList.add("is-open");
    modal.classList.add("is-open");
    wireProductDetailEvents(product);
}
function closeProductDetail() {
    qs("#pdp-overlay").classList.remove("is-open");
    qs("#pdp-modal").classList.remove("is-open");
}
function wireProductDetailEvents(product) {
    const modal = qs("#pdp-modal");
    modal.querySelector("#pdp-close")?.addEventListener("click", closeProductDetail);
    modal.querySelectorAll(".pdp-thumb").forEach((btn) => {
        btn.addEventListener("click", () => {
            const src = btn.dataset.src;
            const mainImg = modal.querySelector("#pdp-main-img");
            if (mainImg)
                mainImg.src = src;
            modal.querySelectorAll(".pdp-thumb").forEach((b) => b.classList.remove("is-active"));
            btn.classList.add("is-active");
        });
    });
    const sizeButtons = modal.querySelectorAll(".size-btn");
    if (pdpSelectedSize) {
        sizeButtons.forEach((b) => {
            if (b.dataset.size === pdpSelectedSize)
                b.classList.add("is-active");
        });
    }
    sizeButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            pdpSelectedSize = btn.dataset.size;
            sizeButtons.forEach((b) => b.classList.remove("is-active"));
            btn.classList.add("is-active");
        });
    });
    const qtyValueEl = modal.querySelector("#pdp-qty-value");
    modal.querySelector("#pdp-qty-dec")?.addEventListener("click", () => {
        pdpQty = Math.max(1, pdpQty - 1);
        qtyValueEl.textContent = String(pdpQty);
    });
    modal.querySelector("#pdp-qty-inc")?.addEventListener("click", () => {
        const max = product.stock ?? Infinity;
        pdpQty = Math.min(max, pdpQty + 1);
        qtyValueEl.textContent = String(pdpQty);
    });
    modal.querySelector("#pdp-add-btn")?.addEventListener("click", () => {
        if (product.stock === 0)
            return;
        if (product.sizes && product.sizes.length > 0 && !pdpSelectedSize) {
            toast("escolhe um tamanho antes de adicionar.");
            return;
        }
        cart.add(product.id, pdpQty, pdpSelectedSize ?? undefined);
        renderCart();
        closeProductDetail();
        openCart();
        toast(`${product.name} entrou pro caixão 🖤`);
    });
    const form = modal.querySelector("#review-form");
    let selectedRating = 0;
    const ratingButtons = modal.querySelectorAll(".rating-star");
    ratingButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            selectedRating = Number(btn.dataset.value);
            ratingButtons.forEach((b) => {
                b.classList.toggle("is-active", Number(b.dataset.value) <= selectedRating);
            });
        });
    });
    form?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const authorInput = modal.querySelector("#review-author");
        const commentInput = modal.querySelector("#review-comment");
        if (selectedRating === 0) {
            toast("escolhe uma nota de 1 a 5 estrelas.");
            return;
        }
        if (!authorInput.value.trim()) {
            toast("preenche seu nome antes de enviar.");
            return;
        }
        const review = {
            id: generateReviewId(),
            productId: product.id,
            author: authorInput.value.trim(),
            rating: selectedRating,
            comment: commentInput.value.trim(),
            createdAt: new Date().toISOString(),
        };
        try {
            REVIEWS.push(review);
            await saveReviews(REVIEWS);
        }
        catch (error) {
            REVIEWS = REVIEWS.filter((item) => item.id !== review.id);
            toast(error instanceof Error ? error.message : "Não foi possível enviar a avaliação.");
            return;
        }
        toast("valeu pela avaliação 🖤");
        const updatedReviews = getReviewsForProduct(REVIEWS, product.id);
        const list = modal.querySelector("#pdp-reviews-list");
        if (list)
            list.innerHTML = renderReviewsListMarkup(updatedReviews);
        const summary = modal.querySelector("#pdp-rating-summary");
        if (summary)
            summary.innerHTML = renderRatingSummaryMarkup(updatedReviews);
        form.reset();
        selectedRating = 0;
        ratingButtons.forEach((b) => b.classList.remove("is-active"));
        renderProducts();
        renderReviewsList();
    });
}
function initProductDetailModal() {
    qs("#pdp-overlay").addEventListener("click", closeProductDetail);
    document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape")
            closeProductDetail();
    });
}
/* ---------------------------------------------------------------------- */
/* Feedbacks visuais do admin + avaliações textuais dos visitantes          */
/* ---------------------------------------------------------------------- */
let reviewProductFilter = "todos";
function getAllReviewsSorted() {
    return [...REVIEWS].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
function renderReviewFilterOptions() {
    const select = qs("#reviews-product-filter");
    const currentValue = select.value || reviewProductFilter;
    const options = [`<option value="todos">Todos os produtos</option>`].concat(PRODUCTS.map((p) => `<option value="${p.id}">${p.name}</option>`));
    select.innerHTML = options.join("");
    // mantém o produto selecionado se ele ainda existir no catálogo
    const stillExists = PRODUCTS.some((p) => p.id === currentValue) || currentValue === "todos";
    select.value = stillExists ? currentValue : "todos";
    reviewProductFilter = select.value;
}
function renderFeedbacksList() {
    const list = qs("#feedbacks-list");
    if (FEEDBACKS.length === 0) {
        list.innerHTML = `<p class="feedbacks-empty">os próximos feedbacks da comunidade vão aparecer aqui.</p>`;
        return;
    }
    list.innerHTML = FEEDBACKS.map((feedback) => `
    <article class="feedback-gallery-card">
      <img src="${feedback.imageUrl}" alt="${escapeHtml(feedback.title || "Feedback de cliente")}" loading="lazy" />
      <div class="feedback-gallery-copy">
        ${feedback.title ? `<h3>${escapeHtml(feedback.title)}</h3>` : ""}
        ${feedback.caption ? `<p>${escapeHtml(feedback.caption)}</p>` : ""}
        ${feedback.productName ? `<span>${escapeHtml(feedback.productName)}</span>` : ""}
      </div>
    </article>`).join("");
}
function renderReviewsList() {
    const list = qs("#reviews-list");
    const all = getAllReviewsSorted().filter((r) => reviewProductFilter === "todos" || r.productId === reviewProductFilter);
    if (all.length === 0) {
        const scoped = reviewProductFilter !== "todos" ? " pra esse produto" : "";
        list.innerHTML = `<p class="feedbacks-empty">ainda não tem avaliações${scoped}. volta mais tarde 🖤</p>`;
        return;
    }
    list.innerHTML = all
        .map((r) => {
        const product = getProductById(PRODUCTS, r.productId);
        const productName = product ? product.name : "produto removido do catálogo";
        const thumb = product
            ? productMedia(product, `fb-${r.id}`)
            : iconSvg("choker", `fb-${r.id}`);
        return `
      <article class="feedback-card">
        <div class="feedback-card-product">
          <div class="feedback-thumb">${thumb}</div>
          <div class="feedback-product-info">
            <button type="button" class="feedback-product-link" data-id="${r.productId}" ${product ? "" : "disabled"}>${productName}</button>
            <div class="feedback-card-head">
              ${starsHtml(r.rating)}
              <span class="review-date">${formatReviewDate(r.createdAt)}</span>
            </div>
          </div>
        </div>
        <p class="feedback-author">${r.author}</p>
        ${r.comment ? `<p class="feedback-comment">${r.comment}</p>` : ""}
      </article>`;
    })
        .join("");
    list.querySelectorAll(".feedback-product-link").forEach((btn) => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.id;
            if (getProductById(PRODUCTS, id))
                openProductDetail(id);
        });
    });
}
function initFeedbacksPage() {
    renderReviewFilterOptions();
    renderFeedbacksList();
    renderReviewsList();
    qs("#reviews-product-filter").addEventListener("change", (ev) => {
        reviewProductFilter = ev.target.value;
        renderReviewsList();
    });
}
/* ---------------------------------------------------------------------- */
/* Carrinho: drawer lateral                                                 */
/* ---------------------------------------------------------------------- */
function renderCart() {
    const list = qs("#cart-items");
    const items = cart.getItems();
    if (items.length === 0) {
        list.innerHTML = `<p class="cart-empty">seu caixão tá vazio por enquanto.</p>`;
    }
    else {
        list.innerHTML = items
            .map((item) => {
            const p = findProduct(item.productId);
            const sizeLabel = item.size ? ` · tam. ${item.size}` : "";
            const sizeAttr = item.size ?? "";
            return `
        <div class="cart-item" data-id="${p.id}" data-size="${sizeAttr}">
          <div class="cart-item-art">${productMedia(p, `cart-${p.id}-${sizeAttr || "none"}`)}</div>
          <div class="cart-item-info">
            <p class="cart-item-name">${p.name}${sizeLabel}</p>
            <p class="cart-item-price">${formatBRL(p.price)}</p>
            <div class="qty-control">
              <button class="qty-btn" data-action="dec" data-id="${p.id}" data-size="${sizeAttr}" type="button" aria-label="Diminuir quantidade">−</button>
              <span class="qty-value">${item.qty}</span>
              <button class="qty-btn" data-action="inc" data-id="${p.id}" data-size="${sizeAttr}" type="button" aria-label="Aumentar quantidade">+</button>
            </div>
          </div>
          <button class="cart-item-remove" data-id="${p.id}" data-size="${sizeAttr}" type="button" aria-label="Remover item">✕</button>
        </div>`;
        })
            .join("");
    }
    qs("#cart-total").textContent = formatBRL(cart.totalPrice());
    qs("#cart-count").textContent = String(cart.totalCount());
    qs("#cart-count-badge").style.display =
        cart.totalCount() > 0 ? "flex" : "none";
    list.querySelectorAll(".qty-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.id;
            const size = btn.dataset.size || undefined;
            const action = btn.dataset.action;
            const current = cart.getItems().find((i) => i.productId === id && (i.size ?? undefined) === size);
            if (!current)
                return;
            cart.setQty(id, action === "inc" ? current.qty + 1 : current.qty - 1, size);
            renderCart();
        });
    });
    list.querySelectorAll(".cart-item-remove").forEach((btn) => {
        btn.addEventListener("click", () => {
            cart.remove(btn.dataset.id, btn.dataset.size || undefined);
            renderCart();
        });
    });
}
function openCart() {
    qs("#cart-drawer").classList.add("is-open");
    qs("#cart-overlay").classList.add("is-open");
}
function closeCart() {
    qs("#cart-drawer").classList.remove("is-open");
    qs("#cart-overlay").classList.remove("is-open");
}
function openCheckout() {
    if (cart.totalCount() === 0) {
        toast("adicione algo antes de finalizar.");
        return;
    }
    closeCart();
    qs("#checkout-total").textContent = formatBRL(cart.totalPrice());
    qs("#checkout-overlay").classList.add("is-open");
    qs("#checkout-modal").classList.add("is-open");
    qs("#checkout-form").hidden = false;
    qs("#checkout-success").hidden = true;
    qs("#checkout-name").focus();
}
function closeCheckout() {
    qs("#checkout-overlay").classList.remove("is-open");
    qs("#checkout-modal").classList.remove("is-open");
}
function showCheckoutSuccess(url) {
    qs("#checkout-form").hidden = true;
    const success = qs("#checkout-success");
    qs("#checkout-whatsapp-link").href = url;
    success.hidden = false;
}
function initCheckout() {
    qs("#checkout-close").addEventListener("click", closeCheckout);
    qs("#checkout-overlay").addEventListener("click", closeCheckout);
    qs("#checkout-form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const name = qs("#checkout-name").value.trim();
        const email = qs("#checkout-email").value.trim();
        const submit = qs("#checkout-submit");
        if (!name || !email)
            return;
        // Abrir a janela dentro do gesto do usuário evita bloqueio de pop-up no celular.
        const whatsappWindow = window.open("about:blank", "_blank");
        submit.disabled = true;
        submit.textContent = "Criando pedido...";
        try {
            const response = await fetch("/api/orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ customerName: name, customerEmail: email, items: cart.getItems() }),
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok || !body.whatsappUrl)
                throw new Error(body.error || "Não foi possível criar o pedido.");
            cart.clear();
            renderCart();
            toast(`pedido #${body.id} criado. abrindo WhatsApp...`);
            if (whatsappWindow) {
                whatsappWindow.location.replace(body.whatsappUrl);
                closeCheckout();
            }
            else {
                showCheckoutSuccess(body.whatsappUrl);
            }
        }
        catch (error) {
            whatsappWindow?.close();
            toast(error instanceof Error ? error.message : "Não foi possível criar o pedido.");
        }
        finally {
            submit.disabled = false;
            submit.textContent = "Ir para o WhatsApp";
        }
    });
}
function initCartDrawer() {
    qs("#cart-toggle").addEventListener("click", openCart);
    qs("#cart-close").addEventListener("click", closeCart);
    qs("#cart-overlay").addEventListener("click", closeCart);
    qs("#checkout-btn").addEventListener("click", openCheckout);
}
/* ---------------------------------------------------------------------- */
/* Menu mobile                                                              */
/* ---------------------------------------------------------------------- */
function initMobileMenu() {
    const toggle = qs("#menu-toggle");
    const nav = qs("#site-nav");
    toggle.addEventListener("click", () => {
        const isOpen = nav.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", String(isOpen));
    });
    nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
    }));
}
/* ---------------------------------------------------------------------- */
/* Sobre — permanece oculto até ser solicitado                              */
/* ---------------------------------------------------------------------- */
function initAboutSection() {
    const section = qs("#manifesto");
    const links = document.querySelectorAll('a[href="#manifesto"]');
    links.forEach((link) => link.addEventListener("click", (ev) => {
        ev.preventDefault();
        section.hidden = false;
        links.forEach((item) => item.setAttribute("aria-expanded", "true"));
        requestAnimationFrame(() => section.scrollIntoView({ behavior: "smooth", block: "start" }));
    }));
}
/* ---------------------------------------------------------------------- */
/* Ano no rodapé                                                            */
/* ---------------------------------------------------------------------- */
function initFooterYear() {
    qs("#footer-year").textContent = String(new Date().getFullYear());
}
/* ---------------------------------------------------------------------- */
/* Boot                                                                     */
/* ---------------------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
    try {
        PRODUCTS = await loadProducts();
        REVIEWS = await loadReviews();
        FEEDBACKS = await loadShowcaseFeedbacks();
    }
    catch (error) {
        toast(error instanceof Error ? error.message : "Não foi possível carregar o catálogo.");
    }
    renderProducts();
    renderCart();
    initFilters();
    initCartDrawer();
    initCheckout();
    initMobileMenu();
    initAboutSection();
    initFooterYear();
    initProductDetailModal();
    initFeedbacksPage();
});
