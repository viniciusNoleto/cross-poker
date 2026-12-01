import { useMutation } from '@tanstack/react-query';
import { notifications } from '@mantine/notifications';
import * as yup from 'yup';
import { Form } from '@/components/form/Form';
import { ActionButton } from '@/resources/game/components/ActionButton';
import { FormTextInput } from '@/components/form/TextInput';
import { useValidatedFormState } from '@/utils/state';
import { resolveApiMessage } from '@/utils/apiMessage';
import { createRoomService } from '../services/createRoom';
import { IRoomState } from '../models/RoomPlayer';

const createRoomSchema = yup.object({
  name: yup.string().default('').required().max(40),
});

export function useCreateRoomLogicData({ onSuccess, onExistingRoom }: { onSuccess: (state: IRoomState) => void; onExistingRoom: (roomCode: string) => void }) {
  const createRoomValidatedFormState = useValidatedFormState(createRoomSchema);

  const createRoomMutation = useMutation({
    mutationFn: () => createRoomService({ body: createRoomValidatedFormState.state }),
    onSuccess: (res) => {
      onSuccess(res.data);
    },
    onError: (err: any) => {
      // 409: quem faz a requisição já tem uma sala em espera — volta para ela.
      const existingRoomCode: string | undefined = err?.data?.data?.room_code;

      if (existingRoomCode) {
        notifications.show({
          message: resolveApiMessage(err.data.message, 'pt-br'),
          color: 'yellow',
        });

        onExistingRoom(existingRoomCode);

        return;
      }

      notifications.show({
        title: 'Erro',
        message: err?.data?.message ? resolveApiMessage(err?.data?.message, 'pt-br') : 'Não foi possível criar a sala. Tente novamente.',
        color: 'red',
      });
    },
  });

  return {
    createRoomValidatedFormState,
    createRoomMutation,
  };
}

export function CreateRoomLogicComponent({ logicData }: { logicData: ReturnType<typeof useCreateRoomLogicData> }) {
  const {
    createRoomValidatedFormState: {
      field: createRoomField,
      validate: validateCreateRoom,
    },
    createRoomMutation: {
      mutate: createRoomMutate,
      isPending: createRoomIsPending,
    },
  } = logicData;

  async function createRoom() {
    if (!await validateCreateRoom()) return;

    createRoomMutate();
  }

  return (
    <Form
      onSubmit={createRoom}
      className="flex flex-col gap-4"
    >
      <FormTextInput
        label="Seu nome"
        placeholder="Como você quer ser chamado?"
        size="md"
        radius={0}
        {...createRoomField('name')}
        required
      />

      <ActionButton
        type="submit"
        label="Criar sala"
        tone="gold"
        size="md"
        icon="lucide:sparkles"
        loading={createRoomIsPending}
        fullWidth
      />
    </Form>
  );
}
