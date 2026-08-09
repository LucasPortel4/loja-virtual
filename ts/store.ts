/* ==========================================================================
   After Heaven Clothes — store.ts
   Camada de dados compartilhada entre a loja (main.ts) e o painel
   administrativo (admin.ts). Catálogo e avaliações são carregados da API
   Vercel; o carrinho continua sendo responsabilidade do navegador.
   ========================================================================== */

type Category = "acessorios" | "roupas" | "calcados";

const CATEGORY_LABELS: Record<Category, string> = {
  acessorios: "Acessórios",
  roupas: "Roupas",
  calcados: "Calçados",
};

type IconKey =
  | "choker"
  | "glasses"
  | "boot"
  | "tee"
  | "ring"
  | "bag"
  | "heart"
  | "chain";

interface Product {
  id: string;
  name: string;
  category: Category;
  price: number; // em centavos, pra evitar erro de ponto flutuante
  tagline: string;
  icon: IconKey;
  badge?: "novo" | "última-leva";
  /** Fotos reais do produto, como data URLs (base64). A primeira é a capa. */
  images?: string[];
  /** Quantidade em estoque. undefined = estoque não controlado. */
  stock?: number;
  /** Tamanhos disponíveis, ex: ["P","M","G"] ou ["36","37","38"]. */
  sizes?: string[];
}

interface Review {
  id: string;
  productId: string;
  author: string;
  rating: number; // 1 a 5
  comment: string;
  createdAt: string; // ISO date
}

/** Imagem/relato publicado manualmente pelo painel administrativo. */
interface ShowcaseFeedback {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  productId?: string;
  productName?: string;
  createdAt: string;
}

/** Escapes text before it is inserted into an HTML template. */
function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

const DEFAULT_PRODUCTS: Product[] = [
  {
    id: "p01",
    name: "Choker Meia-Noite",
    category: "acessorios",
    price: 8990,
    tagline: "Corrente cromada + pingente de cruz",
    icon: "choker",
    badge: "novo",
    stock: 24,
    sizes: ["Único"],
  },
  {
    id: "p02",
    name: "Óculos Holográfico 2K",
    category: "acessorios",
    price: 12990,
    tagline: "Lente arco-íris, armação cromada",
    icon: "glasses",
    stock: 15,
    sizes: ["Único"],
  },
  {
    id: "p03",
    name: "Bota Plataforma Necro",
    category: "calcados",
    price: 34990,
    tagline: "Solado 8cm, fivelas em metal envelhecido",
    icon: "boot",
    badge: "última-leva",
    stock: 6,
    sizes: ["35", "36", "37", "38", "39", "40"],
  },
  {
    id: "p04",
    name: "Baby Tee Anjo Caído",
    category: "roupas",
    price: 7990,
    tagline: "Estampa gótica desbotada, corte cropped",
    icon: "tee",
    stock: 30,
    sizes: ["P", "M", "G", "GG"],
  },
  {
    id: "p05",
    name: "Anel Cruz Cromada",
    category: "acessorios",
    price: 5990,
    tagline: "Banho de ródio, ajustável",
    icon: "ring",
    stock: 40,
    sizes: ["Único"],
  },
  {
    id: "p06",
    name: "Bolsa Holográfica Zumbi",
    category: "acessorios",
    price: 14990,
    tagline: "Efeito iridescente, alça de corrente",
    icon: "bag",
    badge: "novo",
    stock: 12,
    sizes: ["Único"],
  },
  {
    id: "p07",
    name: "Colar Coração Partido",
    category: "acessorios",
    price: 6990,
    tagline: "Duas metades, dois pescoços",
    icon: "heart",
    stock: 20,
    sizes: ["Único"],
  },
  {
    id: "p08",
    name: "Correntinha Tribal Chrome",
    category: "roupas",
    price: 9990,
    tagline: "Cinto-corrente, tamanho único",
    icon: "chain",
    stock: 0,
    sizes: ["Único"],
  },
];

const DEFAULT_REVIEWS: Review[] = [
  {
    id: "r01",
    productId: "p01",
    author: "Mari V.",
    rating: 5,
    comment: "Chegou rápido e é ainda mais bonito pessoalmente.",
    createdAt: "2026-06-02T12:00:00.000Z",
  },
  {
    id: "r02",
    productId: "p01",
    author: "Duda",
    rating: 4,
    comment: "Lindo, só achei o fecho meio delicado.",
    createdAt: "2026-06-15T12:00:00.000Z",
  },
  {
    id: "r03",
    productId: "p03",
    author: "Isa Costa",
    rating: 5,
    comment: "Melhor bota que já comprei, super confortável mesmo com plataforma alta.",
    createdAt: "2026-05-20T12:00:00.000Z",
  },
  {
    id: "r04",
    productId: "p04",
    author: "Pri",
    rating: 5,
    comment: "Caimento perfeito, comprei no M e ficou exatamente como na foto.",
    createdAt: "2026-07-01T12:00:00.000Z",
  },
];

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin", ...options });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || "Não foi possível comunicar com o servidor.");
  }
  return response.status === 204 ? (undefined as T) : (response.json() as Promise<T>);
}

