import { appClient } from '@/utils/app-client';
import { QueryFnCtx } from '@/shared/types/tanstack';
import { IActiveRoom } from '../models/ActiveRoom';

export const GET_ACTIVE_ROOMS_KEY = ['get-active-rooms'];

export function getActiveRoomsService({ signal }: QueryFnCtx) {
  return appClient.get<IActiveRoom[]>('/api/rooms/mine', { signal });
}
