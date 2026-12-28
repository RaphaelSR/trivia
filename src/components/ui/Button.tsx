import clsx from 'clsx'
import { forwardRef } from 'react'
import type { ButtonHTMLAttributes } from 'react'
import { twMerge } from 'tailwind-merge'
import { buttonClasses, type ButtonSize, type ButtonVariant } from './button-classes'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={twMerge(clsx(buttonClasses(variant, size), className))}
      {...props}
    />
  ),
)

Button.displayName = 'Button'
