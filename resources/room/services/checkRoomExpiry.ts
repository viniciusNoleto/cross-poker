import { appClient } from '@/utils/app-client';

export type CheckRoomExpiryServiceResponse = {
  closed: boolean;
  expires_at: string | null;
};

export function checkRoomExpiryService({ code }: { code: string }) {
  return appClient.post<CheckRoomExpiryServiceResponse>(`/api/rooms/${code}/check-expiry`, { body: {} });
}
