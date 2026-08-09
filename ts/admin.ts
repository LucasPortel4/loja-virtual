/* ==========================================================================
   After Heaven Clothes — admin.ts
   Painel para o lojista cadastrar produtos, mexer em preço/estoque/tamanho
   de texto e tirar peças de linha. Depende de store.ts (carregue store.js
   antes).

   A autenticação é feita pela API com cookie httpOnly; nenhuma senha ou token
   administrativo é armazenado ou comparado no navegador.
   ========================================================================== */

let adminProducts: Product[] = [];
let adminFeedbacks: ShowcaseFeedback[] = [];
let editingId: string | null = null;
/** URLs das fotos já enviadas ao bucket; a primeira é a capa. */
let currentImages: string[] = [];
let feedbackImageUrl: string | null = null;

/* ---------------------------------------------------------------------- */
/* Autenticação (demo, client-side)                                        */
/* ---------------------------------------------------------------------- */

async function isAuthenticated(): Promise<boolean> {
  const response = await fetch("/api/session", { credentials: "same-origin" });
  return response.ok;
}

function showDashboard(): void {
  qs<HTMLElement>("#admin-login").style.display = "none";
  qs<HTMLElement>("#admin-dashboard").style.display = "block";
  renderTable();
  renderStats();
  renderAdminFeedbacks();
}

function showLogin(message?: string): void {
  qs<HTMLElement>("#admin-login").style.display = "flex";
  qs<HTMLElement>("#admin-dashboard").style.display = "none";
  const error = qs<HTMLElement>("#login-error");
  error.textContent = message ?? "";
}

async function loadAdminData(): Promise<void> {
  adminProducts = await loadProducts();
  try {
    adminFeedbacks = await loadShowcaseFeedbacks();
  } catch {
    // Keep the product manager usable until the feedback migration is run.
    adminFeedbacks = [];
    toast("Execute a migração de feedbacks no Supabase para ativar essa galeria.");
  }
}

function initLogin(): void {
  const form = qs<HTMLFormElement>("#login-form");
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const input = qs<HTMLInputElement>("#login-password");
    const response = await fetch("/api/login", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: input.value }),
    });
    if (response.ok) {
      input.value = "";
      try {
        await loadAdminData();
        showDashboard();
      } catch (error) {
        showLogin(error instanceof Error ? error.message : "Não foi possível carregar o catálogo.");
      }
    } else {
      const body = await response.json().catch(() => ({}));
      showLogin(body.error || "não foi possível entrar.");
    }
  });
}

function initLogout(): void {
  qs<HTMLButtonElement>("#logout-btn").addEventListener("click", async () => {
    await fetch("/api/logout", { method: "POST", credentials: "same-origin" });
    showLogin();
  });
}

/* ---------------------------------------------------------------------- */
/* Estatísticas rápidas                                                     */
/* ---------------------------------------------------------------------- */

function renderStats(): void {
  qs<HTMLElement>("#stat-count").textContent = String(adminProducts.length);

  const avg =
    adminProducts.length > 0
      ? adminProducts.reduce((sum, p) => sum + p.price, 0) / adminProducts.length
      : 0;
  qs<HTMLElement>("#stat-avg").textContent = formatBRL(Math.round(avg));

  const counts: Record<string, number> = {};
  adminProducts.forEach((p) => {
    counts[p.category] = (counts[p.category] ?? 0) + 1;
  });
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  qs<HTMLElement>("#stat-top-category").textContent = top
    ? CATEGORY_LABELS[top[0] as Category]
    : "—";

  const outOfStock = adminProducts.filter((p) => p.stock === 0).length;
  qs<HTMLElement>("#stat-out").textContent = String(outOfStock);
}

/* ---------------------------------------------------------------------- */
/* Tabela de produtos                                                       */
/* ---------------------------------------------------------------------- */

let tableSearch = "";
let tableCategory: Category | "todos" = "todos";

function getFilteredProducts(): Product[] {
  return adminProducts.filter((p) => {
    const matchesCategory = tableCategory === "todos" || p.category === tableCategory;
    const matchesSearch = p.name.toLowerCase().includes(tableSearch.toLowerCase());
    return matchesCategory && matchesSearch;
  });
}

