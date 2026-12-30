"use client";

import {useEffect, useRef, useState} from "react";
import {SessionProvider, useSession} from "next-auth/react";
import {QueryClient, QueryClientProvider, useQueryClient} from "@tanstack/react-query";
import {STUDIO_MUTATION_EVENT} from "@/lib/studio-query-policy";

function WorkspaceCache({children}: {children: React.ReactNode}) {
  const client = useQueryClient();
  const {data: session, status} = useSession();
  const previousOwner = useRef<string | null>(null);
  const owner = status === "authenticated" ? session?.user?.id ?? null : null;

  useEffect(() => {
    if (status === "loading") return;
    const previous = previousOwner.current;
    if (previous && previous !== owner) {
      client.removeQueries({queryKey: ["studio", previous]});
    }
    previousOwner.current = owner;
  }, [client, owner, status]);

  useEffect(() => {
    if (!owner) return;
    const invalidate = () => {
      void client.invalidateQueries({queryKey: ["studio", owner]});
    };
    window.addEventListener(STUDIO_MUTATION_EVENT, invalidate);
    return () => window.removeEventListener(STUDIO_MUTATION_EVENT, invalidate);
  }, [client, owner]);

  return children;
}

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: {queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      retry: false,
      refetchOnWindowFocus: true,
    }},
  }));
  return <SessionProvider><QueryClientProvider client={client}>
    <WorkspaceCache>{children}</WorkspaceCache>
  </QueryClientProvider></SessionProvider>;
}
