export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

const base = 'pressable inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-xl font-semibold disabled:cursor-not-allowed disabled:opacity-45'

/** Um botão cheio por tela; os demais ficam mais quietos. */
const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent/90',
  secondary: 'bg-accent/15 text-accent-ink hover:bg-accent/25',
  outline: 'border border-line bg-transparent text-ink hover:bg-raised',
  ghost: 'text-soft hover:bg-raised hover:text-ink',
  danger: 'bg-bad text-on-bad hover:bg-bad/90',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-11 px-3 text-sm',
  md: 'min-h-11 px-4 text-base',
  lg: 'min-h-14 px-6 text-lg',
  icon: 'h-11 w-11 p-0',
}

/** Para links com aparência de botão. */
export const buttonClasses = (variant: ButtonVariant = 'primary', size: ButtonSize = 'md') =>
  `${base} ${variants[variant]} ${sizes[size]}`
