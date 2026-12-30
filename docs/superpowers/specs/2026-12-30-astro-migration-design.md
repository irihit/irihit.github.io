# Astro 移行設計書（Deno / Lume からの脱却）

- **作成日**: 2026-12-30
- **対象リポジトリ**: `irihit.github.io`
- **ステータス**: 承認済み（Approved）

---

## 1. 背景と目的（Why）

2026年10月に発表された Deno チームの Cloudflare 合流に伴い、Deno ランタイム本体の公式サポートは約 1 年後（2027年10月頃）に終了する見通しとなった。本リポジトリ（`https://irihit.github.io/`）は現在 Deno + Lume v3 で構築されており、長期運用上のリスクが生じている。

現在のコンテンツはブログ記事 1 本・ドキュメント 3 本と小規模であるため、移行コストが最小である現時点で **Astro 7（Node.js / 静的出力）** へ移行し、長期的に保守可能な構成へ刷新する。

---

## 2. ゴール・非ゴール・アンチゴール

### ゴール（Goals）
1. **Deno / Lume 依存の完全撤廃**: リポジトリおよび GitHub Actions から Deno、Lume、外部 `@lumeland/ds` CSS をすべて除去し、Node.js（`v24`）+ `npm` + Astro 7 による静的サイト生成へ移行する。
2. **既存 URL の完全維持**: 公開済みの全記事・ドキュメント・アーカイブ・フィードの URL パスを変更せず、既存リンクを壊さない。
3. **現行機能の等価移行**: トップページ、記事詳細、ドキュメントページ、アーカイブ（ページネーション・タグ別・著者別）、目次、脚注、GitHub アラート、読了時間、`<!--more-->` 抜粋、Pagefind 全文検索、RSS/JSON フィード、サイトマップ、ライト/ダークモード切替、OGP メタタグ、404 ページを Astro 上で動作させる。
4. **GitHub Pages 自動デプロイの継続**: `main` ブランチへの push 時に GitHub Actions で自動ビルド・Pagefind インデックス生成・GitHub Pages デプロイが完了する状態を維持する。

### 非ゴール（Non-Goals）
- SSR（Server-Side Rendering）や動的 API、Cloudflare Workers 等のエッジランタイム導入（純粋な静的出力のみとする）。
- Starlight 等の外部ドキュメントフレームワークや Tailwind CSS の導入。
- Mastodon / Bluesky コメントウィジェット（`@oom/mastodon-comments`）の移植（現在どの記事でも未使用のため今回の移行で除外する）。
- 新規コンテンツの執筆や既存記事本文の書き換え（フロントマター調整や Markdown 互換性修正を除く）。

### アンチゴール（Anti-Goals）
- 外部テーマや重い UI フレームワークに依存し、再び特定エコシステムの都合で改修困難になること。
- クライアントへ不要な JavaScript バンドルを配信すること（クライアント JS はテーマ切替と Pagefind UI に限定する）。
- 既存 URL が 404 になったり、検索インデックス（Pagefind）がビルド漏れで空になったりすること。

---

## 3. 制約条件

- **ホスティング**: GitHub Pages ユーザーサイト（`https://irihit.github.io/`、ルートドメインのため `base` パス指定なし）。
- **実行環境**: ローカル環境・CI ともに Node.js `v24`（Astro 7 要件 `>=22.23.4` を充足）および `npm` を使用する。
- **静的出力**: Astro のデフォルト `output: 'static'` および `build.format: 'directory'` を使用し、`dist/` へ静的ファイルを出力する。
- **空ファイルへの配慮**: 既存の `src/docs/iso27001/unit-1-2.md` は 0 バイトの未執筆ファイルである。ファイル自体は削除せずリポジトリに残しつつ、ビルドエラーを引き起こさず公開ページとして出力しないようにする。

---

## 4. 検討したアプローチ