/** Lê o catálogo da API. */
async function loadProducts(): Promise<Product[]> {
  return api<Product[]>("/api/products");
}

/** Mantém a assinatura de lote antiga, sincronizando-a pelas rotas CRUD. */
async function saveProducts(products: Product[]): Promise<void> {
  const saved = await loadProducts();
  const desired = new Map(products.map((product) => [product.id, product]));
  await Promise.all(saved.filter((product) => !desired.has(product.id)).map((product) =>
    api<void>(`/api/products/${encodeURIComponent(product.id)}`, { method: "DELETE" })
  ));
  await Promise.all(products.map((product) => api<Product>(
    saved.some((savedProduct) => savedProduct.id === product.id)
      ? `/api/products/${encodeURIComponent(product.id)}` : "/api/products",
    { method: saved.some((savedProduct) => savedProduct.id === product.id) ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(product) }
  )));
}

function getProductById(products: Product[], id: string): Product | undefined {
  return products.find((p) => p.id === id);
}

/** Gera o próximo id livre no formato p01, p02... */
function generateProductId(existing: Product[]): string {
  let n = existing.length + 1;
  let id = `p${String(n).padStart(2, "0")}`;
  while (existing.some((p) => p.id === id)) {
    n += 1;
    id = `p${String(n).padStart(2, "0")}`;
  }
  return id;
}

/* ---------------------------------------------------------------------- */
/* Avaliações                                                               */
/* ---------------------------------------------------------------------- */

async function loadReviews(): Promise<Review[]> {
  const products = await loadProducts();
  const groups = await Promise.all(products.map((product) =>
    api<Review[]>(`/api/products/${encodeURIComponent(product.id)}/reviews`)
  ));
  return groups.flat();
}

async function saveReviews(reviews: Review[]): Promise<void> {
  const existing = await loadReviews();
  const existingIds = new Set(existing.map((review) => review.id));
  await Promise.all(reviews.filter((review) => !existingIds.has(review.id)).map((review) =>
    api<Review>(`/api/products/${encodeURIComponent(review.productId)}/reviews`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(review),
    })
  ));
}

async function loadShowcaseFeedbacks(): Promise<ShowcaseFeedback[]> {
  return api<ShowcaseFeedback[]>("/api/feedbacks");
}

async function createShowcaseFeedback(feedback: Omit<ShowcaseFeedback, "id" | "createdAt" | "productName">): Promise<ShowcaseFeedback> {
  return api<ShowcaseFeedback>("/api/feedbacks", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(feedback),
  });
}

async function deleteShowcaseFeedback(id: string): Promise<void> {
  return api<void>(`/api/feedbacks/${encodeURIComponent(String(id))}`, { method: "DELETE" });
}

async function uploadProductImage(file: File): Promise<string> {
  const response = await fetch("/api/upload", {
    method: "POST", credentials: "same-origin",
    headers: { "Content-Type": file.type, "X-File-Name": file.name }, body: file,
  });
  if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.error || "Falha no upload"); }
  return (await response.json() as { url: string }).url;
}

