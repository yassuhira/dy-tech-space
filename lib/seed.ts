import type { AppState, Project, Snippet } from "./types";

const now = "2026-01-01T00:00:00.000Z";

/**
 * Laboratórios de exemplo da Sprint 0.1. Também são usados na migração de um
 * estado salvo da Sprint 0 (que ainda não tinha projetos), para o app já abrir
 * com a cara de espaço de trabalho. Se o usuário apagar todos os projetos, a
 * lista vazia é respeitada e os exemplos não voltam.
 */
export const seedProjects: Project[] = [
  {
    id: "lab-dados-automacao",
    spaceId: "projetos-dy",
    title: "Laboratório de Dados e Automação",
    description:
      "Experimentos práticos com consultas, integrações e automação de processos usando dados de exemplo.",
    area: "Dados e automação",
    type: "laboratorio",
    status: "em_andamento",
    nextStep: "Definir um processo de exemplo e mapear entradas, regras e saídas.",
    stack: "SQL, Python, APIs REST",
    link: "",
    createdAt: now,
  },
  {
    id: "lab-infra-seguranca",
    spaceId: "projetos-dy",
    title: "Laboratório de Infraestrutura e Segurança",
    description:
      "Práticas de redes, sistemas e segurança com troubleshooting, registros e boas práticas operacionais.",
    area: "Infraestrutura e segurança",
    type: "laboratorio",
    status: "ideia",
    nextStep: "Montar um ambiente de laboratório e documentar rede, acessos e serviços.",
    stack: "Linux, redes, Docker",
    link: "",
    createdAt: now,
  },
];

/** Snippets genéricos de exemplo; mesma regra de migração dos projetos. */
export const seedSnippets: Snippet[] = [
  {
    id: "snippet-git-status",
    spaceId: "projetos-dy",
    title: "Verificar o estado do repositório",
    language: "git",
    code: "git status --short",
    note: "Mostra arquivos alterados, novos e removidos de forma resumida.",
    createdAt: now,
  },
  {
    id: "snippet-git-log",
    spaceId: "projetos-dy",
    title: "Ver os últimos commits",
    language: "git",
    code: "git log --oneline -5",
    note: "Lista os cinco commits mais recentes, um por linha.",
    createdAt: now,
  },
];

export const seedState: AppState = {
  selectedSpaceId: "estudos",
  spaces: [
    {
      id: "estudos",
      name: "Estudos",
      description: "Planos, revisões e evolução contínua.",
      color: "#38bdf8",
      symbol: "ES",
      builtin: true,
      createdAt: now,
    },
    {
      id: "projetos-dy",
      name: "Projetos DY",
      description: "Ideias, produtos e experimentos pessoais.",
      color: "#a78bfa",
      symbol: "DY",
      builtin: true,
      createdAt: now,
    },
    {
      id: "trabalho",
      name: "Trabalho",
      description: "Demandas, entregas e acompanhamentos.",
      color: "#34d399",
      symbol: "TR",
      builtin: true,
      createdAt: now,
    },
    {
      id: "pessoal",
      name: "Pessoal",
      description: "Organização da vida fora do trabalho.",
      color: "#fbbf24",
      symbol: "PE",
      builtin: true,
      createdAt: now,
    },
  ],
  projects: seedProjects,
  tasks: [
    {
      id: "tarefa-exemplo-1",
      spaceId: "estudos",
      projectId: "",
      title: "Definir a meta de estudo da semana",
      priority: "alta",
      dueDate: "",
      status: "todo",
      createdAt: now,
    },
    {
      id: "tarefa-exemplo-2",
      spaceId: "projetos-dy",
      projectId: "lab-dados-automacao",
      title: "Revisar o escopo da próxima entrega",
      priority: "media",
      dueDate: "",
      status: "doing",
      createdAt: now,
    },
    {
      id: "tarefa-exemplo-3",
      spaceId: "pessoal",
      projectId: "",
      title: "Organizar a lista de pendências",
      priority: "baixa",
      dueDate: "",
      status: "done",
      createdAt: now,
    },
  ],
  plans: [
    {
      id: "plano-exemplo-1",
      spaceId: "estudos",
      title: "Plano de estudo inicial",
      description: "Um exemplo editável para começar a organizar os módulos.",
      area: "Aprendizado",
      createdAt: now,
      items: [
        { id: "item-exemplo-1", title: "Mapear os tópicos principais", status: "concluido" },
        { id: "item-exemplo-2", title: "Separar materiais de apoio", status: "estudando" },
        { id: "item-exemplo-3", title: "Fazer uma revisão prática", status: "a_fazer" },
      ],
    },
  ],
  snippets: seedSnippets,
};
