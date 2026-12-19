import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Join class names and resolve Tailwind conflicts (last one wins). */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))