| アプローチ | 概要 | トレードオフ | 採否 |
| :--- | :--- | :--- | :---: |
| **A: 素の Astro + Content Collections + 自前 CSS + Pagefind** | 外部テーマを使わず、現行のシンプルブログ構成を軽量な Astro コンポーネントと自前 CSS で再現。`posts` と `docs` を別コレクションで管理。 | レイアウト数枚を自前実装する必要があるが、依存が最小で URL 維持と将来の拡張が最もクリーン。 | **採用** |
| **B: Astro + Starlight** | `docs/` を Starlight 化し、ブログをプラグインまたはカスタムルートで併設。 | ドキュメント UI はリッチになるが、Starlight のルーティング・テーマ制約が強く既存 URL とシンプル構成の維持が煩雑になる。 | 不採用 |
| **C: 既存 Astro ブログテーマ（AstroPaper 等）の改造** | コミュニティ製テーマをベースに URL や `docs/` 対応を改造。 | 初期デザインは整っているが、Tailwind やテーマ独自構造への依存が増え、URL 維持のための改造コストが高い。 | 不採用 |

**選定理由**: ユーザーが「おすすめ構成・URL 維持」を選択しており、アプローチ A が依存最小・URL 互換性最高・将来のブログ＋ドキュメント両立に最も適しているため。

---

## 5. システム構成・ビルドフロー

```mermaid
flowchart LR
  subgraph Repo["GitHub Repository (irihit.github.io)"]
    Content["src/content/\nposts/*.md & docs/**/*.md"]
    AstroSrc["src/pages, layouts, components, styles\n+ astro.config.mjs"]
  end

  subgraph CI["GitHub Actions (ubuntu-latest / Node.js 24)"]
    Install["npm ci"]
    AstroBuild["astro build\n(Static HTML/CSS/RSS/JSON/Sitemap)"]
    Pagefind["npx pagefind --site dist\n(Search Index Generation)"]
    Upload["actions/upload-pages-artifact@v3"]
  end

  subgraph Hosting["GitHub Pages"]
    Site["https://irihit.github.io/\n(Static CDN)"]
  end

  Content -->|"File Read (glob loader)"| AstroBuild
  AstroSrc -->|"TypeScript / Astro Compile"| AstroBuild
  Install -->|"node_modules"| AstroBuild
  AstroBuild -->|"dist/ HTML & Assets"| Pagefind
  Pagefind -->|"dist/pagefind/*"| Upload
  Upload -->|"Artifact (HTTPS)"| Site
```

---

## 6. 詳細設計

### 6.1 技術スタック・主要パッケージ
- **フレームワーク**: `astro` (`^7.5.5`)
- **RSS フィード**: `@astrojs/rss` (`^4.0.20`)
- **サイトマップ**: `@astrojs/sitemap` (`^3.7.8`)
- **全文検索**: `pagefind` (`^1.6.0`, devDependencies)
- **Markdown アラート**: `remark-github-blockquote-alert` (`^2.1.1`)
- **型チェック**: `@astrojs/check` + `typescript`
- **パッケージ管理 / スクリプト（`package.json`）**:
  - `dev`: `astro dev`
  - `build`: `astro build && npx pagefind --site dist`
  - `preview`: `astro preview`
  - `check`: `astro check`

### 6.2 ディレクトリ構成と旧ファイルの整理

