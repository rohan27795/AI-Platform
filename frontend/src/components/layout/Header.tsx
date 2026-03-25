'use client';

import { Bell, LogOut, Monitor, Moon, Sun, User, X } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/hooks/useAuth';
import { useShallow } from 'zustand/react/shallow';
import { useModerationStore, selectUndismissedAlerts } from '@/stores/moderationStore';
import { MobileNav } from '@/components/layout/MobileNav';
import { ROUTES } from '@/lib/constants';
import { apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';

interface AlertItem {
  id: string;
  stream_id: string;
  severity: string;
  category: string | null;
  message: string;
  frame_url: string | null;
  is_dismissed: boolean;
  tenant_id: string | null;
  created_at: string;
}

interface AlertListResponse {
  items: AlertItem[];
  total: number;
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: 'text-red-500',
  high: 'text-orange-500',
  medium: 'text-yellow-500',
  low: 'text-blue-500',
};

interface HeaderProps {
  className?: string;
}

export function Header({ className }: HeaderProps) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const liveAlerts = useModerationStore(useShallow(selectUndismissedAlerts));

  // Fetch persisted alerts from the backend
  const { data: alertData } = useQuery<AlertListResponse>({
    queryKey: ['alerts'],
    queryFn: () => apiClient.get<AlertListResponse>('/alerts?limit=50'),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  const dismissMutation = useMutation({
    mutationFn: (alertId: string) =>
      apiClient.patch(`/alerts/${alertId}/dismiss`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });

  const dismissAllMutation = useMutation({
    mutationFn: () => apiClient.post('/alerts/dismiss-all', {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });

  const persistedAlerts = alertData?.items ?? [];
  const totalCount = persistedAlerts.length + liveAlerts.length;

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'U';

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  return (
    <header
      className={`flex h-16 items-center justify-between border-b border-border bg-background px-4 lg:px-6 ${className ?? ''}`}
    >
      {/* Left: mobile hamburger + org label */}
      <div className="flex items-center gap-2">
        <MobileNav />
        {user?.organization_id && (
          <span className="hidden text-sm text-muted-foreground sm:block">
            {user.organization_id}
          </span>
        )}
      </div>

      {/* Right: theme toggle + alerts + user menu */}
      <div className="flex items-center gap-1">
        {/* Theme toggle */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Toggle theme">
              <ThemeIcon className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setTheme('light')}>
              <Sun className="mr-2 h-4 w-4" />
              Light
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setTheme('dark')}>
              <Moon className="mr-2 h-4 w-4" />
              Dark
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setTheme('system')}>
              <Monitor className="mr-2 h-4 w-4" />
              System
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Alert bell */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative" aria-label="Alerts">
              <Bell className="h-4 w-4" />
              {totalCount > 0 && (
                <Badge
                  variant="destructive"
                  className="absolute -right-1 -top-1 h-4 w-4 rounded-full p-0 text-[10px] flex items-center justify-center"
                >
                  {totalCount > 9 ? '9+' : totalCount}
                </Badge>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80">
            <div className="flex items-center justify-between px-3 py-2">
              <DropdownMenuLabel className="p-0 text-sm font-semibold">
                Notifications {totalCount > 0 && `(${totalCount})`}
              </DropdownMenuLabel>
              {persistedAlerts.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => dismissAllMutation.mutate()}
                  disabled={dismissAllMutation.isPending}
                >
                  Dismiss all
                </Button>
              )}
            </div>
            <Separator />

            {totalCount === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-center text-muted-foreground">
                <Bell className="h-8 w-8 opacity-30" />
                <p className="text-sm">No new notifications</p>
              </div>
            ) : (
              <ScrollArea className="max-h-72">
                {/* Live in-memory alerts (WebSocket) */}
                {liveAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="flex items-start gap-2 px-3 py-2 hover:bg-muted/50"
                  >
                    <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-current text-orange-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium capitalize">
                        {alert.category} detected
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Confidence: {Math.round(alert.confidence * 100)}%
                      </p>
                      <p className="text-[11px] text-muted-foreground">Live · just now</p>
                    </div>
                  </div>
                ))}

                {/* Persisted alerts from backend */}
                {persistedAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="flex items-start gap-2 px-3 py-2 hover:bg-muted/50"
                  >
                    <span
                      className={cn(
                        'mt-0.5 h-2 w-2 shrink-0 rounded-full bg-current',
                        SEVERITY_COLORS[alert.severity] ?? 'text-blue-500'
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{alert.message}</p>
                      {alert.category && (
                        <p className="text-[11px] text-muted-foreground capitalize">
                          {alert.category}
                        </p>
                      )}
                      <p className="text-[11px] text-muted-foreground">
                        {formatDistanceToNow(new Date(alert.created_at), { addSuffix: true })}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5 shrink-0 text-muted-foreground hover:text-foreground"
                      onClick={() => dismissMutation.mutate(alert.id)}
                      aria-label="Dismiss alert"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </ScrollArea>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="flex items-center gap-2 px-2" aria-label="User menu">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="text-xs">{initials}</AvatarFallback>
              </Avatar>
              <span className="hidden text-sm font-medium sm:block">{user?.name}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                <p className="text-sm font-medium">{user?.name}</p>
                <p className="text-xs text-muted-foreground">{user?.email}</p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push(ROUTES.profile)}>
              <User className="mr-2 h-4 w-4" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={logout}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
