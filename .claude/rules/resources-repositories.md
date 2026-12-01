# Resources — Repositories (acesso ao banco)

Ficam em `resources/{recurso}/repositories/{verbo}{Assunto}.ts` — o **único** lugar do projeto que importa o cliente do banco (`db/client.ts`) e o schema Drizzle (`db/schema`) para consultar ou gravar.

## Regras

- **Ninguém fora de `repositories/` fala com o banco**: Route Handlers (`app/api/**`), pages server side, `libs/` e `instrumentation.ts` só chamam funções de repository. Nada de `db.select(...)`, `drizzle-orm` ou `@/db/schema` nesses lugares.
- **Um arquivo por funcionalidade** — nome do arquivo = verbo + assunto em camelCase (`getRoomByCode.ts`, `createGame.ts`, `chooseSwap.ts`).
- **Organizado pelo módulo dono do dado**: consultas/escritas de Sala em `resources/room/repositories/`, de Partida em `resources/game/repositories/`. Um repository pode chamar repositories de outro módulo (ex.: `getGameState` usa `getRoomPlayers` de `room`).
- **Toda função exportada termina com o sufixo `Repository`** — `getRoomByCodeRepository`, `createGameRepository`. Nunca `getRoomByCode`.
- **Sem HTTP**: repository não monta `NextResponse`, não devolve status nem mensagem i18n, não chama `publish` (tempo real). Quem decide resposta e publicação é a rota (ou a rotina em `libs/`).
- **Validação de regra do jogo fica antes**, na rota ou em funções puras de `models/` (ex.: `drawSourceError` em `models/Draw.ts`). O repository recebe dados já validados — exceto releituras sob lock que precisam reconferir o estado (ex.: `chooseSwap`, `finishStaleGame`), que devolvem um resultado discriminado para a rota traduzir.
- **Operações que gravam mais de uma tabela rodam numa transação** dentro do próprio repository (`db.transaction`).
- **Para participar de uma transação aberta por outro repository**, aceite um `executor: DbExecutor = db` como último parâmetro (tipo exportado por `db/client.ts`) e use-o em vez de `db`. Leituras com lock (`SELECT ... FOR UPDATE`) recebem a `Transaction` obrigatória (ex.: `lockGameRepository(tx, gameId)`).
- **Imports relativos** (`../../../db/client`, `../models/Turn`), como nos `models/`: vários repositories são carregados pela rotina de inatividade a partir do `instrumentation.ts`.
- `import 'server-only'` em todos os repositories **e em todo arquivo que importa um repository** (Route Handlers, pages server side, `libs/`), mesmo que ele "já rode no servidor". O mesmo vale para quem fala com o Redis (`libs/redis.ts`, `libs/realtimeHub.ts`, `libs/rateLimiter.ts`) e para as libs que dependem delas (`roomExpiry`, `staleGames`, `observability`, `gameMetrics`, `telemetry`, `session`, `queryClient`). O `instrumentation.ts` carrega essas libs normalmente com a guarda. `db/schema/` também tem a guarda: o `drizzle-kit` lê o schema fora do Next, então os scripts `db:*` do `package.json` rodam com `NODE_OPTIONS=--conditions=react-server` (o mesmo que o Next usa no servidor, onde `server-only` vira um módulo vazio) — rode sempre pelos scripts (`npm run db:generate`), nunca `npx drizzle-kit ...` direto. `tests/unit/libs/server-only.test.ts` falha se algum desses arquivos ficar sem a guarda.
- Tipos de linha (`typeof tabela.$inferSelect`) são exportados pelo repository que os lê pela primeira vez (`RoomRow` em `getRoomByCode.ts`, `GameRow` em `getGameById.ts`, `GamePlayerRow` em `getGamePlayers.ts`) e reutilizados pelos demais.

## Nomenclatura

| Elemento | Padrão | Exemplo |
|---|---|---|
| Arquivo | `{verbo}{Assunto}.ts` | `getGamePlayerBySeat.ts` |
| Função | `{verbo}{Assunto}Repository` | `getGamePlayerBySeatRepository` |
| Verbos | `get` (lê), `create` (insere), `update`/`delete`, ou o verbo da ação do jogo (`resolveActionWithDraw`, `chooseSwap`, `finishGame`, `lock`) | |
| Retorno de "um item" | o item ou `null` (nunca `undefined`, nunca array) | `getRoomByIdRepository(id): Promise<RoomRow \| null>` |

## Padrões

### Leitura simples

```ts
// resources/room/repositories/getRoomByCode.ts
import { eq } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../db/client';
import { rooms } from '../../../db/schema';

export type RoomRow = typeof rooms.$inferSelect;

export async function getRoomByCodeRepository(roomCode: string, executor: DbExecutor = db): Promise<RoomRow | null> {
  const [room] = await executor.select().from(rooms).where(eq(rooms.code, roomCode));

  return room ?? null;
}
```

### Escrita em várias tabelas (transação)

```ts
// resources/room/repositories/createRoom.ts
export function createRoomRepository({ code, hostName, sessionToken }: { code: string; hostName: string; sessionToken: string }) {
  return db.transaction(async (tx) => {
    const [room] = await tx.insert(rooms).values({ ... }).returning();
    const [host] = await tx.insert(roomPlayers).values({ ... }).returning(roomPlayerPublicColumns);

    return { room, host };
  });
}
```

### Repository reutilizado dentro da transação de outro

```ts
// resources/game/repositories/finishGame.ts
export async function finishGameRepository({ gameId, roomId, players, reason }: { ... }, executor: DbExecutor = db) {
  await executor.update(games).set({ ... }).where(eq(games.id, gameId));
  await executor.update(rooms).set({ ... }).where(eq(rooms.id, roomId));
}

// em outro repository, dentro de db.transaction(async (tx) => { ... })
await finishGameRepository({ gameId, roomId, players, reason }, tx);
```

### Consumo na rota

```ts
// app/api/rooms/[code]/join/route.ts
const room = await getRoomByCodeRepository(roomCode);

if (!room) {
  return NextResponse.json({ success: false, message: { ... }, data: null }, { status: 404 });
}

const player = await createRoomPlayerRepository({ roomId: room.id, name, seat, sessionToken });

publish(`room:${roomCode}`);
```

## O que NÃO é repository (fica em `libs/` ou `models/`)

- Cookie de sessão (`libs/session.ts`), pub/sub (`libs/realtimeHub.ts`), QueryClient do servidor (`libs/queryClient.ts`).
- Agendamento e caches de processo que **usam** repositories: rotina de inatividade (`libs/staleGames.ts`), single-flight do prazo da sala (`libs/roomExpiry.ts`). Observabilidade (`libs/observability.ts`, `libs/gameMetrics.ts`) não tem repository: vai por OpenTelemetry para a stack LGTM, nunca para o banco.
- Regras puras: `models/` (`Draw.ts`, `Turn.ts`, `RoomExpiry.ts`...).
- O cliente do banco em si: `db/client.ts`.
