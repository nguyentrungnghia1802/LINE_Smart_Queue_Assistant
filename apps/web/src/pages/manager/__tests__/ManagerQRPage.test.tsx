import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ManagerQRPage } from '../ManagerQRPage';

const { mockGet, mockWriteText } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockWriteText: vi.fn(),
}));

vi.mock('../../../services/apiClient', () => ({
  get: mockGet,
}));

vi.mock('qrcode.react', () => ({
  QRCodeSVG: ({
    value,
    level,
    marginSize,
    fgColor,
    bgColor,
  }: {
    value: string;
    level: string;
    marginSize: number;
    fgColor: string;
    bgColor: string;
  }) => (
    <div
      data-testid="qr-value"
      data-level={level}
      data-margin={marginSize}
      data-foreground={fgColor}
      data-background={bgColor}
    >
      {value}
    </div>
  ),
}));

describe('ManagerQRPage', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockWriteText.mockReset();
    vi.stubEnv('LINE_LOGIN_LIFF_ID', '1234567890-AbCdEfGh');
    vi.stubEnv('VITE_LIFF_ENDPOINT_PATH', '/liff');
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

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses the direct LIFF URL in the black-and-white QR and offers the public URL separately', async () => {
    renderPage();

    const expectedLiffUrl = 'https://liff.line.me/1234567890-AbCdEfGh/qr/store-token';
    const expectedPublicUrl = `${window.location.origin}/qr/store-token`;
    const qr = await screen.findByTestId('qr-value');
    expect(qr).toHaveTextContent(expectedLiffUrl);
    expect(qr).toHaveAttribute('data-level', 'M');
    expect(qr).toHaveAttribute('data-margin', '4');
    expect(qr).toHaveAttribute('data-foreground', '#000000');
    expect(qr).toHaveAttribute('data-background', '#FFFFFF');
    expect(screen.getByText(expectedPublicUrl)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'お客様用リンクをコピー' }));
    await waitFor(() => expect(mockWriteText).toHaveBeenCalledWith(expectedLiffUrl));

    fireEvent.click(screen.getByRole('button', { name: '公開リンクをコピー' }));
    await waitFor(() => expect(mockWriteText).toHaveBeenCalledWith(expectedPublicUrl));
  });

  it('uses the public branch URL when the LIFF ID is missing', async () => {
    vi.stubEnv('LINE_LOGIN_LIFF_ID', '');
    renderPage();

    const expectedPublicUrl = `${window.location.origin}/qr/store-token`;
    expect(await screen.findByTestId('qr-value')).toHaveTextContent(expectedPublicUrl);

    fireEvent.click(screen.getByRole('button', { name: 'お客様用リンクをコピー' }));
    await waitFor(() => expect(mockWriteText).toHaveBeenCalledWith(expectedPublicUrl));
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
