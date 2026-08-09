# After Heaven Clothes — e-commerce Y2K x Gótico

Front-end de uma loja fictícia, feito em **HTML + CSS + TypeScript puro** (sem
framework, sem bundler). Serve como base para evoluir depois com banco de
dados MySQL e deploy na Vercel.

## Estrutura

```
ecommerce-y2k-gotico/
├── index.html          # loja (home + catálogo)
├── admin.html            # painel administrativo
├── assets/
│   └── logo.png             # logo da loja
├── css/
│   └── style.css          # todo o visual (tokens, tipografia, componentes)
├── ts/
│   ├── store.ts             # dados compartilhados: catálogo + utilidades
│   ├── main.ts               # loja: carrinho, filtros, UI
│   └── admin.ts                # painel: login, CRUD de produtos
├── js/
│   ├── store.js               # gerado pelo tsc — não editar direto
│   ├── main.js
│   └── admin.js
├── tsconfig.json
├── package.json
└── README.md
```

> **Importante sobre a ordem dos `<script>`:** tanto `index.html` quanto
> `admin.html` carregam `js/store.js` **antes** de `js/main.js`/`js/admin.js`,
> porque store.js define o catálogo e as funções que os outros dois usam.
> Se copiar/colar os `<script>`, mantenha essa ordem.

## Como rodar agora (sem back-end)

1. Instale as dependências (só o compilador TypeScript):
   ```bash
   npm install
   ```
2. Compile o TypeScript sempre que editar `ts/main.ts`:
   ```bash
   npm run build
   # ou, para recompilar automaticamente a cada mudança:
   npm run watch
   ```
3. Abra `index.html` no navegador (ou use a extensão "Live Server" do
   VS Code / `npx serve .`).

Hoje o catálogo (`PRODUCTS`), o carrinho e o formulário de newsletter são
100% no front-end. O carrinho persiste em `localStorage`, então funciona sem
back-end nenhum.

## O que já está pronto

- Vitrine com filtro por categoria (acessórios / roupas / calçados)
- **Página de detalhe do produto** (abre ao clicar num card): galeria de
  fotos com miniaturas, seleção de tamanho, seletor de quantidade e
  avaliações — estilo Mercado Livre/Shopee
- **Avaliações**: qualquer visitante pode deixar nota (1 a 5 estrelas) e
  comentário; a média aparece tanto no card da vitrine quanto no detalhe
- **Feedbacks reais**: galeria separada de fotos/relatos publicados somente
  pelo painel administrativo
- **Avaliações**: ficam em uma seção própria, filtrável por produto, além de
  continuarem no detalhe de cada peça
- Carrinho lateral (drawer) com quantidade, tamanho, remoção e total,
  persistido em `localStorage`
- Newsletter (só front-end, sem envio real ainda)
- Layout 100% responsivo, com foco visível no teclado e `prefers-reduced-motion`
  respeitado no marquee
- Paleta de cores baseada na logo (cromo/prata sobre preto), com o
  vermelho-sangue reservado só para avisos (esgotado, excluir)
- **Painel administrativo** (`admin.html`) para cadastrar, editar e excluir
  peças do catálogo — inclui fotos, estoque e tamanhos — veja a seção abaixo

## Painel administrativo (`admin.html`)

Acesse pelo link discreto no rodapé da loja ("painel admin") ou direto por
`admin.html`.

- A senha do painel é configurada apenas no ambiente do servidor, por meio de
  `ADMIN_PASSWORD_HASH`; ela não existe no código enviado ao navegador.
- Permite: cadastrar peça nova, editar nome/categoria/preço/estoque/
  tamanhos/descrição (até 500 caracteres)/fotos/ícone/etiqueta, excluir peça,
  buscar/filtrar a tabela e restaurar o catálogo padrão de 8 produtos.
- O catálogo editado no admin é o mesmo que a loja lê, pois ambos consultam a
  API e o banco PostgreSQL.

### Fotos do produto (galeria)

