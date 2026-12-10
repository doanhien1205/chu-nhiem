import { clsx, type ClassValue } from 'clsx';

/** Ghép class có điều kiện (bọc clsx). */
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}

export type { ClassValue };
