import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getInitials } from '@/lib/format'
import { cn } from '@/lib/utils'

export function PersonAvatar({
  name,
  avatarUrl,
  size = 'default',
  className,
}: {
  name: string
  avatarUrl?: string | null
  size?: 'default' | 'sm' | 'lg'
  className?: string
}) {
  return (
    <Avatar size={size} className={className}>
      {avatarUrl && <AvatarImage src={avatarUrl} alt="" />}
      <AvatarFallback className={cn('bg-primary/10 font-semibold text-primary')}>{getInitials(name)}</AvatarFallback>
    </Avatar>
  )
}