function stockCellMarkup(product: Product): string {
  if (product.stock === undefined) return `<span class="table-dim">—</span>`;
  if (product.stock === 0) return `<span class="stock-pill stock-pill--out">esgotado</span>`;
  if (product.stock <= 5) return `<span class="stock-pill stock-pill--low">${product.stock}</span>`;
  return `<span class="stock-pill">${product.stock}</span>`;
}

function renderTable(): void {
  const tbody = qs<HTMLElement>("#admin-table-body");
  const rows = getFilteredProducts();

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">nenhuma peça encontrada.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((p) => {
      const badge = p.badge
        ? `<span class="badge badge--${p.badge === "novo" ? "novo" : "final"}">${p.badge}</span>`
        : `<span class="table-dim">—</span>`;
      const sizesChips =
        p.sizes && p.sizes.length > 0
          ? `<div class="size-chips">${p.sizes.map((s) => `<span class="size-chip">${s}</span>`).join("")}</div>`
          : "";
      return `
      <tr data-id="${p.id}">
        <td><div class="table-icon">${productMedia(p, `admin-${p.id}`)}</div></td>
        <td>
          <p class="table-name">${p.name}</p>
          <p class="table-tagline">${escapeHtml(p.tagline)}</p>
          ${sizesChips}
        </td>
        <td>${CATEGORY_LABELS[p.category]}</td>
        <td class="table-price">${formatBRL(p.price)}</td>
        <td>${stockCellMarkup(p)}</td>
        <td>${badge}</td>
        <td>
          <div class="table-actions">
            <button class="btn-ghost btn-small" data-action="edit" data-id="${p.id}" type="button">editar</button>
            <button class="btn-danger btn-small" data-action="delete" data-id="${p.id}" type="button">excluir</button>
          </div>
        </td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll<HTMLButtonElement>('[data-action="edit"]').forEach((btn) => {
    btn.addEventListener("click", () => openProductForm(btn.dataset.id!));
  });
  tbody.querySelectorAll<HTMLButtonElement>('[data-action="delete"]').forEach((btn) => {
    btn.addEventListener("click", () => deleteProduct(btn.dataset.id!));
  });
}

function initTableFilters(): void {
  const search = qs<HTMLInputElement>("#table-search");
  search.addEventListener("input", () => {
    tableSearch = search.value;
    renderTable();
  });

  const categorySelect = qs<HTMLSelectElement>("#table-category-filter");
  categorySelect.addEventListener("change", () => {
    tableCategory = categorySelect.value as Category | "todos";
    renderTable();
  });
}

/* ---------------------------------------------------------------------- */
/* Upload de fotos do produto (múltiplas, com preview e remoção)           */
/* ---------------------------------------------------------------------- */

const MAX_IMAGES = 6;

function updateImagesPreview(): void {
  const wrap = qs<HTMLElement>("#images-preview-wrap");

  if (currentImages.length === 0) {
    wrap.innerHTML = `<p class="images-empty">nenhuma foto — a peça usa o ícone</p>`;
    return;
  }

  wrap.innerHTML = currentImages
    .map(
      (src, i) => `
    <div class="image-thumb${i === 0 ? " image-thumb--cover" : ""}">
      <img src="${src}" alt="" />
      ${i === 0 ? `<span class="image-thumb-tag">capa</span>` : ""}
      <button type="button" class="image-thumb-remove" data-index="${i}" aria-label="Remover foto">✕</button>
    </div>`
    )
    .join("");

  wrap.querySelectorAll<HTMLButtonElement>(".image-thumb-remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.index);
      currentImages.splice(idx, 1);
      updateImagesPreview();
    });
  });
}

async function handleImageFiles(files: FileList): Promise<void> {
  const remaining = MAX_IMAGES - currentImages.length;
  if (remaining <= 0) {
    toast(`máximo de ${MAX_IMAGES} fotos por peça.`);
    return;
  }

  const list = Array.from(files).slice(0, remaining);
  for (const file of list) {
    try {
      if (!file.type.startsWith("image/")) throw new Error("not-image");
      currentImages.push(await uploadProductImage(file));
    } catch (error) {
      toast(error instanceof Error && error.message !== "not-image" ? error.message : "uma das imagens não pôde ser enviada.");
    }
  }
  updateImagesPreview();
}

function initImageUpload(): void {
  const input = qs<HTMLInputElement>("#field-images");
  input.addEventListener("change", () => {
    if (input.files && input.files.length > 0) {
      void handleImageFiles(input.files);
    }
    input.value = "";
  });
}

/* ---------------------------------------------------------------------- */
/* Feedbacks visuais (publicados somente pelo admin)                     */
/* ---------------------------------------------------------------------- */

function renderFeedbackProductOptions(): void {
  const select = qs<HTMLSelectElement>("#feedback-product");
  select.innerHTML = [
    `<option value="">Sem produto específico</option>`,
    ...adminProducts.map((product) =>
      `<option value="${escapeHtml(product.id)}">${escapeHtml(product.name)}</option>`
    ),
  ].join("");
}

function updateFeedbackImagePreview(): void {
  const preview = qs<HTMLElement>("#feedback-image-preview");
  if (!feedbackImageUrl) {
    preview.innerHTML = `<p class="images-empty">nenhuma imagem enviada</p>`;
    return;
  }

  preview.innerHTML = `
    <img src="${feedbackImageUrl}" alt="Prévia do feedback" />
    <button type="button" class="image-thumb-remove" id="feedback-image-remove" aria-label="Remover imagem">×</button>`;
  qs<HTMLButtonElement>("#feedback-image-remove").addEventListener("click", () => {
    feedbackImageUrl = null;
    updateFeedbackImagePreview();
  });
}

function renderAdminFeedbacks(): void {
  const list = qs<HTMLElement>("#admin-feedbacks-list");
  if (adminFeedbacks.length === 0) {
    list.innerHTML = `<p class="feedbacks-empty">nenhum feedback visual publicado ainda.</p>`;
    return;
  }

  list.innerHTML = adminFeedbacks.map((feedback) => {
    const product = feedback.productName || (feedback.productId
      ? getProductById(adminProducts, feedback.productId)?.name
      : "");
    return `
      <article class="admin-feedback-card">
        <img src="${feedback.imageUrl}" alt="${escapeHtml(feedback.title || "Feedback de cliente")}" loading="lazy" />
        <div class="admin-feedback-card-copy">
          ${feedback.title ? `<h3>${escapeHtml(feedback.title)}</h3>` : ""}
          ${feedback.caption ? `<p>${escapeHtml(feedback.caption)}</p>` : ""}
          ${product ? `<span>${escapeHtml(product)}</span>` : ""}
          <button class="btn-danger btn-small" type="button" data-feedback-id="${feedback.id}">remover</button>
        </div>
      </article>`;
  }).join("");

  list.querySelectorAll<HTMLButtonElement>("[data-feedback-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.feedbackId;
      if (id) void deleteAdminFeedback(id);
    });
  });
}

function openFeedbackForm(): void {
  feedbackImageUrl = null;
  qs<HTMLFormElement>("#feedback-form").reset();
  renderFeedbackProductOptions();
  updateFeedbackImagePreview();
  qs<HTMLElement>("#feedback-modal-overlay").classList.add("is-open");
  qs<HTMLElement>("#feedback-modal").classList.add("is-open");
  qs<HTMLInputElement>("#feedback-title").focus();
}

function closeFeedbackForm(): void {
  qs<HTMLElement>("#feedback-modal-overlay").classList.remove("is-open");
  qs<HTMLElement>("#feedback-modal").classList.remove("is-open");
  feedbackImageUrl = null;
}

async function handleFeedbackImage(file: File): Promise<void> {
  if (!file.type.startsWith("image/")) {
    toast("escolha um arquivo de imagem.");
    return;
  }

  const submit = qs<HTMLButtonElement>("#feedback-form-submit");
  submit.disabled = true;
  submit.textContent = "Enviando imagem...";
  try {
    feedbackImageUrl = await uploadProductImage(file);
    updateFeedbackImagePreview();
  } catch (error) {
    toast(error instanceof Error ? error.message : "a imagem não pôde ser enviada.");
  } finally {
    submit.disabled = false;
    submit.textContent = "Publicar feedback";
  }
}

async function handleFeedbackSubmit(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  if (!feedbackImageUrl) {
    toast("envie uma imagem antes de publicar o feedback.");
    return;
  }

  const submit = qs<HTMLButtonElement>("#feedback-form-submit");
  submit.disabled = true;
  try {
    await createShowcaseFeedback({
      title: qs<HTMLInputElement>("#feedback-title").value.trim(),
      caption: qs<HTMLTextAreaElement>("#feedback-caption").value.trim(),
      imageUrl: feedbackImageUrl,
      productId: qs<HTMLSelectElement>("#feedback-product").value || undefined,
    });
    adminFeedbacks = await loadShowcaseFeedbacks();
    closeFeedbackForm();
    renderAdminFeedbacks();
    toast("feedback publicado na loja.");
  } catch (error) {
    toast(error instanceof Error ? error.message : "não foi possível publicar o feedback.");
  } finally {
    submit.disabled = false;
  }
}

async function deleteAdminFeedback(id: string): Promise<void> {
  const feedback = adminFeedbacks.find((item) => item.id === id);
  if (!feedback) return;
  if (!window.confirm("Remover este feedback da loja?")) return;

  try {
    await deleteShowcaseFeedback(id);
    adminFeedbacks = adminFeedbacks.filter((item) => item.id !== id);
    renderAdminFeedbacks();
    toast("feedback removido da loja.");
  } catch (error) {
    toast(error instanceof Error ? error.message : "não foi possível remover o feedback.");
  }
}

function initFeedbackManager(): void {
  qs<HTMLButtonElement>("#new-feedback-btn").addEventListener("click", openFeedbackForm);
  qs<HTMLButtonElement>("#feedback-form-cancel").addEventListener("click", closeFeedbackForm);
  qs<HTMLElement>("#feedback-modal-overlay").addEventListener("click", closeFeedbackForm);
  qs<HTMLFormElement>("#feedback-form").addEventListener("submit", handleFeedbackSubmit);

  const input = qs<HTMLInputElement>("#feedback-image");
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file) void handleFeedbackImage(file);
    input.value = "";
  });
}

/* ---------------------------------------------------------------------- */
/* Formulário (modal) de criação/edição                                    */
/* ---------------------------------------------------------------------- */

function openProductForm(id: string | null): void {
  editingId = id;
  const form = qs<HTMLFormElement>("#product-form");
  form.reset();

  const title = qs<HTMLElement>("#product-form-title");
  const submitBtn = qs<HTMLButtonElement>("#product-form-submit");

  if (id) {
    const product = getProductById(adminProducts, id);
    if (!product) return;
    title.textContent = "Editar peça";
    submitBtn.textContent = "Salvar alterações";
    qs<HTMLInputElement>("#field-name").value = product.name;
    qs<HTMLSelectElement>("#field-category").value = product.category;
    qs<HTMLInputElement>("#field-price").value = (product.price / 100).toFixed(2);
    qs<HTMLTextAreaElement>("#field-tagline").value = product.tagline;
    qs<HTMLInputElement>("#field-stock").value = product.stock !== undefined ? String(product.stock) : "";
    qs<HTMLInputElement>("#field-sizes").value = product.sizes ? product.sizes.join(", ") : "";
    qs<HTMLSelectElement>("#field-icon").value = product.icon;
    qs<HTMLSelectElement>("#field-badge").value = product.badge ?? "";
    currentImages = product.images ? [...product.images] : [];
  } else {
    title.textContent = "Nova peça";
    submitBtn.textContent = "Adicionar ao catálogo";
    currentImages = [];
  }

  updateImagesPreview();
  qs<HTMLElement>("#product-modal-overlay").classList.add("is-open");
  qs<HTMLElement>("#product-modal").classList.add("is-open");
  qs<HTMLInputElement>("#field-name").focus();
}

function closeProductForm(): void {
  qs<HTMLElement>("#product-modal-overlay").classList.remove("is-open");
  qs<HTMLElement>("#product-modal").classList.remove("is-open");
  editingId = null;
}

async function handleFormSubmit(ev: SubmitEvent): Promise<void> {
  ev.preventDefault();

  const name = qs<HTMLInputElement>("#field-name").value.trim();
  const category = qs<HTMLSelectElement>("#field-category").value as Category;
  const priceInput = qs<HTMLInputElement>("#field-price").value.replace(",", ".");
  const priceReais = parseFloat(priceInput);
  const tagline = qs<HTMLTextAreaElement>("#field-tagline").value.trim();
  const icon = qs<HTMLSelectElement>("#field-icon").value as IconKey;
  const badgeValue = qs<HTMLSelectElement>("#field-badge").value as "" | "novo" | "última-leva";

  const stockRaw = qs<HTMLInputElement>("#field-stock").value.trim();
  const stock = stockRaw === "" ? undefined : Math.max(0, parseInt(stockRaw, 10) || 0);

  const sizesRaw = qs<HTMLInputElement>("#field-sizes").value.trim();
  const sizes = sizesRaw
    ? sizesRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  const images = currentImages.length > 0 ? [...currentImages] : undefined;

  if (!name || Number.isNaN(priceReais) || priceReais <= 0) {
    toast("preenche o nome e um preço válido antes de salvar.");
    return;
  }

  const price = Math.round(priceReais * 100);

  if (editingId) {
    const product = getProductById(adminProducts, editingId);
    if (product) {
      product.name = name;
      product.category = category;
      product.price = price;
      product.tagline = tagline;
      product.icon = icon;
      product.badge = badgeValue || undefined;
      product.stock = stock;
      product.sizes = sizes;
      product.images = images;
    }
  } else {
    const newProduct: Product = {
      id: generateProductId(adminProducts),
      name,
      category,
      price,
      tagline,
      icon,
      badge: badgeValue || undefined,
      stock,
      sizes,
      images,
    };
    adminProducts.push(newProduct);
  }

  try {
    await saveProducts(adminProducts);
  } catch (error) {
    adminProducts = await loadProducts().catch(() => adminProducts);
    toast(error instanceof Error ? error.message : "Não foi possível salvar a peça.");
    return;
  }
  toast(editingId ? `${name} foi atualizada.` : `${name} entrou pro catálogo.`);
  closeProductForm();
  renderTable();
  renderStats();
}

async function deleteProduct(id: string): Promise<void> {
  const product = getProductById(adminProducts, id);
  if (!product) return;
  const confirmed = window.confirm(`Excluir "${product.name}" do catálogo?`);
  if (!confirmed) return;

  adminProducts = adminProducts.filter((p) => p.id !== id);
  try { await saveProducts(adminProducts); } catch (error) { adminProducts = await loadProducts().catch(() => adminProducts); toast(error instanceof Error ? error.message : "Não foi possível excluir a peça."); return; }
  renderTable();
  renderStats();
  toast(`${product.name} foi removida.`);
}

function initProductForm(): void {
  qs<HTMLButtonElement>("#new-product-btn").addEventListener("click", () => openProductForm(null));
  qs<HTMLButtonElement>("#product-form-cancel").addEventListener("click", closeProductForm);
  qs<HTMLElement>("#product-modal-overlay").addEventListener("click", closeProductForm);
  qs<HTMLFormElement>("#product-form").addEventListener("submit", handleFormSubmit);
}

/* ---------------------------------------------------------------------- */
/* Restaurar catálogo padrão                                                */
/* ---------------------------------------------------------------------- */

function initResetButton(): void {
  qs<HTMLButtonElement>("#reset-catalog-btn").addEventListener("click", async () => {
    const confirmed = window.confirm(
      "Isso substitui TODO o catálogo atual pelos 8 produtos padrão. Continuar?"
    );
    if (!confirmed) return;
    adminProducts = deepClone(DEFAULT_PRODUCTS);
    try { await saveProducts(adminProducts); } catch (error) { toast(error instanceof Error ? error.message : "Não foi possível restaurar o catálogo."); return; }
    renderTable();
    renderStats();
    toast("catálogo restaurado ao padrão.");
  });
}

/* ---------------------------------------------------------------------- */
/* Boot                                                                     */
/* ---------------------------------------------------------------------- */

document.addEventListener("DOMContentLoaded", async () => {
  initLogin();
  initLogout();
  initTableFilters();
  initProductForm();
  initImageUpload();
  initFeedbackManager();
  initResetButton();

  if (await isAuthenticated()) {
    try { await loadAdminData(); showDashboard(); } catch (error) { showLogin(error instanceof Error ? error.message : "Não foi possível carregar o catálogo."); }
  } else {
    showLogin();
  }
});
