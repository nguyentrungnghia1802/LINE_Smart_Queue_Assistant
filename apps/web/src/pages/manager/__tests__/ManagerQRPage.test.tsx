import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ManagerQRPage } from '../ManagerQRPage';

const { mockGet, mockWriteText } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockWriteText: vi.fn(),
}));

vi.mock('../../../services/apiClient', () => ({
  get: mockGet,
}));

vi.mock('../../../services/liff/entryUrl', () => ({
  buildLiffEntryUrl: (_liffId: string | undefined, route: string) =>
    `https://liff.line.me/liff-test${route.replace(/^\/liff/, '')}`,
}));

vi.mock('qrcode.react', () => ({
  QRCodeSVG: ({
    value,
    level,
    marginSize,
  }: {
    value: string;
    level: string;
    marginSize: number;
  }) => (
    <div data-testid="qr-value" data-level={level} data-margin={marginSize}>
      {value}
    </div>
  ),
}));

describe('ManagerQRPage', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockWriteText.mockReset();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: mockWriteText },
    });
    mockGet.mockResolvedValue({
      id: 'branch-1',
      name: 'Queue Lab',
      public_qr_token: 'store-token',
      phone: '03-1234-5678',
      postal_code: '100-0001',
      prefecture: '東京都',
      city: '千代田区',
      address_line1: '千代田1-1',
      address_line2: null,
    });
  });

  it('uses the public branch URL for the printable QR and keeps a direct LINE link', async () => {
    renderPage();

    const expectedLiffUrl = 'https://liff.line.me/liff-test/qr/store-token';
    const expectedPublicUrl = `${window.location.origin}/qr/store-token`;
    const qr = await screen.findByTestId('qr-value');
    expect(qr).toHaveTextContent(expectedPublicUrl);
    expect(qr).toHaveAttribute('data-level', 'M');
    expect(qr).toHaveAttribute('data-margin', '4');
    expect(screen.getByText(expectedLiffUrl)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'お客様用リンクをコピー' }));
    await waitFor(() => expect(mockWriteText).toHaveBeenCalledWith(expectedPublicUrl));

    fireEvent.click(screen.getByRole('button', { name: 'LINEリンクをコピー' }));
    await waitFor(() => expect(mockWriteText).toHaveBeenCalledWith(expectedLiffUrl));
  });

  it('offers a retry when the branch QR is unavailable', async () => {
    mockGet.mockRejectedValueOnce(new Error('Branch request failed'));
    renderPage();

    expect(await screen.findByText('支店のQRコードを読み込めませんでした。')).toBeVisible();
    expect(screen.queryByTestId('qr-value')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '再試行' }));
    expect(await screen.findByTestId('qr-value')).toBeVisible();
  });
});

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ManagerQRPage />
    </QueryClientProvider>
  );
}
