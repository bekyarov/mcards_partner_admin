import { describe, expect, it } from 'vitest';
import { disabledMCardsProxy } from '../../app/api/mcards/disabled';

describe('disabledMCardsProxy', () => {
  it('fails closed without exposing upstream details', async () => {
    const response = disabledMCardsProxy();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Resource not found',
      },
    });
  });
});
