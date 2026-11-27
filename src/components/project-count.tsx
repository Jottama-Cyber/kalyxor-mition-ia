import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FolderOpen, RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { countProjects } from "@/lib/projects.functions";
import { Button } from "@/components/ui/button";

export function ProjectCount() {
  const { user, status } = useAuth();
  const count = useServerFn(countProjects);
  const query = useQuery({
    queryKey: ["private", user?.id ?? "", "project-count"],
    queryFn: () => count(),
    enabled: status === "authenticated" && Boolean(user),
    meta: { private: true },
    staleTime: 0,
    retry: 1,
  });
  return <div className="metric">
    <div className="metric-top">Projetos na biblioteca<FolderOpen size={17} className="text-gold" /></div>
    <p className="metric-value" aria-live="polite">{status === "authenticated" && query.data !== undefined && !query.isError ? query.data : "—"}</p>
    <div className="metric-note">{query.isError ? <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => void query.refetch()}><RefreshCw />Tentar novamente</Button> : status === "authenticated" ? "Todos os seus estúdios" : "Entre para ver seus projetos"}</div>
  </div>;
}