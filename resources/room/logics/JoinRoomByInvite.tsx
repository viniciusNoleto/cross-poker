import { useMutation } from '@tanstack/react-query';
import { notifications } from '@mantine/notifications';
import * as yup from 'yup';
import { Form } from '@/components/form/Form';
import { ActionButton } from '@/resources/game/components/ActionButton';
import { FormTextInput } from '@/components/form/TextInput';
import { useValidatedFormState } from '@/utils/state';
import { resolveApiMessage } from '@/utils/apiMessage';
import { joinRoomService } from '../services/joinRoom';
import { IRoomState } from '../models/RoomPlayer';

// Entrada pelo link de convite: o código já vem na URL, então só o nome é pedido.
const joinRoomByInviteSchema = yup.object({
  name: yup.string().default('').required().max(40),
});

export function useJoinRoomByInviteLogicData({ roomCode, onSuccess }: { roomCode: string; onSuccess: (state: IRoomState) => void }) {
  const joinRoomByInviteValidatedFormState = useValidatedFormState(joinRoomByInviteSchema);

  const joinRoomByInviteMutation = useMutation({
    mutationFn: () => {
      const { name } = joinRoomByInviteValidatedFormState.state;

      return joinRoomService({ code: roomCode, body: { name: name.trim() } });
    },
    onSuccess: (res) => {
      onSuccess(res.data);
    },
    onError: (err: any) => {
      notifications.show({
        title: 'Erro',
        message: err?.data?.message ? resolveApiMessage(err?.data?.message, 'pt-br') : 'Não foi possível entrar na sala. Tente novamente.',
        color: 'red',
      });
    },
  });

  return {
    joinRoomByInviteValidatedFormState,
    joinRoomByInviteMutation,
  };
}

export function JoinRoomByInviteLogicComponent({ logicData }: { logicData: ReturnType<typeof useJoinRoomByInviteLogicData> }) {
  const {
    joinRoomByInviteValidatedFormState: {
      field: joinRoomByInviteField,
      validate: validateJoinRoomByInvite,
    },
    joinRoomByInviteMutation: {
      mutate: joinRoomByInviteMutate,
      isPending: joinRoomByInviteIsPending,
    },
  } = logicData;

  async function joinRoomByInvite() {
    if (!await validateJoinRoomByInvite()) return;

    joinRoomByInviteMutate();
  }

  return (
    <Form
      onSubmit={joinRoomByInvite}
      className="flex flex-col gap-4"
    >
      <FormTextInput
        label="Seu nome"
        placeholder="Como você quer ser chamado?"
        size="md"
        radius={0}
        autoFocus
        {...joinRoomByInviteField('name')}
        required
      />

      <ActionButton
        type="submit"
        label="Entrar na sala"
        tone="ink"
        size="md"
        icon="lucide:log-in"
        loading={joinRoomByInviteIsPending}
        fullWidth
      />
    </Form>
  );
}
