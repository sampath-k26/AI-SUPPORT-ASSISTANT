import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@fontsource-variable/inter";
import "./styles/index.css";
import { App } from "./app/App";

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 10000 } } });
createRoot(document.getElementById("root")!).render(<QueryClientProvider client={client}><App/></QueryClientProvider>);
