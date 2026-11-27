<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Regras do projeto (`.claude/rules/`)

Cada arquivo em `.claude/rules/` documenta a interface exata, o comportamento interno e os padrões corretos de um componente ou convenção do projeto. **Não infira a API pelo nome do componente** — os wrappers divergem do Mantine/React puro (ex: `onChange` recebe o valor já extraído, não o evento). Consulte a regra correspondente antes de escrever ou revisar código que toque nesses pontos.

## Conceito do jogo

Qualquer tarefa relacionada à lógica do jogo (sala, partida, mesa, bolo, troca, compra, pontuação, animações de jogo) **deve** começar pela leitura de `game-concept.md` — ele define o vocabulário oficial (conceitos em português, mapeados para nomes em inglês no código — ver seção 1), as regras operacionais e as decisões de arquitetura (modelo de dados, sessão de jogador, tempo real via SSE). O texto original das regras (em português) agora está documentado no `README.md`, na raiz do projeto.

## Formatação JSX/TSX

- Qualquer arquivo `.tsx` → `tsx-patterns.md` (atributos em linha própria, texto em linha própria, linha em branco entre elementos irmãos).
- Qualquer classe Tailwind → `tailwind-native-classes.md` (sempre a classe nativa/canônica, ex. `min-h-8.5` em vez de `min-h-[34px]`; verifique com `npm run lint:tailwind`).

## Componentes de formulário

| Ao usar... | Leia |
|---|---|
| `<form>` / submit | `components-form.md` |
| `FormTextInput`, `FormPassword`, `FormTextarea`, `FormNumberInput` | `components-form-inputs.md` |
| `FormSelect` | `components-form-select.md` |
| `FormSwitch` (campo booleano) | `components-form-switch.md` |
| `FormDatePicker` (single / multiple / range) | `components-form-date.md` |
| `FormButton` (com tooltip/ícone) | `components-form-button.md` |
| `FormAutocomplete` (busca remota com debounce) | `components-form-autocomplete.md` |
| Qualquer formulário com validação Yup + `useMutation` | `validated-form.md` |

## Componentes utilitários

| Ao usar... | Leia |
|---|---|
| Renderização condicional (substitui `&&` / ternário) | `components-utils-if.md` |
| Iteração de array em JSX (substitui `.map()`) | `components-utils-for.md` |
| Painel branco com borda/sombra | `components-utils-card.md` |
| Aba/seção que deve ser montada uma única vez | `components-utils-loader.md` |
| Tabela de dados (com ou sem paginação) | `components-utils-table.md` |

## Páginas e listas

- Rota que depende de uma requisição de detalhe (`/rooms/[code]`, `/games/[gameId]`...) → `page-view-hydration.md` (`page.tsx` server busca no repository e hidrata; `view.tsx` client com `refetchOnMount: false`, sem repetir a requisição ao montar).
- Lista paginada com filtros e refetch manual → `paginated-list.md`.

## Resources (módulos de API em `src/resources/{recurso}/`)

| Ao criar/editar... | Leia |
|---|---|
| Estrutura de pastas de um módulo novo ou existente | `file-organization.md` |
| `models/{Recurso}.ts` (interface `I{Recurso}` / classe opcional) | `resources-models.md` |
| `enums/{Recurso}.ts` (slugs vindos/enviados para a API) | `resources-enums.md` |
| `services/{verbo}{Recurso}.ts` (chamada HTTP) | `resources-services.md` |
| `repositories/{verbo}{Assunto}.ts` (acesso ao banco — único lugar que usa `db/client.ts`) | `resources-repositories.md` |
| `logics/{Acao}.tsx` (hook + UI de create/update/disable/etc.) | `resources-logic.md` |
| `mocks/` (handlers MSW) | `resources-mocks.md` |

## API (Route Handlers e models)

| Ao criar/editar... | Leia |
|---|---|
| Route Handlers (`app/api/**`) ou schemas Drizzle (`db/schema/`) | `api-response-format.md` + `resources-repositories.md` (rotas não consultam o banco direto) |
| Interfaces de model (`resources/*/models/*.ts`) | `api-response-format.md` |

## Regra geral

Se a tarefa envolve qualquer componente ou padrão listado acima, leia a regra **antes** de escrever código — ela define nomes de função obrigatórios, convenções de nomenclatura e erros comuns que não são óbvios a partir do código já existente.