O formulário de "nova peça"/"editar peça" tem um campo **"Fotos do
produto"** que aceita várias imagens (até 6 por peça):

1. Cada imagem é enviada ao bucket configurado no servidor; o banco armazena
   apenas sua URL.
2. As URLs ficam no campo `images`, na ordem em que foram adicionadas. A
   primeira é a foto de capa (usada no card da vitrine, no carrinho e na tabela
   do admin).
3. Na loja, ao abrir o detalhe de um produto com mais de uma foto, aparece
   uma fileira de miniaturas — clicar em cada uma troca a imagem principal,
   igual em Mercado Livre/Shopee.
4. Sem nenhuma foto escolhida, a peça continua usando o ícone de linha
   (campo "Ícone") como antes.

O upload aceita imagens de até 5 MB e o endpoint exige uma sessão de admin.

### Estoque e tamanhos

- **Quantidade em estoque**: campo numérico opcional. Em branco = a peça
  não tem controle de estoque (sempre "disponível"). Preenchido = a loja
  mostra "X em estoque", "últimas X unidades" (quando ≤ 5) ou "esgotado"
  (quando 0), e desabilita o botão de compra nesse último caso.
- **Tamanhos disponíveis**: campo de texto separado por vírgula — funciona
  tanto para letras (`P, M, G, GG`) quanto para numeração de calçado
  (`36, 37, 38, 39, 40`). Se a peça tiver mais de um tamanho, a loja
  obriga escolher um antes de adicionar ao carrinho.
- Nenhum dos dois afeta o preço — hoje o sistema assume preço único por
  peça, independente do tamanho escolhido.

### Avaliações

As avaliações são armazenadas na tabela `reviews` e qualquer visitante pode
enviar uma avaliação sem login. Elas aparecem separadas da galeria de
Feedbacks reais.

### Feedbacks visuais

No painel, em **Feedbacks visuais**, clique em **+ novo feedback**, envie uma
imagem e, se quiser, associe uma peça e escreva título/legenda. Só uma sessão
de administrador pode publicar ou remover essas imagens. Elas são enviadas ao
mesmo Vercel Blob usado pelas fotos dos produtos e aparecem na seção
**Feedbacks reais** da loja.

O login do admin é validado no servidor e cria um cookie `httpOnly` assinado.
O navegador nunca recebe a senha, hash ou segredo de sessão.

## Próximos passos — integração com MySQL

Quando quiser plugar um banco de verdade, a sugestão é:

0. **Trocar a autenticação do admin por algo real.** Hoje `admin.ts` compara
   a senha digitada com uma string fixa no próprio JavaScript — funciona só
   como esboço de fluxo. Com a API pronta, o login deve virar um
   `POST /api/login` que valida no servidor e devolve uma sessão/cookie ou
   JWT; o front passa a checar isso em vez do `sessionStorage`.

1. **Criar uma API** (Node + Express, Fastify, ou Next.js API Routes — a
   última já facilita o deploy na Vercel). Ela vai substituir o array
   `PRODUCTS` que hoje está fixo em `ts/main.ts`.