**新規構成**:
```text
.
├── .github/workflows/pages.yml     # Node.js 24 + npm ci + npm run build + Pages deploy
├── .vscode/settings.json           # Deno設定を削除し Astro 向けに更新（または不要なら削除）
├── astro.config.mjs                # site, markdown plugins, integrations
├── package.json
├── package-lock.json
├── tsconfig.json                   # extends astro/tsconfigs/strict
├── public/
│   ├── favicon.png                 # 既存またはシンプルなファビコン（欠落している場合は SVG/PNG を用意）
│   └── robots.txt                  # Sitemap URL 記載
└── src/
    ├── content.config.ts           # Content Collections 定義（astro/zod 使用）
    ├── content/
    │   ├── posts/
    │   │   └── lambda-with-dependency-injection.md
    │   └── docs/
    │       └── iso27001/
    │           ├── module-1.md
    │           ├── unit-1-1.md
    │           └── unit-1-2.md
    ├── config/
    │   └── site.ts                 # サイトメタ情報・UI文言（旧 _data.yml / i18n.yml を統合）
    ├── utils/
    │   ├── slug.ts                 # Lume slugifyUrls 互換のスラッグ生成
    │   ├── post.ts                 # 抜粋抽出 (<!--more-->)、読了時間算出、ソート
    │   └── feed.ts                 # フィード用データ整形
    ├── styles/
    │   └── global.css              # 自前デザインシステム（ライト/ダーク変数、タイポグラフィ、各コンポーネント）
    ├── layouts/
    │   ├── BaseLayout.astro        # HTML骨格、OGP/メタタグ、ナビゲーション、テーマ切替
    │   ├── PostLayout.astro        # 記事詳細（TOC、メタ情報、脚注、前後記事ナビ）
    │   └── PageLayout.astro        # ドキュメント・固定ページ用レイアウト
    ├── components/
    │   ├── PostDetails.astro       # 著者・日付・読了時間・タグバッジ
    │   ├── PostList.astro          # 記事一覧リスト
    │   ├── Pagination.astro        # ページネーション
    │   ├── TableOfContents.astro   # h2/h3 見出し目次
    │   └── Search.astro            # Pagefind UI マウント用コンポーネント
    └── pages/
        ├── index.astro             # /（最新3件＋抜粋＋Pagefind検索）
        ├── 404.astro               # /404.html
        ├── feed.xml.ts             # /feed.xml（RSS 2.0）
        ├── feed.json.ts            # /feed.json（JSON Feed 1.1）
        ├── posts/
        │   └── [...slug].astro     # /posts/<slug>/
        ├── docs/
        │   └── [...slug].astro     # /docs/<path>/
        ├── archive/
        │   ├── [...page].astro     # /archive/ および /archive/<n>/
        │   └── [tag]/
        │       └── [...page].astro # /archive/<tag-slug>/ および /archive/<tag-slug>/<n>/
        └── author/
            └── [author]/
                └── [...page].astro # /author/<author-slug>/ および /author/<author-slug>/<n>/
```

**削除する旧ファイル**:
- `deno.json`, `deno.lock`, `_config.ts`, `_data.yml`, `mod.ts`, `plugins.ts`
- `src/_data.yml`, `src/_data/`, `src/_includes/`, `src/posts/_data.yml`, `src/index.vto`, `src/404.md`, `src/archive.page.js`, `src/archive_result.page.js`, `src/styles.css`
- `.gitignore` から `_site`, `_cache` を整理し、`dist/`, `.astro/`, `node_modules/` を追加

### 6.3 Content Collections 設計（Astro 7 / Zod 4 準拠）

`src/content.config.ts` では `import { z } from 'astro/zod'` および `glob` ローダーを使用する。

1. **`posts` コレクション** (`base: './src/content/posts'`):
   - `title`: `z.string()`（必須）
   - `date`: `z.coerce.date()`（必須）
   - `author`: `z.string().default('@irihit')`
   - `tags`: `z.array(z.string()).default([])`
   - `description`: `z.string().optional()`
   - `image`: `z.string().optional()`
   - `draft`: `z.boolean().default(false)`

2. **`docs` コレクション** (`base: './src/content/docs'`):
   - `title`: `z.string().optional()`（0 バイトの `unit-1-2.md` でビルドが落ちないよう optional とする）
   - `subtitle`: `z.string().optional()`
   - `date`: `z.coerce.date().optional()`
   - `author`: `z.string().optional()`
   - `tags`: `z.array(z.string()).default([])`
   - `draft`: `z.boolean().default(false)`
   - **公開判定ルール**: `draft !== true` かつ `Boolean(entry.data.title)` かつ `(entry.body?.trim().length ?? 0) > 0` のエントリのみルート生成・ビルド対象とする。
   - **既存 `docs` フロントマターの調整**: 既存ファイルに含まれる Lume 専用の `layout: layouts/page.vto` は Astro では不要（Zod のデフォルト挙動で無視されるが、クリーンにするため移行時に削除してもよい。今回は既存 Markdown から不要な `layout` キーのみ削除する）。

### 6.4 URL 互換性マトリクスとスラッグ仕様

