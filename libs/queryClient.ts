import 'server-only';

import { cache } from 'react';
import { QueryClient } from '@tanstack/react-query';
import type { AppApiResponse } from '@/utils/app-client';

// QueryClient do servidor, um por requisição (o `cache` do React garante isso). As pages server side
// fazem prefetch nele e mandam o estado para o client com `<Hydrate state={dehydrate(queryClient)}>`
// — ver `.claude/rules/page-view-hydration.md`.
export const getQueryClient = cache(() => new QueryClient());

const SUCCESS_MESSAGE = {
  'pt-br': 'Operação realizada com sucesso.',
  'es-mx': 'Operación realizada con éxito.',
  'en-us': 'Operation completed successfully.',
};

/**
 * Embrulha o retorno de um repository no MESMO envelope que o service do client recebe da API —
 * é esse o formato guardado no cache do TanStack Query, então a view hidratada lê igual ao que leria
 * da rota. Serializa como o `NextResponse.json` (datas viram ISO).
 */
export function toQueryResponse<T>(data: T): AppApiResponse<T> {
  return {
    success: data !== null && data !== undefined,
    message: SUCCESS_MESSAGE,
    data: JSON.parse(JSON.stringify(data ?? null)),
  };
}
