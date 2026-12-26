import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mockProducts } from './mockData';

describe('product photo galleries', () => {
  it.each(mockProducts.map((product) => [product.name, product.images] as const))('%s has five different photos that exist', (_name, images) => {
    expect(new Set(images).size).toBe(5);
    for (const image of images) {
      expect(existsSync(resolve(process.cwd(), 'public', image.slice(1))), image).toBe(true);
    }
  });
});
