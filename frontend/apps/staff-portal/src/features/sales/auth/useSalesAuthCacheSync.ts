import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { SALES_QUERY_ROOT_KEY } from './sales-auth-contract';
import { useSalesAuth } from './useSalesAuth';

/**
 * Coordinates Sales TanStack Query cache cleanup at a mounted Sales shell level.
 * Cancels and removes only queries belonging to the previous actor when the active
 * actor changes (logout, role switch to forbidden role, or route-away actor change),
 * without touching the new actor's queries or Workshop/Parts caches.
 */
export function useSalesAuthCacheSync(): void {
  const queryClient = useQueryClient();
  const { snapshot } = useSalesAuth();
  const previousActorKeyRef = useRef<string>(snapshot.actorKey);

  useEffect(() => {
    const previousActorKey = previousActorKeyRef.current;
    if (previousActorKey === snapshot.actorKey) {
      return;
    }

    previousActorKeyRef.current = snapshot.actorKey;
    if (previousActorKey === 'anonymous') {
      return;
    }

    const matchesPreviousActor = (queryKey: readonly unknown[]) =>
      queryKey[0] === SALES_QUERY_ROOT_KEY[0] && queryKey.includes(previousActorKey);

    void queryClient.cancelQueries({
      predicate: (query) => matchesPreviousActor(query.queryKey),
    });
    queryClient.removeQueries({
      predicate: (query) => matchesPreviousActor(query.queryKey),
    });
  }, [queryClient, snapshot.actorKey]);
}