2. **Modelo de tabela sugerido**, já compatível com a interface `Product`
   usada no front:
   ```sql
   CREATE TABLE products (
     id VARCHAR(10) PRIMARY KEY,
     name VARCHAR(120) NOT NULL,
     category ENUM('acessorios','roupas','calcados') NOT NULL,
     price_cents INT NOT NULL,
     tagline VARCHAR(160),
     icon VARCHAR(30),
     badge VARCHAR(20) NULL,
     stock INT NULL,               -- NULL = estoque não controlado
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
   );

   -- uma linha por foto; product_images.position define a ordem
   -- (position 0 = capa, a mesma lógica de images[0] usada hoje no front)
   CREATE TABLE product_images (
     id INT AUTO_INCREMENT PRIMARY KEY,
     product_id VARCHAR(10) NOT NULL,
     url VARCHAR(500) NOT NULL,
     position INT NOT NULL DEFAULT 0,
     FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
   );

   -- uma linha por tamanho disponível daquela peça
   CREATE TABLE product_sizes (
     id INT AUTO_INCREMENT PRIMARY KEY,
     product_id VARCHAR(10) NOT NULL,
     label VARCHAR(10) NOT NULL,   -- "P", "M", "38", "Único"...
     FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
   );

   CREATE TABLE reviews (
     id VARCHAR(20) PRIMARY KEY,
     product_id VARCHAR(10) NOT NULL,
     author VARCHAR(120) NOT NULL,
     rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
     comment TEXT,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
   );

   CREATE TABLE orders (
     id INT AUTO_INCREMENT PRIMARY KEY,
     customer_email VARCHAR(160) NOT NULL,
     total_cents INT NOT NULL,
     status VARCHAR(20) DEFAULT 'pendente',
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
   );

   CREATE TABLE order_items (
     id INT AUTO_INCREMENT PRIMARY KEY,
     order_id INT NOT NULL,
     product_id VARCHAR(10) NOT NULL,
     size VARCHAR(10) NULL,
     qty INT NOT NULL,
     FOREIGN KEY (order_id) REFERENCES orders(id),
     FOREIGN KEY (product_id) REFERENCES products(id)
   );
   ```

3. **Trocar o mock por fetch**: em `main.ts`, a função que hoje lê o array
   `PRODUCTS` direto passaria a fazer `fetch('/api/products')` e preencher o
   grid a partir da resposta JSON — o mesmo vale para `REVIEWS` e
   `fetch('/api/products/:id/reviews')`. O resto da lógica (carrinho,
   filtros, galeria, render) muda muito pouco.

4. **Banco gerenciado**: como a Vercel não hospeda MySQL, use um provedor
   compatível (PlanetScale, Railway, ou um MySQL tradicional em uma VPS) e
   guarde a string de conexão em variáveis de ambiente da Vercel.

## Próximos passos — deploy na Vercel

## API Supabase/PostgreSQL e configuração de produção

O catálogo, as avaliações, o login do admin e o upload agora usam funções em
`/api`, compatíveis com Vercel. Antes do primeiro deploy, crie/conecte:

1. Um projeto Supabase, execute [`db/schema.sql`](db/schema.sql) no **SQL
   Editor** e copie a connection string PostgreSQL. Se o banco já existia,
   execute também, uma única vez e nesta ordem,
   [`003_admin_feedbacks.sql`](db/migrations/003_admin_feedbacks.sql) e
   [`004_product_description_500.sql`](db/migrations/004_product_description_500.sql).
2. Um **Vercel Blob Store** no mesmo projeto Vercel para as fotos.
3. As variáveis listadas em [`.env.example`](.env.example) no projeto Vercel:
   `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`, `SESSION_SECRET`,
   `ADMIN_PASSWORD_HASH` e `WHATSAPP_PHONE`. Nunca use a senha em texto puro; o comentário no
   arquivo de exemplo mostra como gerar o hash bcrypt.

O cookie do painel é `httpOnly`, assinado e expira em 8 horas. As rotas de
criação, edição, exclusão e upload o validam no servidor. O carrinho continua
em `localStorage`, e a finalização cria o pedido no servidor antes de abrir o
WhatsApp.

- Se a API for em Next.js/Node, a Vercel detecta e builda automaticamente.
- Se continuar como HTML/CSS/TS estático (sem API própria ainda), a Vercel
  também serve isso direto — sem configuração, só apontar o repositório.
- Adicione um `vercel.json` só quando precisar de rotas customizadas ou
  redirecionamentos.

## Convenções de código

- Preços são guardados em **centavos** (`price` como `number` inteiro) para
  evitar erro de ponto flutuante — mesma prática recomendada para a coluna
  `price_cents` no MySQL.
- `ts/main.ts` está organizado em blocos comentados (catálogo, ícones,
  utilidades, carrinho, render, eventos) — ao crescer, vale separar em
  módulos (`cart.ts`, `products.ts`, `ui.ts`).
