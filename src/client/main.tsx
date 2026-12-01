import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "./index.css";

import App from "@/App";
import { AuthProvider } from "@/contexts/AuthContext";
import { queryClient } from "@/util/api";
import { createTheme, MantineProvider } from "@mantine/core";
import { QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import ReactDOM from "react-dom/client";
import { Toaster } from "react-hot-toast";

const fontFamily = '"Figtree", system-ui, Avenir, Helvetica, Arial, sans-serif';

const theme = createTheme({
  fontFamily,
  headings: { fontFamily },
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme}>
        <AuthProvider>
          <Toaster />
          <App />
        </AuthProvider>
      </MantineProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