| ページ種別 | 現行 URL（Lume） | Astro ルート / 出力ファイル | 備考 |
| :--- | :--- | :--- | :--- |
| トップページ | `/` | `src/pages/index.astro` → `dist/index.html` | 最新 3 件 + 抜粋 + 検索 |
| ブログ記事 | `/posts/lambda-with-dependency-injection/` | `src/pages/posts/[...slug].astro` → `dist/posts/.../index.html` | `post.id` をそのまま使用 |
| ドキュメント | `/docs/iso27001/module-1/`<br>`/docs/iso27001/unit-1-1/` | `src/pages/docs/[...slug].astro` → `dist/docs/.../index.html` | `unit-1-2.md`（空）は出力スキップ |
| アーカイブ一覧 | `/archive/`<br>`/archive/2/` | `src/pages/archive/[...page].astro` → `dist/archive/index.html` | 1 ページ 10 件（`paginate`） |
| タグ別アーカイブ | `/archive/aws/`<br>`/archive/aws-lambda/`<br>`/archive/typescript/` | `src/pages/archive/[tag]/[...page].astro` | 公開中 `posts` のタグのみ生成（1 ページ 10 件） |
| 著者別アーカイブ | `/author/irihit/` | `src/pages/author/[author]/[...page].astro` | 公開中 `posts` の著者のみ生成（1 ページ 10 件） |
| RSS フィード | `/feed.xml` | `src/pages/feed.xml.ts` → `dist/feed.xml` | `@astrojs/rss` で生成 |
| JSON フィード | `/feed.json` | `src/pages/feed.json.ts` → `dist/feed.json` | JSON Feed 1.1 形式で生成 |
| サイトマップ | `/sitemap.xml` | `@astrojs/sitemap` → `dist/sitemap-index.xml` + `dist/sitemap-0.xml` | `<link rel="sitemap">` および `robots.txt` で明示 |
| 404 ページ | `/404.html` | `src/pages/404.astro` → `dist/404.html` | GitHub Pages 標準仕様 |

**スラッグ生成仕様（`src/utils/slug.ts`）**:
- Lume `slugifyUrls` と互換になるよう、以下を適用する：
  1. Unicode NFKC 正規化・小文字化
  2. 先頭/末尾の記号（`@` など）および英数字・ハイフン・日本語以外の記号を除去
  3. 連続する空白・アンダースコアを単一の `-` に置換
  - 検証例: `"AWS"` → `"aws"`, `"AWS Lambda"` → `"aws-lambda"`, `"TypeScript"` → `"typescript"`, `"@irihit"` → `"irihit"`。

**著者別 2 ページ目以降の URL について**:
- 旧 Lume の `archive_result.page.js` では 1 ページ目が `/author/<author>/`、2 ページ目以降が `/archive/<author>/2/` という不整合があったが、現在は記事 1 件のため 2 ページ目は存在しない。Astro 移行後は一貫性を優先し `/author/<author>/2/` に統一する（本設計の裁量判断）。

### 6.5 Markdown 処理・抜粋・読了時間

- **シンタックスハイライト**: Astro 標準の **Shiki** を採用（ライト/ダーク両対応のデュアルテーマ設定、`github-light` / `github-dark`）。
- **目次（TOC）**: Astro の `render(entry)` が返す `headings` 配列から `depth === 2 || depth === 3` を抽出し、階層構造の `<nav class="toc">` を生成する。見出しがない場合は非表示。
- **脚注（Footnotes）**: Astro 標準搭載の `remark-gfm` により自動サポート。
- **GitHub アラート**: `astro.config.mjs` の `markdown.remarkPlugins` に `remark-github-blockquote-alert` を登録し、`> [!NOTE]` 等の記法と対応する CSS スタイルを提供する。
- **抜粋（Excerpt）**: `<!--more-->`（大文字小文字・前後の空白を許容する `/<!--\s*more\s*-->/i`）より前の本文を抽出し、記事カードに表示する。区切りがない場合は冒頭段落または先頭 200 文字をフォールバックとする。
- **読了時間**: `entry.body` からコードブロック記号等を除いた上で、日本語文字（CJK 600 文字/分）と英単語（200 語/分）を合算し、`Math.max(1, Math.ceil(...))` で分数を算出する（旧 Lume の `reading_info` プラグイン代替）。
- **OGP / メタタグ**: `BaseLayout.astro` 内で `<title>`, `description`, `canonical`, `og:title`, `og:description`, `og:type`, `og:url`, `og:site_name`, `og:locale` (`ja_JP`), `twitter:card` を出力する。

### 6.6 UI・CSS・ダークモード・Pagefind 検索

