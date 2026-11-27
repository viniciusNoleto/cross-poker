import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../support/render';

const checkRoomExpiry = vi.hoisted(() => vi.fn());

vi.mock('@/resources/room/services/checkRoomExpiry', () => ({ checkRoomExpiryService: checkRoomExpiry }));

const { CheckRoomExpiryLogicComponent, useCheckRoomExpiryLogicData } = await import('@/resources/room/logics/CheckRoomExpiry');

const NOW = Date.parse('2026-11-27T12:00:00.000Z');

const message = (text: string) => ({ 'pt-br': text, 'es-mx': text, 'en-us': text });

function Harness({ expiresAt, serverTime, onClosed }: { expiresAt: string | null; serverTime: string; onClosed: (message: string) => void }) {
  const logicData = useCheckRoomExpiryLogicData({ roomCode: 'ABC234', expiresAt, serverTime, onClosed });

  return <CheckRoomExpiryLogicComponent logicData={logicData} />;
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false, toFake: ['setTimeout', 'setInterval', 'Date'] });
  vi.setSystemTime(NOW);
  checkRoomExpiry.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('CheckRoomExpiry — cronômetro da sala de espera', () => {
  it('mostra quanto falta e avisa que a sala será encerrada', async () => {
    renderWithProviders(
      <Harness
        expiresAt={new Date(NOW + 9 * 60_000 + 41_000).toISOString()}
        serverTime={new Date(NOW).toISOString()}
        onClosed={vi.fn()}
      />,
    );

    await advance(0);

    expect(screen.getByRole('timer')).toHaveTextContent('A sala será encerrada em 09:41 se a partida não começar.');

    await advance(1000);

    expect(screen.getByRole('timer')).toHaveTextContent('09:40');
  });

  it('desconta a diferença entre o relógio do navegador e o do servidor', async () => {
    // Servidor 2 min "à frente" do navegador: faltam 3 min, não 5.
    renderWithProviders(
      <Harness
        expiresAt={new Date(NOW + 5 * 60_000).toISOString()}
        serverTime={new Date(NOW + 2 * 60_000).toISOString()}
        onClosed={vi.fn()}
      />,
    );

    await advance(0);

    expect(screen.getByRole('timer')).toHaveTextContent('03:00');
  });

  it('sem prazo (partida iniciada) não mostra nada nem checa', async () => {
    const { container } = renderWithProviders(
      <Harness
        expiresAt={null}
        serverTime={new Date(NOW).toISOString()}
        onClosed={vi.fn()}
      />,
    );

    await advance(5000);

    expect(container.querySelector('[role="timer"]')).toBeNull();
    expect(checkRoomExpiry).not.toHaveBeenCalled();
  });

  it('ao chegar a zero, pede a checagem ao servidor uma única vez e chama onClosed', async () => {
    checkRoomExpiry.mockResolvedValue({ success: true, message: message('A sala foi encerrada.'), data: { closed: true, expires_at: null } });

    const onClosed = vi.fn();

    renderWithProviders(
      <Harness
        expiresAt={new Date(NOW + 2000).toISOString()}
        serverTime={new Date(NOW).toISOString()}
        onClosed={onClosed}
      />,
    );

    await advance(1000);

    expect(checkRoomExpiry).not.toHaveBeenCalled();

    await advance(1000);

    expect(screen.getByRole('timer')).toHaveTextContent('Tempo esgotado. Encerrando a sala…');

    await advance(3000);

    expect(checkRoomExpiry).toHaveBeenCalledTimes(1);
    expect(checkRoomExpiry).toHaveBeenCalledWith({ code: 'ABC234' });
    expect(onClosed).toHaveBeenCalledWith('A sala foi encerrada.');
  });

  it('se o servidor disser que ainda está no prazo, tenta de novo depois de alguns segundos', async () => {
    checkRoomExpiry
      .mockResolvedValueOnce({ success: true, message: message('A sala continua aberta.'), data: { closed: false, expires_at: new Date(NOW).toISOString() } })
      .mockResolvedValueOnce({ success: true, message: message('Encerrada.'), data: { closed: true, expires_at: null } });

    const onClosed = vi.fn();

    renderWithProviders(
      <Harness
        expiresAt={new Date(NOW).toISOString()}
        serverTime={new Date(NOW).toISOString()}
        onClosed={onClosed}
      />,
    );

    await advance(1000);

    expect(checkRoomExpiry).toHaveBeenCalledTimes(1);
    expect(onClosed).not.toHaveBeenCalled();

    await advance(6000);

    expect(checkRoomExpiry).toHaveBeenCalledTimes(2);
    expect(onClosed).toHaveBeenCalledWith('Encerrada.');
  });
});
