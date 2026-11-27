# Rotas de detalhamento — `page.tsx` (server) + `view.tsx` (client) hidratada

## Quando usar

Toda rota do front que **depende de uma requisição específica de detalhe** para renderizar (ex.: `/rooms/[code]` → `GET /api/rooms/[code]`, `/rooms/[code]/join` → mesmo detalhe, `/games/[gameId]` → `GET /api/games/[gameId]`).

**Não use** em rotas sem requisição de detalhe (home, 404, páginas estáticas, listas paginadas — essas seguem `paginated-list.md`). Não crie page server só para "hidratar nada".

## Regras

- A rota tem dois arquivos na mesma pasta:
  - `page.tsx` — **server component** (sem `'use client'`), `export default async function {Nome}Page`.
  - `view.tsx` — **client component** (`'use client'`), `export function {Nome}View` (named export, não default).
- A page busca o detalhe **direto no repository** (`resources/{módulo}/repositories/`), nunca via `fetch` para a própria API nem via service do client.
- A page usa `getQueryClient()` (`libs/queryClient.ts`) e `queryClient.fetchQuery` com a **mesma `queryKey`** que a view usa (a constante `GET_{RECURSO}_KEY` do service).
- O `queryFn` da page devolve o **mesmo envelope** que o service recebe da API: `async () => toQueryResponse(await get{Recurso}Repository(...))`. Assim o cache hidratado tem o formato exato que a view leria da rota.
- **Acesso e redirecionamentos ficam na page**, no servidor: `notFound()` / `redirect()` com base no dado buscado. Não crie `layout.tsx` só para checar acesso (faria a mesma consulta duas vezes), e não decida acesso com `useEffect` na view.
- A page entrega `<Hydrate state={dehydrate(queryClient)}>` envolvendo a view.
- A view recebe os parâmetros da rota já tratados como **props** (ex.: `roomCode` em maiúsculas, `gameId` numérico) — não usa `useParams`.
- O `useQuery` da view repete `queryKey` + `queryFn` (service do client) e declara **`refetchOnMount: false`**: o dado já veio hidratado, então a view **não refaz a mesma requisição ao montar**. Atualizações posteriores vêm de `refetch()` (SSE, `onSuccess` de mutações).
- Sem estados de "carregando" para o dado inicial na view: ele sempre existe quando a view monta (a page já fez `notFound()` se não existia).

## Estrutura completa

```tsx
// app/rooms/[code]/page.tsx
import { dehydrate, Hydrate } from '@tanstack/react-query';
import { notFound, redirect } from 'next/navigation';
import { getQueryClient, toQueryResponse } from '@/libs/queryClient';
import { getRoomStateRepository } from '@/resources/room/repositories/getRoomState';
import { GET_ROOM_KEY } from '@/resources/room/services/getRoom';
import { RoomView } from './view';

export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const roomCode = code.toUpperCase();
  const queryClient = getQueryClient();

  const { data: room } = await queryClient.fetchQuery({
    queryKey: GET_ROOM_KEY(roomCode),
    queryFn: async () => toQueryResponse(await getRoomStateRepository(roomCode)),
  });

  if (!room) notFound();

  if (!room.you) redirect(`/rooms/${roomCode}/join`);

  return (
    <Hydrate state={dehydrate(queryClient)}>
      <RoomView roomCode={roomCode} />
    </Hydrate>
  );
}
```

```tsx
// app/rooms/[code]/view.tsx
'use client';

import { useQuery } from '@tanstack/react-query';
import { getRoomService, GET_ROOM_KEY } from '@/resources/room/services/getRoom';

export function RoomView({ roomCode }: { roomCode: string }) {
  const {
    data: roomData,
    refetch: roomRefetch,
  } = useQuery({
    queryKey: GET_ROOM_KEY(roomCode),
    queryFn: ({ signal }) => getRoomService({ signal, code: roomCode }),
    // Já vem hidratado pela page (server side); daqui em diante só o SSE dispara refetch.
    refetchOnMount: false,
  });

  // ...
}
```

## Repository de detalhe

O repository usado pela page é a **mesma fonte** da rota `GET` correspondente (`app/api/.../route.ts` chama o mesmo `get{Recurso}Repository`) — nunca duplique a montagem do detalhe entre rota e page. Se o detalhe é personalizado pelo cookie da Sala (`you`, mão própria), o repository lê o cookie da requisição atual; isso funciona igual na page e na rota. Ver `resources-repositories.md`.

## Erros comuns

```tsx
// ❌ view refaz a requisição que a page acabou de fazer
useQuery({ queryKey: GET_GAME_KEY(id), queryFn: ... });

// ✅
useQuery({ queryKey: GET_GAME_KEY(id), queryFn: ..., refetchOnMount: false });

// ❌ queryFn da page devolve o dado cru — a view espera o envelope { success, message, data }
queryFn: () => getGameStateRepository(gameId),

// ✅
queryFn: async () => toQueryResponse(await getGameStateRepository(gameId)),

// ❌ layout.tsx só para checar acesso + page client buscando o mesmo dado
// ✅ a page server busca uma vez, decide o acesso e hidrata
```