function getReviewsForProduct(reviews: Review[], productId: string): Review[] {
  return reviews
    .filter((r) => r.productId === productId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function averageRating(reviews: Review[]): { avg: number; count: number } {
  if (reviews.length === 0) return { avg: 0, count: 0 };
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  return { avg: sum / reviews.length, count: reviews.length };
}

function generateReviewId(): string {
  return `r${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

/** Gera os 5 ícones de estrela (cheia/vazia) para exibir uma nota. */
function starsHtml(rating: number): string {
  const rounded = Math.round(rating);
  let out = `<span class="stars" aria-label="${rounded} de 5 estrelas">`;
  for (let i = 1; i <= 5; i++) {
    out += `<span class="star${i <= rounded ? " star--filled" : ""}">★</span>`;
  }
  out += "</span>";
  return out;
}

function formatReviewDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return iso;
  }
}

/* ---------------------------------------------------------------------- */
/* Ícones (SVG inline, estilo sticker linear)                              */
/* ---------------------------------------------------------------------- */

function iconSvg(key: IconKey, uid: string): string {
  const gid = `grad-${uid}`;
  const defs = `
    <defs>
      <linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f1f1fa"/>
        <stop offset="45%" stop-color="#b5b7cf"/>
        <stop offset="55%" stop-color="#ffffff"/>
        <stop offset="100%" stop-color="#f1f1fa"/>
      </linearGradient>
    </defs>`;

  const paths: Record<IconKey, string> = {
    choker: `<path d="M20 40 Q50 68 80 40" fill="none" stroke="url(#${gid})" stroke-width="4" stroke-linecap="round"/>
      <circle cx="50" cy="58" r="6" fill="none" stroke="url(#${gid})" stroke-width="3.5"/>
      <path d="M50 62 v9 M45.5 71 h9" stroke="url(#${gid})" stroke-width="3.5" stroke-linecap="round"/>`,
    glasses: `<circle cx="32" cy="48" r="16" fill="none" stroke="url(#${gid})" stroke-width="4"/>
      <circle cx="68" cy="48" r="16" fill="none" stroke="url(#${gid})" stroke-width="4"/>
      <path d="M48 46 h4 M16 46 l-6 -4 M84 46 l6 -4" fill="none" stroke="url(#${gid})" stroke-width="4" stroke-linecap="round"/>`,
    boot: `<path d="M36 18 v34 l-18 14 q-4 3 -4 8 v4 h52 v-10 l-14 -10 v-40 z" fill="none" stroke="url(#${gid})" stroke-width="4" stroke-linejoin="round"/>
      <path d="M36 30 h16 M36 40 h16" stroke="url(#${gid})" stroke-width="3"/>`,
    tee: `<path d="M30 20 L14 32 l10 12 l6 -6 v40 h40 v-40 l6 6 l10 -12 l-16 -12 q-6 8 -20 8 t-20 -8 z" fill="none" stroke="url(#${gid})" stroke-width="4" stroke-linejoin="round"/>`,
    ring: `<circle cx="50" cy="58" r="16" fill="none" stroke="url(#${gid})" stroke-width="4"/>
      <path d="M40 44 l10 -22 l10 22" fill="none" stroke="url(#${gid})" stroke-width="4" stroke-linejoin="round"/>`,
    bag: `<path d="M24 38 h52 l-5 42 h-42 z" fill="none" stroke="url(#${gid})" stroke-width="4" stroke-linejoin="round"/>
      <path d="M36 38 v-8 q0 -10 14 -10 t14 10 v8" fill="none" stroke="url(#${gid})" stroke-width="4"/>`,
    heart: `<path d="M50 76 C20 54 22 30 40 28 q10 -1 10 12 q0 -13 10 -12 c18 2 20 26 -10 48 z" fill="none" stroke="url(#${gid})" stroke-width="4" stroke-linejoin="round"/>
      <path d="M50 76 V40" stroke="url(#${gid})" stroke-width="3" stroke-dasharray="4 4"/>`,
    chain: `<circle cx="30" cy="30" r="10" fill="none" stroke="url(#${gid})" stroke-width="4"/>
      <circle cx="50" cy="46" r="10" fill="none" stroke="url(#${gid})" stroke-width="4"/>
      <circle cx="70" cy="62" r="10" fill="none" stroke="url(#${gid})" stroke-width="4"/>
      <circle cx="42" cy="80" r="10" fill="none" stroke="url(#${gid})" stroke-width="4"/>`,
  };

  return `<svg class="product-icon" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${defs}${paths[key]}</svg>`;
}

/**
 * Retorna a foto de capa do produto (se cadastrada no admin) ou, na
 * ausência dela, o ícone de linha correspondente à categoria/tipo da peça.
 * Usado em qualquer lugar pequeno: card da vitrine, item do carrinho,
 * linha da tabela do admin.
 */
function productMedia(product: Product, uid: string): string {
  if (product.images && product.images.length > 0) {
    return `<img src="${product.images[0]}" alt="${product.name}" class="product-photo" loading="lazy" />`;
  }
  return iconSvg(product.icon, uid);
}

/** Lista de fotos reais do produto (vazia se a peça só tem ícone). */
function productGalleryImages(product: Product): string[] {
  return product.images && product.images.length > 0 ? product.images : [];
}

/* ---------------------------------------------------------------------- */
/* Utilidades genéricas de DOM                                             */
/* ---------------------------------------------------------------------- */

function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function qs<T extends Element>(selector: string, parent: ParentNode = document): T {
  const el = parent.querySelector<T>(selector);
  if (!el) throw new Error(`Elemento não encontrado: ${selector}`);
  return el;
}

let toastTimer: number | undefined;

function toast(message: string): void {
  const el = document.querySelector<HTMLElement>("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("is-visible");
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.classList.remove("is-visible");
  }, 2600);
}
