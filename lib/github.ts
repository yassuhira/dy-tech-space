/**
 * Integração de leitura com o GitHub (Sprint 5).
 *
 * Quando o link de um projeto aponta para github.com/owner/repo, o app
 * busca os dados básicos do repositório na API pública do GitHub, SEM
 * token: descrição, linguagem principal, estrelas, issues abertas e
 * último push. Repositório privado (ou inexistente) responde 404 nessa
 * API sem autenticação — nesse caso a tela mostra só o link, com um
 * aviso discreto. Nunca pedimos nem guardamos token do GitHub.
 *
 * As respostas ficam em cache curto (memória + sessionStorage, 10
 * minutos) para não repetir a chamada a cada renderização nem gastar
 * o limite da API pública (60 requisições/hora por IP sem token).
 */

export interface GithubRepoRef {
  owner: string;
  repo: string;
  /** Endereço canônico do repositório. */
  url: string;
}

export interface GithubRepoInfo {
  fullName: string;
  description: string;
  language: string;
  stars: number;
  openIssues: number;
  /** ISO do último push; "" quando a API não informa. */
  pushedAt: string;
  htmlUrl: string;
}

const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPO_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Reconhece link de repositório do GitHub nas formas comuns:
 * https://github.com/owner/repo, github.com/owner/repo,
 * www.github.com/owner/repo.git, com caminho extra depois do repo
 * (ex.: /tree/main) ou query. Qualquer outra coisa devolve null e o
 * projeto segue mostrando o link comum, como antes.
 */
export function parseGithubRepo(link: string): GithubRepoRef | null {
  const trimmed = link.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const owner = decodeURIComponent(parts[0]);
  const repo = decodeURIComponent(parts[1]).replace(/\.git$/i, "");
  if (!OWNER_PATTERN.test(owner) || !REPO_PATTERN.test(repo)) return null;
  if (repo === "." || repo === "..") return null;
  return { owner, repo, url: `https://github.com/${owner}/${repo}` };
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const memoryCache = new Map<
  string,
  { at: number; info: GithubRepoInfo | null }
>();
const inflight = new Map<string, Promise<GithubRepoInfo | null>>();

function cacheKey(ref: GithubRepoRef): string {
  return `dy-tech-space-github-${ref.owner}/${ref.repo}`.toLowerCase();
}

function readSessionCache(ref: GithubRepoRef): GithubRepoInfo | null | undefined {
  try {
    const raw = window.sessionStorage.getItem(cacheKey(ref));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as {
      at: number;
      info: GithubRepoInfo | null;
    };
    if (Date.now() - parsed.at > CACHE_TTL_MS) return undefined;
    return parsed.info;
  } catch {
    return undefined;
  }
}

function writeSessionCache(ref: GithubRepoRef, info: GithubRepoInfo | null) {
  try {
    window.sessionStorage.setItem(
      cacheKey(ref),
      JSON.stringify({ at: Date.now(), info }),
    );
  } catch {
    // Sem sessionStorage, o cache em memória continua valendo.
  }
}

/**
 * Busca os dados públicos do repositório. Devolve null para
 * repositório privado/inexistente, limite da API ou falta de rede —
 * quem chama mostra só o link, sem erro gritante na tela.
 */
export function fetchGithubRepo(
  ref: GithubRepoRef,
): Promise<GithubRepoInfo | null> {
  const key = cacheKey(ref);
  const cached = memoryCache.get(key);
  if (cached && Date.now() - cached.at <= CACHE_TTL_MS) {
    return Promise.resolve(cached.info);
  }
  const fromSession =
    typeof window !== "undefined" ? readSessionCache(ref) : undefined;
  if (fromSession !== undefined) {
    memoryCache.set(key, { at: Date.now(), info: fromSession });
    return Promise.resolve(fromSession);
  }
  const pending = inflight.get(key);
  if (pending) return pending;

  const request = (async (): Promise<GithubRepoInfo | null> => {
    try {
      const response = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`,
        { headers: { Accept: "application/vnd.github+json" } },
      );
      if (!response.ok) return null;
      const data = (await response.json()) as Record<string, unknown>;
      const info: GithubRepoInfo = {
        fullName:
          typeof data.full_name === "string"
            ? data.full_name
            : `${ref.owner}/${ref.repo}`,
        description:
          typeof data.description === "string" ? data.description : "",
        language: typeof data.language === "string" ? data.language : "",
        stars:
          typeof data.stargazers_count === "number"
            ? data.stargazers_count
            : 0,
        openIssues:
          typeof data.open_issues_count === "number"
            ? data.open_issues_count
            : 0,
        pushedAt: typeof data.pushed_at === "string" ? data.pushed_at : "",
        htmlUrl: typeof data.html_url === "string" ? data.html_url : ref.url,
      };
      return info;
    } catch {
      return null;
    }
  })()
    .then((info) => {
      memoryCache.set(key, { at: Date.now(), info });
      if (typeof window !== "undefined") writeSessionCache(ref, info);
      return info;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, request);
  return request;
}
