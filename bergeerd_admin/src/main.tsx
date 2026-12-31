import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth";
import { MenuProvider } from "./menu";
import { ToastProvider } from "./components/toast";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import MenuPage from "./pages/MenuPage";
import ItemEditor from "./pages/ItemEditor";
import Categories from "./pages/Categories";
import "./index.css";

function Protected({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

function LoginRoute() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/" replace /> : <Login />;
}

const router = createBrowserRouter(
  [
    { path: "/login", element: <LoginRoute /> },
    {
      path: "/",
      element: (
        <Protected>
          <MenuProvider>
            <Layout />
          </MenuProvider>
        </Protected>
      ),
      children: [
        { index: true, element: <MenuPage /> },
        { path: "items/new", element: <ItemEditor /> },
        { path: "items/:id", element: <ItemEditor /> },
        { path: "categories", element: <Categories /> },
      ],
    },
    { path: "*", element: <Navigate to="/" replace /> },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/" },
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </AuthProvider>
  </StrictMode>,
);
