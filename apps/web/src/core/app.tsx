import { useQuery } from "@tanstack/react-query";
import { useRoutes } from "react-router";
import { modules } from "../modules";
import { fetchPing } from "./api";

function Home() {
  const ping = useQuery({
    queryKey: ["ping"],
    queryFn: fetchPing,
    retry: false,
  });

  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-4xl font-bold">IBSO-OS</h1>
      <p className="mt-4" role="status">
        {ping.isPending && "Serververbindung wird geprüft …"}
        {ping.isError && "Serververbindung fehlgeschlagen."}
        {ping.data?.status === "ok" && "Server verbunden."}
      </p>
    </main>
  );
}

const routes = [
  { path: "*", element: <Home /> },
  ...modules.flatMap((module) => module.routes),
];

export function App() {
  return useRoutes(routes);
}