- **自前 CSS（`src/styles/global.css`）**:
  - `@lumeland/ds` を撤廃し、CSS カスタムプロパティ（`--color-bg`, `--color-text`, `--color-dim`, `--color-border`, `--color-surface`, `--font-sans`, `--font-mono`）で完結させる。
  - ライトモードをデフォルト、`[data-theme="dark"]` でダークモードを適用。
  - `<head>` 内に `<script is:inline>` を配置し、`localStorage.getItem('theme')` → `prefers-color-scheme` の順で初期テーマを即時設定することで画面ちらつき（FOUC）を防止する。
  - ナビゲーションバーは現行構成（左に `@irihit` ホームリンク、右に `Archive` リンクとテーマ切替ボタン `◐`）を維持する。
- **Pagefind 検索**:
  - `PostLayout.astro` および `PageLayout.astro` の `<article>` に `data-pagefind-body` を付与する。
  - トップページ（`/`）とアーカイブ 1 ページ目（`/archive/`）に `Search.astro` を配置し、クライアント側で `/pagefind/pagefind-ui.css` および `/pagefind/pagefind-ui.js` を読み込んで初期化する。
  - `astro dev` 中は `dist/pagefind` が存在しないため、読み込み失敗時にもコンソールエラーで画面が壊れないようグレースフルにフォールバック表示（例: ビルド後に検索可能になる旨、または静かに非表示）する。

### 6.7 GitHub Actions（`.github/workflows/pages.yml`）

既存の `denoland/setup-deno@v2` + `deno task build` を以下へ置き換える：
1. `actions/checkout@v4`
2. `actions/setup-node@v4`（`node-version: 24`, `cache: 'npm'`）
3. `npm ci`
4. `npm run build`（`astro build && npx pagefind --site dist`）
5. `actions/configure-pages@v5`
6. `actions/upload-pages-artifact@v3`（`path: dist`）
7. `actions/deploy-pages@v4`

---

## 7. 検証基準（Verification Criteria）

移行完了時に以下をすべてコマンドおよび出力確認で検証する：
1. **型チェック**: `npm run check` がエラー 0 件で終了すること。
2. **ビルド & 検索インデックス生成**: `npm run build` がエラー 0 件で終了し、`dist/pagefind/pagefind-ui.js` およびインデックスファイルが生成されること。
3. **URL 互換性確認**: `dist/` 配下に以下のファイルがすべて存在すること：
   - `dist/index.html`
   - `dist/posts/lambda-with-dependency-injection/index.html`
   - `dist/docs/iso27001/module-1/index.html`
   - `dist/docs/iso27001/unit-1-1/index.html`
   - `dist/archive/index.html`
   - `dist/archive/aws/index.html`, `dist/archive/aws-lambda/index.html`, `dist/archive/typescript/index.html`
   - `dist/author/irihit/index.html`
   - `dist/feed.xml`, `dist/feed.json`, `dist/sitemap-index.xml`, `dist/404.html`
   - かつ、空ファイルの `dist/docs/iso27001/unit-1-2/index.html` が生成されていないこと。
4. **出力内容検証**:
   - `dist/posts/lambda-with-dependency-injection/index.html` に目次（TOC）、シンタックスハイライト済みコードブロック、OGP メタタグ、`data-pagefind-body` が含まれること。
   - `dist/feed.xml` が有効な XML であり、`dist/feed.json` が有効な JSON としてパースでき、記事 URL が `https://irihit.github.io/posts/lambda-with-dependency-injection/` であること。
5. **脱 Deno 確認**: リポジトリ内に `deno.json` / `deno.lock` / `@lumeland/ds` 参照が残っていないこと。

---

## 8. 実装者（Builder）へ委ねる事項

以下は実装計画・実装フェーズの裁量に委ねる：
- `global.css` の厳密なカラー値（HSL/HEX）・余白スケール・ブレークポイント数値の調整（可読性の高いミニマルなデザインとダークモードコントラストを満たすこと）
- ファビコンの扱い（旧リポジトリに実体ファイル `favicon.png` がないため、シンプルな SVG ファビコンを `public/favicon.svg` として新規作成してよい）
- `src/utils/` 配下の関数分割とユニットテストの有無・構成
- 抜粋の Markdown レンダリング方式（軽量なインライン Markdown 変換またはプレーンテキスト化）
