import { Eye, EyeOff } from 'lucide-react'
import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'

type AuthFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  trailing?: ReactNode
}

export function AuthField({ label, trailing, ...input }: AuthFieldProps) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
      <div className="relative">
        <input id={id} className={`field ${trailing ? 'pr-12' : ''}`} {...input} />
        {trailing ? <div className="absolute inset-y-0 right-0">{trailing}</div> : null}
      </div>
    </div>
  )
}

type PasswordToggleProps = { visible: boolean; label: string; onToggle: () => void }

export function PasswordToggle({ visible, label, onToggle }: PasswordToggleProps) {
  return (
    <Button variant="ghost" size="icon" aria-label={label} onClick={onToggle}>
      {visible ? <EyeOff size={20} /> : <Eye size={20} />}
    </Button>
  )
}
